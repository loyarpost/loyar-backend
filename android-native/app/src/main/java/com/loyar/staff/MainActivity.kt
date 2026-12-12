package com.loyar.staff

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

class MainActivity : ComponentActivity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(245, 245, 245)
        window.navigationBarColor = android.graphics.Color.WHITE
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR

        val webView = WebView(this)
        var retryCount = 0
        val mainHandler = Handler(Looper.getMainLooper())
        webView.setBackgroundColor(android.graphics.Color.rgb(250, 248, 245))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            userAgentString = userAgentString + " LOYAR-STAFF/1.0 (Android)"
            loadsImagesAutomatically = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = true
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame && retryCount < 2) {
                    retryCount++
                    mainHandler.postDelayed({ view.loadUrl("https://loyar-backend.loyarpost.workers.dev/staff") }, 1800L * retryCount)
                }
            }
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
            }
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                retryCount = 0
                if (url?.startsWith("https://loyar-backend.loyarpost.workers.dev/staff") == true) {
                    val js = """
                      (function(){
                        document.querySelectorAll('img').forEach(function(img){
                          var src=(img.getAttribute('src')||'').toLowerCase();
                          if(src.includes('logo.png') || src.includes('loyar-logo')){
                            img.src='https://loyar-backend.loyarpost.workers.dev/logo.png?app=staff-1.0.1';
                            img.style.objectFit='contain';
                          }
                        });
                        var style=document.createElement('style');
                        style.textContent='html,body{overscroll-behavior:none}';
                        document.head.appendChild(style);
                      })();
                    """.trimIndent()
                    view?.evaluateJavascript(js, null)
                }
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                // Keep HTTPS redirects and Cloudflare challenge resources inside WebView.
                return request.url.scheme != "https"
            }
        }
        setContentView(webView)
        if (savedInstanceState == null) webView.loadUrl("https://loyar-backend.loyarpost.workers.dev/staff")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }
}
