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
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

@InvokeArg
class FetchArgs {
  lateinit var url: String
}

@InvokeArg
class DownloadArgs {
  lateinit var url: String
  lateinit var name: String
  var onProgress: Channel? = null
}

@InvokeArg
class InstallArgs {
  lateinit var path: String
}

/**
 * Self-update support for the GitHub APK (src/lib/update/android.ts). Only HTTPS GitHub URLs
 * are fetched, downloads go to the app's private cache, and installing always goes through
 * Android's own confirmation prompt; the APK's signature is verified in Rust before that.
 */
@TauriPlugin
class InstallerPlugin(private val activity: Activity) : Plugin(activity) {
  private fun allowed(url: String): Boolean {
    val uri = Uri.parse(url)
    return uri.scheme == "https" && uri.host == "github.com" &&
      uri.path?.startsWith("/Rodrigo-Matuz/kanatype/releases/") == true
  }

  private fun updatesDir(): File = File(activity.cacheDir, "updates").apply { mkdirs() }

  /** Which app installed KanataType (a store package, or null/the package installer). */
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

  /** Whether the user allowed KanataType to install apps ("Install unknown apps"). */
  @Command
  fun allowed(invoke: Invoke) {
    val result = JSObject()
    result.put(
      "value",
      Build.VERSION.SDK_INT < 26 || activity.packageManager.canRequestPackageInstalls(),
    )
    invoke.resolve(result)
  }

  /** Opens the "Install unknown apps" setting for KanataType. */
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
        val text = connection.inputStream.use { stream ->
          val bytes = stream.readBytes()
          if (bytes.size > 256 * 1024) throw IllegalStateException("Response too large")
          String(bytes, Charsets.UTF_8)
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
    Thread {
      val dir = updatesDir()
      dir.listFiles()?.forEach { it.delete() }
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
              if (total > 0 && received - lastReport > 256 * 1024) {
                lastReport = received
                val progress = JSObject()
                progress.put("fraction", received.toDouble() / total)
                args.onProgress?.send(progress)
              }
            }
          }
        }
        val result = JSObject()
        result.put("path", file.absolutePath)
        result.put("size", received)
        result.put("sha256", digest.digest().joinToString("") { "%02x".format(it) })
        invoke.resolve(result)
      } catch (error: Exception) {
        file.delete()
        invoke.reject(error.message ?: "Download failed")
      }
    }.start()
  }

  /** Opens Android's install prompt for a downloaded update (already verified in Rust). */
  @Command
  fun install(invoke: Invoke) {
    val args = invoke.parseArgs(InstallArgs::class.java)
    val file = File(args.path)
    if (file.parentFile?.canonicalPath != updatesDir().canonicalPath || !file.isFile) {
      return invoke.reject("Not a downloaded update")
    }
    val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
    val intent = Intent(Intent.ACTION_VIEW)
      .setDataAndType(uri, "application/vnd.android.package-archive")
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    activity.startActivity(intent)
    invoke.resolve()
  }
}
