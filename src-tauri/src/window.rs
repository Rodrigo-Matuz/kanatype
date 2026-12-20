//! The main window on desktop: what it remembers between launches and how it is kept on screen.

/// What the window remembers between launches. On Linux the window reports itself as maximised
/// from the moment it opens (even a floating one on Wayland), so remembering that would reopen
/// every window maximised; size and position are kept, "maximised" is not.
#[cfg(desktop)]
pub(crate) fn window_state_flags() -> tauri_plugin_window_state::StateFlags {
    use tauri_plugin_window_state::StateFlags;
    if cfg!(target_os = "linux") {
        StateFlags::SIZE | StateFlags::POSITION
    } else {
        StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
    }
}

/// The default window (1120x820) or a remembered one can be larger than a small or newly
/// connected screen: shrink it to fit the work area and centre it.
#[cfg(desktop)]
pub(crate) fn fit_to_screen(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    // A restored maximized window is slightly larger than the work area (its borders sit
    // off-screen); resizing it would un-maximize it.
    if window.is_maximized()? || window.is_fullscreen()? {
        return Ok(());
    }
    let Some(monitor) = window.current_monitor()? else {
        return Ok(());
    };
    let area = monitor.work_area().size;
    let size = window.outer_size()?;
    if size.width <= area.width && size.height <= area.height {
        return Ok(());
    }
    let (width, height) = fitted(size.width, size.height, area.width, area.height);
    window.set_size(tauri::PhysicalSize::new(width, height))?;
    window.center()
}

/// At most 95% of the work area in each direction, never larger than the requested size.
#[cfg(any(desktop, test))]
fn fitted(width: u32, height: u32, area_width: u32, area_height: u32) -> (u32, u32) {
    (
        width.min(area_width / 20 * 19),
        height.min(area_height / 20 * 19),
    )
}

#[cfg(test)]
mod tests {
    use super::fitted;

    #[test]
    fn windows_shrink_to_fit_small_screens_only() {
        assert_eq!(fitted(1120, 820, 1920, 1040), (1120, 820));
        assert_eq!(fitted(1120, 820, 1366, 728), (1120, 684));
        assert_eq!(fitted(1120, 820, 1000, 700), (950, 665));
    }
}
