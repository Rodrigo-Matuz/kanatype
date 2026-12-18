package me.matuz.kanatype

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

@InvokeArg
class FetchArgs {
  lateinit var url: String
}

@InvokeArg
class DownloadArgs {
  lateinit var url: String
  lateinit var name: String
  /** The size `mobile.json` promises; the download is cut off as soon as it exceeds it. */
  var maxBytes: Long = 0
  var onProgress: Channel? = null
}

@InvokeArg
class InstallArgs {
  lateinit var path: String
}

@InvokeArg
class MarkVerifiedArgs {
  lateinit var path: String
  lateinit var sha256: String
}

private const val MAX_FEED_BYTES = 256 * 1024

/**
 * Self-update support for the GitHub APK (src/lib/update/android.ts). Only HTTPS GitHub URLs
 * are fetched, downloads go to the app's private cache, and installing always goes through
 * Android's own confirmation prompt; the APK's signature is verified in Rust before that, and
 * `install` refuses a file Rust has not reported as verified (`markVerified`).
 */
@TauriPlugin
class InstallerPlugin(private val activity: Activity) : Plugin(activity) {
  /** SHA-256 of each downloaded file, as computed while it was written. */
  private val downloaded = ConcurrentHashMap<String, String>()

  /** SHA-256 of each file Rust verified the signature of, as Rust computed it. */
  private val verified = ConcurrentHashMap<String, String>()

  private fun allowed(url: String): Boolean {
    val uri = Uri.parse(url)
    // `pathSegments` are decoded, so `%2e%2e` is caught as well as a plain `..`.
    val climbs = uri.pathSegments.any { it == ".." || it == "." }
    return uri.scheme == "https" && uri.host == "github.com" && !climbs &&
      uri.path?.startsWith("/Rodrigo-Matuz/kanatype/releases/") == true
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun updatesDir(): File = File(activity.cacheDir, "updates").apply { mkdirs() }

  /** Which app installed KanaType (a store package, or null/the package installer). */
  @Command
  fun source(invoke: Invoke) {
    val name = activity.packageName
    val installer = try {
      if (Build.VERSION.SDK_INT >= 30) {
        activity.packageManager.getInstallSourceInfo(name).installingPackageName
      } else {
        @Suppress("DEPRECATION")
        activity.packageManager.getInstallerPackageName(name)
      }
    } catch (_: Exception) {
      null
    }
    val result = JSObject()
    result.put("installer", installer)
    invoke.resolve(result)
  }

  /** Whether the user allowed KanaType to install apps ("Install unknown apps"). */
  @Command
  fun allowed(invoke: Invoke) {
    val result = JSObject()
    result.put(
      "value",
      Build.VERSION.SDK_INT < 26 || activity.packageManager.canRequestPackageInstalls(),
    )
    invoke.resolve(result)
  }

  /** Opens the "Install unknown apps" setting for KanaType. */
  @Command
  fun allow(invoke: Invoke) {
    if (Build.VERSION.SDK_INT >= 26) {
      val intent = Intent(
        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
        Uri.parse("package:${activity.packageName}"),
      )
      activity.startActivity(intent)
    }
    invoke.resolve()
  }

  @Command
  fun fetch(invoke: Invoke) {
    val args = invoke.parseArgs(FetchArgs::class.java)
    if (!allowed(args.url)) return invoke.reject("URL not allowed")
    Thread {
      try {
        val connection = URL(args.url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 15_000
        if (connection.responseCode != 200) {
          invoke.reject("HTTP ${connection.responseCode}")
          return@Thread
        }
        if (connection.contentLengthLong > MAX_FEED_BYTES) {
          throw IllegalStateException("Response too large")
        }
        // Read in pieces and stop at the limit, so a huge body is never held in memory.
        val text = connection.inputStream.use { stream ->
          val bytes = ByteArrayOutputStream()
          val buffer = ByteArray(8 * 1024)
          while (true) {
            val read = stream.read(buffer)
            if (read < 0) break
            if (bytes.size() + read > MAX_FEED_BYTES) throw IllegalStateException("Response too large")
            bytes.write(buffer, 0, read)
          }
          String(bytes.toByteArray(), Charsets.UTF_8)
        }
        val result = JSObject()
        result.put("text", text)
        invoke.resolve(result)
      } catch (error: Exception) {
        invoke.reject(error.message ?: "Fetch failed")
      }
    }.start()
  }

  /** Downloads into the private update cache, reporting progress; returns path, size, SHA-256. */
  @Command
  fun download(invoke: Invoke) {
    val args = invoke.parseArgs(DownloadArgs::class.java)
    if (!allowed(args.url)) return invoke.reject("URL not allowed")
    if (!Regex("^[A-Za-z0-9._-]+\\.apk$").matches(args.name)) return invoke.reject("Bad file name")
    if (args.maxBytes <= 0) return invoke.reject("Missing expected size")
    Thread {
      val dir = updatesDir()
      dir.listFiles()?.forEach { it.delete() }
      downloaded.clear()
      verified.clear()
      val file = File(dir, args.name)
      try {
        val connection = URL(args.url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15_000
        connection.readTimeout = 30_000
        if (connection.responseCode != 200) {
          invoke.reject("HTTP ${connection.responseCode}")
          return@Thread
        }
        val total = connection.contentLengthLong
        if (total > args.maxBytes) throw IllegalStateException("The download is larger than the release says")
        val digest = MessageDigest.getInstance("SHA-256")
        var received = 0L
        var lastReport = 0L
        connection.inputStream.use { input ->
          file.outputStream().use { output ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              output.write(buffer, 0, read)
              digest.update(buffer, 0, read)
              received += read
              if (received > args.maxBytes) {
                throw IllegalStateException("The download is larger than the release says")
              }
              if (total > 0 && received - lastReport > 256 * 1024) {
                lastReport = received
                val progress = JSObject()
                progress.put("fraction", received.toDouble() / total)
                args.onProgress?.send(progress)
              }
            }
          }
        }
        val sha = digest.digest().joinToString("") { "%02x".format(it) }
        downloaded[file.absolutePath] = sha
        val result = JSObject()
        result.put("path", file.absolutePath)
        result.put("size", received)
        result.put("sha256", sha)
        invoke.resolve(result)
      } catch (error: Exception) {
        file.delete()
        invoke.reject(error.message ?: "Download failed")
      }
    }.start()
  }

  /**
   * Called by Rust (`verify_update`) once the update's signature checked out, with the SHA-256 of
   * the bytes it verified. Only the file this plugin downloaded can be marked.
   */
  @Command
  fun markVerified(invoke: Invoke) {
    val args = invoke.parseArgs(MarkVerifiedArgs::class.java)
    val sha = downloaded[args.path]
    if (sha == null || !sha.equals(args.sha256, ignoreCase = true)) {
      return invoke.reject("Not the file that was downloaded")
    }
    verified[args.path] = sha
    invoke.resolve()
  }

  /** Opens Android's install prompt for a downloaded update that Rust has verified. */
  @Command
  fun install(invoke: Invoke) {
    val args = invoke.parseArgs(InstallArgs::class.java)
    val file = File(args.path)
    if (file.parentFile?.canonicalPath != updatesDir().canonicalPath || !file.isFile) {
      return invoke.reject("Not a downloaded update")
    }
    val expected = verified[file.absolutePath] ?: return invoke.reject("The update was not verified")
    Thread {
      try {
        // The file must still be exactly what was verified.
        if (!sha256(file).equals(expected, ignoreCase = true)) {
          invoke.reject("The update changed after it was verified")
          return@Thread
        }
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_VIEW)
          .setDataAndType(uri, "application/vnd.android.package-archive")
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        activity.startActivity(intent)
        invoke.resolve()
      } catch (error: Exception) {
        invoke.reject(error.message ?: "Install failed")
      }
    }.start()
  }
}
