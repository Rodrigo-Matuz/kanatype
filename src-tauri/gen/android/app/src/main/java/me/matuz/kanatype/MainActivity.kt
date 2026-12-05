package me.matuz.kanatype

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : TauriActivity() {
  private var safeAreaScript: ScriptHandler? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  /**
   * The page draws behind the status and navigation bars (edge-to-edge), so it needs their
   * sizes: they become the CSS variables --safe-top/right/bottom/left (in CSS pixels), used by
   * the header and footer. Set for the current page and, through a document-start script, for
   * every later load. While the keyboard is open, it covers the navigation bar, so the
   * WebView is shrunk instead (below).
   */
  override fun onWebViewCreate(webView: WebView) {
    ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
      )
      val density = view.resources.displayMetrics.density
      val values = listOf("top" to bars.top, "right" to bars.right, "bottom" to bars.bottom, "left" to bars.left)
        .joinToString("") { (side, px) -> "s.setProperty('--safe-$side','${px / density}px');" }
      // The WebView's user agent reports a frozen "Android 10", so the real API level is passed
      // too (src/lib/platform.ts: Android 13+ shows its own "Copied" confirmation).
      val script = "(function(){var s=document.documentElement.style;$values" +
        "window.__kanatypeAndroidSdk=${android.os.Build.VERSION.SDK_INT};})();"
      if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
        safeAreaScript?.remove()
        safeAreaScript = WebViewCompat.addDocumentStartJavaScript(webView, script, setOf("*"))
      }
      webView.evaluateJavascript(script, null)
      // Edge-to-edge windows aren't resized for the keyboard: shrink the WebView by its height,
      // so the page's viewport ends above it and the focused answer field scrolls into view.
      val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      (view.parent as? android.view.View)?.setPadding(0, 0, 0, keyboard)
      insets
    }
  }
}
