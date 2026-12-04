package me.matuz.kanatype

import android.app.Activity
import androidx.core.view.WindowCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class AppearanceArgs {
  var dark: Boolean = false
}

/**
 * The page draws behind the system bars, and its theme can differ from the system's, so the app
 * tells Android which icon colour stays readable (src/components/SystemBars.tsx).
 */
@TauriPlugin
class SystemBarsPlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun appearance(invoke: Invoke) {
    val args = invoke.parseArgs(AppearanceArgs::class.java)
    activity.runOnUiThread {
      val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      controller.isAppearanceLightStatusBars = !args.dark
      controller.isAppearanceLightNavigationBars = !args.dark
    }
    invoke.resolve()
  }
}
