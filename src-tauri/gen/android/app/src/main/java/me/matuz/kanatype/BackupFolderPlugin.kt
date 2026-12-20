package me.matuz.kanatype

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import androidx.documentfile.provider.DocumentFile
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.IOException
import org.json.JSONObject

@InvokeArg
class BackupNameArgs {
  lateinit var name: String
}

@InvokeArg
class BackupWriteArgs {
  lateinit var name: String
  lateinit var contents: String
}

private const val PREFS = "kanatype-backup-folder"
private const val TREE_KEY = "tree"

/** A backup is a UTF-8 JSON text of the learner's own data; refuse anything larger than this. */
private const val MAX_BYTES = 256L * 1024 * 1024

/** The only file names this plugin reads, writes or deletes: the same pattern as the desktop app. */
private val BACKUP_NAME = Regex("^kanatype-backup-\\d{4}-\\d{2}-\\d{2}T\\d{6}Z\\.json$")

/**
 * Automatic backup to a folder the learner picks (src/lib/storage/autoBackup.ts, the Android side
 * of `BackupFolder`; the desktop side is src-tauri/src/backup). The folder comes from Android's own
 * folder picker (the Storage Access Framework), so the app gets access to exactly that folder and
 * nothing else, and keeps it across restarts through a persisted permission. The web page never
 * names a location: every command works inside that one folder, on files named exactly like our
 * backups. Failures are rejected with the same short codes the desktop uses (`no-folder`,
 * `folder-missing`, `not-writable`, `bad-name`, `too-large`, or `io: ...`).
 */
@TauriPlugin
class BackupFolderPlugin(private val activity: Activity) : Plugin(activity) {
  private fun prefs() = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun savedTree(): Uri? = prefs().getString(TREE_KEY, null)?.let { Uri.parse(it) }

  /** Whether Android still lets this app read and write the folder (the learner can revoke it). */
  private fun permitted(tree: Uri): Boolean =
    activity.contentResolver.persistedUriPermissions.any {
      it.uri == tree && it.isReadPermission && it.isWritePermission
    }

  /** The folder as a document, or null when it is gone, not a folder or no longer allowed. */
  private fun folder(tree: Uri): DocumentFile? {
    if (!permitted(tree)) return null
    val root = DocumentFile.fromTreeUri(activity, tree) ?: return null
    return if (root.exists() && root.isDirectory && root.canWrite()) root else null
  }

  /** A readable place for the page to show, like "Internal storage/Documents/KanaType". */
  private fun describe(tree: Uri): String {
    val id = try {
      DocumentsContract.getTreeDocumentId(tree)
    } catch (_: Exception) {
      null
    }
    if (id != null && id.contains(":")) {
      val volume = id.substringBefore(":")
      val path = id.substringAfter(":").trim('/')
      val label = if (volume == "primary") "Internal storage" else volume
      return if (path.isEmpty()) label else "$label/$path"
    }
    return DocumentFile.fromTreeUri(activity, tree)?.name ?: tree.toString()
  }

  /** Runs `work` off the main thread and answers the call with its result or a short error code. */
  private fun background(invoke: Invoke, work: () -> JSObject) {
    Thread {
      try {
        invoke.resolve(work())
      } catch (error: BackupFailure) {
        invoke.reject(error.code)
      } catch (_: SecurityException) {
        invoke.reject("folder-missing")
      } catch (error: Exception) {
        invoke.reject("io: ${error.message}")
      }
    }.start()
  }

  /**
   * The chosen folder (null when automatic backup is off). A JSON object drops a key whose value is
   * a plain Kotlin null, so "none" is sent as `JSONObject.NULL`; the page also reads a missing
   * `value` as none.
   */
  @Command
  fun folder(invoke: Invoke) {
    invoke.resolve(JSObject().put("value", savedTree()?.let { describe(it) } ?: JSONObject.NULL))
  }

  /** Opens Android's folder picker. */
  @Command
  fun choose(invoke: Invoke) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
      Intent.FLAG_GRANT_READ_URI_PERMISSION or
        Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
        Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
        Intent.FLAG_GRANT_PREFIX_URI_PERMISSION,
    )
    startActivityForResult(invoke, intent, "chosen")
  }

  @ActivityCallback
  fun chosen(invoke: Invoke, result: ActivityResult) {
    val tree = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || tree == null) {
      // The picker was closed without choosing.
      return invoke.resolve(JSObject().put("value", JSONObject.NULL))
    }
    background(invoke) {
      val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
      activity.contentResolver.takePersistableUriPermission(tree, flags)
      val root = folder(tree) ?: throw BackupFailure("not-writable")
      // A file made and removed again shows that the folder really takes files.
      val probe = root.createFile("text/plain", "kanatype-write-test")
        ?: throw BackupFailure("not-writable")
      probe.delete()
      // Only one folder is ever held: give the previous one's permission back.
      savedTree()?.takeIf { it != tree }?.let { release(it) }
      prefs().edit().putString(TREE_KEY, tree.toString()).apply()
      JSObject().put("value", describe(tree))
    }
  }

  /** Forgets the folder and gives its permission back. The backups stay where they are. */
  @Command
  fun clear(invoke: Invoke) {
    savedTree()?.let { release(it) }
    prefs().edit().remove(TREE_KEY).apply()
    invoke.resolve()
  }

  private fun release(tree: Uri) {
    try {
      val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
      activity.contentResolver.releasePersistableUriPermission(tree, flags)
    } catch (_: Exception) {
      // Already gone: nothing to give back.
    }
  }

  private fun chosenFolder(): DocumentFile {
    val tree = savedTree() ?: throw BackupFailure("no-folder")
    return folder(tree) ?: throw BackupFailure("folder-missing")
  }

  private fun checked(name: String) {
    if (!BACKUP_NAME.matches(name)) throw BackupFailure("bad-name")
  }

  /** The backups in the folder, newest name first. */
  @Command
  fun list(invoke: Invoke) {
    background(invoke) {
      val files = chosenFolder().listFiles()
        .filter { it.isFile && it.name?.let { name -> BACKUP_NAME.matches(name) } == true }
        .sortedByDescending { it.name }
      val array = JSArray()
      for (file in files) {
        val entry = JSObject()
        entry.put("name", file.name)
        entry.put("size", file.length())
        entry.put("modifiedMs", file.lastModified())
        array.put(entry)
      }
      JSObject().put("files", array)
    }
  }

  /** Writes one backup, replacing a file of that name. A failed write leaves no partial file. */
  @Command
  fun write(invoke: Invoke) {
    val args = invoke.parseArgs(BackupWriteArgs::class.java)
    background(invoke) {
      checked(args.name)
      val bytes = args.contents.toByteArray(Charsets.UTF_8)
      if (bytes.size > MAX_BYTES) throw BackupFailure("too-large")
      val root = chosenFolder()
      val existing = root.findFile(args.name)
      val target = existing ?: root.createFile("application/json", args.name)
        ?: throw IOException("could not create the file")
      try {
        val output = activity.contentResolver.openOutputStream(target.uri, "wt")
          ?: throw IOException("could not open the file")
        output.use { it.write(bytes) }
      } catch (error: Exception) {
        // A file made for this write must not stay behind half written.
        if (existing == null) target.delete()
        throw error
      }
      JSObject()
    }
  }

  /** Deletes one backup. A file that is already gone is fine. */
  @Command
  fun remove(invoke: Invoke) {
    val args = invoke.parseArgs(BackupNameArgs::class.java)
    background(invoke) {
      checked(args.name)
      chosenFolder().findFile(args.name)?.delete()
      JSObject()
    }
  }

  /** The text of one backup. */
  @Command
  fun read(invoke: Invoke) {
    val args = invoke.parseArgs(BackupNameArgs::class.java)
    background(invoke) {
      checked(args.name)
      val file = chosenFolder().findFile(args.name) ?: throw IOException("no such backup")
      if (file.length() > MAX_BYTES) throw BackupFailure("too-large")
      val input = activity.contentResolver.openInputStream(file.uri)
        ?: throw IOException("could not open the file")
      JSObject().put("value", input.use { String(it.readBytes(), Charsets.UTF_8) })
    }
  }
}

/** A failure the page has a sentence for; `code` is what the call is rejected with. */
private class BackupFailure(val code: String) : Exception(code)
