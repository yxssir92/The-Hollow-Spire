package com.hollowspire.app

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var adManager: AdManager
    private lateinit var billingManager: BillingManager
    private var webReady = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveFullscreen()

        adManager = AdManager(this) { interstitialReady, rewardedReady ->
            pushAdState(interstitialReady, rewardedReady)
        }
        billingManager = BillingManager(
            activity = this,
            onAdsRemovedChanged = { removed ->
                adManager.setAdsRemoved(removed)
                pushAdsRemoved(removed)
            },
            onError = { message ->
                pushIapError(message)
            }
        )

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#10100F"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = WebView.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            addJavascriptInterface(HollowSpireBridge(), "HollowSpireAndroid")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val url = request.url
                    if (url.host == "appassets.androidplatform.net") {
                        return false
                    }
                    if (url.scheme == "https" || url.scheme == "http") {
                        startActivity(Intent(Intent.ACTION_VIEW, url))
                    }
                    return true
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    webReady = true
                    pushAdsRemoved(billingManager.isAdsRemoved)
                    pushAdState(adManager.isInterstitialReady, adManager.isRewardedReady)
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")

        adManager.start()
        billingManager.start()
    }

    override fun onResume() {
        super.onResume()
        enableImmersiveFullscreen()
        webView.onResume()
        billingManager.start()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        billingManager.destroy()
        webView.destroy()
        super.onDestroy()
    }

    private fun enableImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    private fun pushAdState(interstitialReady: Boolean, rewardedReady: Boolean) {
        evalNative("onAdState({interstitial:$interstitialReady,rewarded:$rewardedReady})")
    }

    private fun pushAdsRemoved(removed: Boolean) {
        evalNative("onAdsRemoved($removed)")
    }

    private fun pushIapError(message: String) {
        val quoted = JSONObject.quote(message)
        evalNative("onIapError($quoted)")
    }

    private fun evalNative(call: String) {
        if (!webReady) return
        runOnUiThread {
            webView.evaluateJavascript("window.__hollowNative && window.__hollowNative.$call;", null)
        }
    }

    private fun triggerHaptic(kind: String) {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        } ?: return
        if (!vibrator.hasVibrator()) return

        val (durationMs, amplitude) = when (kind) {
            "step" -> 10L to 45
            "rest", "unlock" -> 22L to 120
            "warn" -> 18L to 150
            "death" -> 45L to 220
            else -> 12L to 70
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(durationMs, amplitude))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(durationMs)
        }
    }

    private fun shareScoreCard(dataUrl: String) {
        val prefix = "data:image/png;base64,"
        if (!dataUrl.startsWith(prefix)) return
        val bytes = try {
            Base64.decode(dataUrl.removePrefix(prefix), Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return
        }

        val dir = File(cacheDir, "shared_cards").apply { mkdirs() }
        val file = File(dir, "hollow-spire-score.png")
        file.writeBytes(bytes)

        val uri: Uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(intent, "Share score card"))
    }

    inner class HollowSpireBridge {
        @JavascriptInterface
        fun haptic(kind: String) {
            runOnUiThread { triggerHaptic(kind) }
        }

        @JavascriptInterface
        fun shareCard(dataUrl: String) {
            runOnUiThread { shareScoreCard(dataUrl) }
        }

        @JavascriptInterface
        fun showInterstitial() {
            runOnUiThread {
                adManager.showInterstitial {
                    evalNative("onInterstitialClosed()")
                }
            }
        }

        @JavascriptInterface
        fun showRewarded() {
            runOnUiThread {
                adManager.showRewarded { earned ->
                    evalNative("onRewardedResult($earned)")
                }
            }
        }

        @JavascriptInterface
        fun purchaseRemoveAds() {
            runOnUiThread { billingManager.purchaseRemoveAds() }
        }

        @JavascriptInterface
        fun restorePurchases() {
            runOnUiThread { billingManager.restorePurchases() }
        }
    }
}
