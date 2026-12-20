//! Where the helper and the app meet, and how each side makes sure it only talks to the same
//! user's KanaType.
//!
//! The endpoint is a filesystem socket inside a folder only the user can enter on Unix, and a named
//! pipe limited to the user on Windows. Nothing is sent before the helper has checked who it is
//! connected to: the token must never reach a program that merely took the name first.

use std::io;

use interprocess::local_socket::traits::StreamCommon;
use interprocess::local_socket::{tokio::Stream, ListenerOptions, Name};
#[cfg(unix)]
use interprocess::local_socket::{GenericFilePath, ToFsName};
#[cfg(windows)]
use interprocess::local_socket::{GenericNamespaced, ToNsName};

/// The local socket's name as text: a path on Unix, a pipe name on Windows.
pub fn name_of(endpoint: &str) -> io::Result<Name<'static>> {
    #[cfg(unix)]
    return endpoint.to_owned().to_fs_name::<GenericFilePath>();
    #[cfg(windows)]
    return endpoint.to_owned().to_ns_name::<GenericNamespaced>();
}

/// A name no other test (or program) uses, for tests that open a real socket. On Unix the socket
/// sits in a folder of its own, because the server refuses a shared one such as /tmp.
#[cfg(test)]
pub fn unique_endpoint(tag: &str) -> String {
    let id = format!("kanatype-mcp-test-{tag}-{}", std::process::id());
    #[cfg(unix)]
    return std::env::temp_dir()
        .join(id)
        .join("mcp.sock")
        .to_string_lossy()
        .into_owned();
    #[cfg(windows)]
    return id;
}

// ---------------------------------------------------------------------------------------------
// Unix: a socket file in a folder that only the user can enter.
// ---------------------------------------------------------------------------------------------

/// The effective user id of this process, which the folder owner and the server's credentials
/// are compared with.
#[cfg(unix)]
fn current_uid() -> u32 {
    // SAFETY: geteuid has no preconditions and cannot fail.
    unsafe { libc::geteuid() }
}

/// Makes the socket's folder ready for the server: created with mode 0700 when missing, tightened
/// to 0700 when it is ours but looser, refused when it belongs to someone else. A socket file left
/// behind by a closed app is removed; one that something still answers on is not touched.
#[cfg(unix)]
pub fn prepare(endpoint: &str) -> io::Result<()> {
    use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt, PermissionsExt};
    use std::os::unix::net::UnixStream;
    use std::path::Path;

    let path = Path::new(endpoint);
    let dir = path
        .parent()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "the socket has no folder"))?;
    std::fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(dir)?;
    let meta = std::fs::symlink_metadata(dir)?;
    if !meta.is_dir() || meta.uid() != current_uid() {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "the folder for the connection belongs to another user",
        ));
    }
    if meta.mode() & 0o077 != 0 {
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
    }
    match std::fs::symlink_metadata(path) {
        Ok(found) if found.file_type().is_socket() => {
            if UnixStream::connect(path).is_ok() {
                return Err(io::Error::new(
                    io::ErrorKind::AddrInUse,
                    "something is already listening on the connection",
                ));
            }
            std::fs::remove_file(path)
        }
        Ok(_) => Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            "something that is not a socket is where the connection should be",
        )),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

/// The socket file itself is for the user alone too.
#[cfg(unix)]
pub fn secure(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
    use interprocess::os::unix::local_socket::ListenerOptionsExt;
    Ok(options.mode(0o600))
}

/// Refuses a server that is not running as this user. Nothing has been sent yet.
#[cfg(unix)]
pub fn verify_server(stream: &Stream) -> io::Result<()> {
    let creds = stream.peer_creds()?;
    if creds.euid() == Some(current_uid()) {
        Ok(())
    } else {
        Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "the program on the connection runs as another user",
        ))
    }
}

// ---------------------------------------------------------------------------------------------
// Windows: a named pipe that only the user can open, and a server whose user is checked.
// ---------------------------------------------------------------------------------------------

/// A named pipe has no folder to prepare.
#[cfg(windows)]
pub fn prepare(_endpoint: &str) -> io::Result<()> {
    Ok(())
}

/// The pipe is limited to the user running KanaType (listeners also refuse a name that already
/// exists, so the real app fails loudly instead of sharing it).
#[cfg(windows)]
pub fn secure(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
    use interprocess::os::windows::local_socket::ListenerOptionsExt;
    let sid = windows::sid_string(&windows::current_sid()?)?;
    Ok(options.security_descriptor(windows::only(&sid)?))
}

/// Refuses a server that is not running as this user. Nothing has been sent yet.
#[cfg(windows)]
pub fn verify_server(stream: &Stream) -> io::Result<()> {
    let pid = stream
        .peer_creds()?
        .pid()
        .ok_or_else(|| io::Error::new(io::ErrorKind::PermissionDenied, "the server is unknown"))?;
    windows::verify_process(pid)
}

/// Windows only: reads the user SID of a process, compares it with this program's own, and
/// builds the security descriptor that limits the pipe to this user. Used by `secure` and
/// `verify_server`.
#[cfg(windows)]
pub(crate) mod windows {
    use std::io;

    use interprocess::os::windows::security_descriptor::SecurityDescriptor;
    use widestring::U16CString;
    use windows_sys::Win32::Foundation::{CloseHandle, LocalFree, HANDLE};
    use windows_sys::Win32::Security::Authorization::ConvertSidToStringSidW;
    use windows_sys::Win32::Security::{
        GetLengthSid, GetTokenInformation, TokenUser, TOKEN_QUERY, TOKEN_USER,
    };
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION,
    };

    /// A handle that is closed when it goes out of scope.
    struct Handle(HANDLE);

    impl Drop for Handle {
        /// Closes the handle unless it is null.
        fn drop(&mut self) {
            if !self.0.is_null() {
                // SAFETY: the handle was opened by this module and is closed once.
                unsafe { CloseHandle(self.0) };
            }
        }
    }

    /// The user's SID, as the bytes Windows stores, for the token of `process`.
    fn user_sid(process: HANDLE) -> io::Result<Vec<u8>> {
        let mut token: HANDLE = std::ptr::null_mut();
        // SAFETY: `token` is a valid out pointer; a failure is reported by the return value.
        if unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut token) } == 0 {
            return Err(io::Error::last_os_error());
        }
        let token = Handle(token);
        let mut needed = 0u32;
        // The first call only asks how large the answer is; it is expected to fail for that.
        // SAFETY: a null buffer of length 0 is how the size is asked for.
        unsafe { GetTokenInformation(token.0, TokenUser, std::ptr::null_mut(), 0, &mut needed) };
        if needed == 0 {
            return Err(io::Error::last_os_error());
        }
        // A buffer of u64 keeps TOKEN_USER aligned.
        let mut buffer = vec![0u64; (needed as usize).div_ceil(8)];
        // SAFETY: the buffer is at least `needed` bytes, as Windows asked.
        if unsafe {
            GetTokenInformation(
                token.0,
                TokenUser,
                buffer.as_mut_ptr().cast(),
                needed,
                &mut needed,
            )
        } == 0
        {
            return Err(io::Error::last_os_error());
        }
        // SAFETY: Windows filled the buffer with a TOKEN_USER whose SID points inside it.
        let sid = unsafe { (*buffer.as_ptr().cast::<TOKEN_USER>()).User.Sid };
        // SAFETY: `sid` is a valid SID inside `buffer`.
        let length = unsafe { GetLengthSid(sid) } as usize;
        // SAFETY: GetLengthSid returned the size of that SID.
        Ok(unsafe { std::slice::from_raw_parts(sid.cast::<u8>(), length) }.to_vec())
    }

    /// The SID of the user running this program.
    pub fn current_sid() -> io::Result<Vec<u8>> {
        // SAFETY: GetCurrentProcess returns a pseudo handle that needs no closing.
        user_sid(unsafe { GetCurrentProcess() })
    }

    /// The SID of the user running process `pid`, or an error when it cannot be read (a process of
    /// another user, or a protected one, is exactly that).
    pub fn sid_of_pid(pid: u32) -> io::Result<Vec<u8>> {
        // SAFETY: plain call; a failure is reported by a null handle.
        let process = Handle(unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) });
        if process.0.is_null() {
            return Err(io::Error::last_os_error());
        }
        user_sid(process.0)
    }

    /// Ok only when process `pid` runs as the same user as this program.
    pub fn verify_process(pid: u32) -> io::Result<()> {
        if sid_of_pid(pid)? == current_sid()? {
            Ok(())
        } else {
            Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                "the program on the connection runs as another user",
            ))
        }
    }

    /// A SID in the text form security descriptors use, such as `S-1-5-21-...`.
    pub fn sid_string(sid: &[u8]) -> io::Result<String> {
        let mut text: *mut u16 = std::ptr::null_mut();
        // SAFETY: `sid` holds a SID from GetTokenInformation; `text` receives a buffer that is
        // freed with LocalFree below.
        if unsafe { ConvertSidToStringSidW(sid.as_ptr().cast_mut().cast(), &mut text) } == 0 {
            return Err(io::Error::last_os_error());
        }
        // SAFETY: Windows returned a nul-terminated wide string.
        let result = unsafe {
            let mut length = 0;
            while *text.add(length) != 0 {
                length += 1;
            }
            String::from_utf16(std::slice::from_raw_parts(text, length))
        };
        // SAFETY: the buffer came from ConvertSidToStringSidW, which asks for LocalFree.
        unsafe { LocalFree(text.cast()) };
        result.map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
    }

    /// A security descriptor that gives full access to one user and to nobody else.
    pub fn only(sid: &str) -> io::Result<SecurityDescriptor> {
        let sddl = U16CString::from_str(format!("D:P(A;;GA;;;{sid})"))
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, e))?;
        SecurityDescriptor::deserialize(&sddl)
    }
}

#[cfg(test)]
mod tests {
    #[cfg(windows)]
    mod windows_checks {
        use super::super::windows::*;
        use super::super::*;
        use interprocess::local_socket::tokio::prelude::*;
        use interprocess::os::windows::local_socket::ListenerOptionsExt;

        #[test]
        fn this_process_runs_as_the_current_user() {
            verify_process(std::process::id()).expect("our own process is our own user");
        }

        /// The System process (pid 4) is not ours, or cannot even be looked at: either way a
        /// server like that is refused.
        #[test]
        fn a_process_that_is_not_ours_is_refused() {
            assert!(verify_process(4).is_err());
        }

        #[test]
        fn the_user_has_a_sid_in_text_form_and_a_descriptor_for_it() {
            let sid = sid_string(&current_sid().unwrap()).unwrap();
            assert!(sid.starts_with("S-1-5-"), "unexpected SID {sid}");
            only(&sid).expect("a descriptor for the current user");
        }

        /// The pipe really is closed to anyone the descriptor does not name: here it names only
        /// the SYSTEM account, so this user is refused.
        #[tokio::test]
        async fn a_pipe_limited_to_someone_else_refuses_us() {
            let endpoint = unique_endpoint("someone-else");
            let listener = ListenerOptions::new()
                .name(name_of(&endpoint).unwrap())
                .security_descriptor(only("S-1-5-18").unwrap())
                .create_tokio()
                .expect("the pipe is created");
            let attempt = Stream::connect(name_of(&endpoint).unwrap()).await;
            assert!(attempt.is_err(), "another user's pipe must not accept us");
            drop(listener);
        }
    }

    #[cfg(unix)]
    mod unix_checks {
        use super::super::*;
        use std::os::unix::fs::PermissionsExt;
        use std::os::unix::net::UnixListener;

        fn scratch(tag: &str) -> std::path::PathBuf {
            let dir = std::env::temp_dir()
                .join(format!("kanatype-endpoint-{tag}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            dir
        }

        fn mode(path: &std::path::Path) -> u32 {
            std::fs::metadata(path).unwrap().permissions().mode() & 0o777
        }

        #[test]
        fn the_folder_is_made_private() {
            let dir = scratch("private");
            let endpoint = dir.join("mcp.sock").to_string_lossy().into_owned();
            prepare(&endpoint).unwrap();
            assert_eq!(mode(&dir), 0o700);
            let _ = std::fs::remove_dir_all(dir);
        }

        #[test]
        fn a_looser_folder_of_ours_is_tightened() {
            let dir = scratch("loose");
            std::fs::create_dir_all(&dir).unwrap();
            std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
            prepare(&dir.join("mcp.sock").to_string_lossy()).unwrap();
            assert_eq!(mode(&dir), 0o700);
            let _ = std::fs::remove_dir_all(dir);
        }

        #[test]
        fn a_file_that_is_not_a_socket_is_never_replaced() {
            let dir = scratch("file");
            std::fs::create_dir_all(&dir).unwrap();
            let path = dir.join("mcp.sock");
            std::fs::write(&path, "mine").unwrap();
            assert!(prepare(&path.to_string_lossy()).is_err());
            assert_eq!(std::fs::read_to_string(&path).unwrap(), "mine");
            let _ = std::fs::remove_dir_all(dir);
        }

        #[test]
        fn a_stale_socket_is_removed_and_a_live_one_is_not() {
            let dir = scratch("stale");
            std::fs::create_dir_all(&dir).unwrap();
            let path = dir.join("mcp.sock");
            let live = UnixListener::bind(&path).unwrap();
            let error = prepare(&path.to_string_lossy()).unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::AddrInUse);
            assert!(path.exists());
            // Closing it leaves the file behind, which is what a closed app does.
            drop(live);
            assert!(path.exists());
            prepare(&path.to_string_lossy()).unwrap();
            assert!(!path.exists());
            let _ = std::fs::remove_dir_all(dir);
        }
    }
}
