package com.loyar.staff

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.*
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

class MainActivity : ComponentActivity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(245, 245, 245)
        window.navigationBarColor = Color.WHITE
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.rgb(250, 248, 245))

        val webView = WebView(this)
        var retryCount = 0
        val mainHandler = Handler(Looper.getMainLooper())
        webView.setBackgroundColor(Color.rgb(250, 248, 245))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            // Allow the WebView HTTP cache to speed up repeat launches.
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = userAgentString + " LOYAR-STAFF/1.0.2 (Android)"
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

        // Native loading layer prevents a blank white screen while the website starts.
        val loadingLayer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.rgb(250, 248, 245))
            val title = TextView(this@MainActivity).apply {
                text = "LOYAR STAFF"
                textSize = 23f
                setTextColor(Color.rgb(242, 79, 12))
                gravity = Gravity.CENTER
            }
            val progress = ProgressBar(this@MainActivity).apply {
                isIndeterminate = true
            }
            val message = TextView(this@MainActivity).apply {
                text = "ခဏစောင့်ပေးပါ..."
                textSize = 14f
                setTextColor(Color.rgb(110, 110, 110))
                gravity = Gravity.CENTER
            }
            addView(title, LinearLayout.LayoutParams(-2, -2).apply { bottomMargin = 22 })
            addView(progress, LinearLayout.LayoutParams(-2, -2).apply { bottomMargin = 16 })
            addView(message, LinearLayout.LayoutParams(-2, -2))
        }

        root.addView(webView, FrameLayout.LayoutParams(-1, -1))
        root.addView(loadingLayer, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)

        webView.webViewClient = object : WebViewClient() {
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame && retryCount < 2) {
                    retryCount++
                    mainHandler.postDelayed({
                        loadingLayer.visibility = View.VISIBLE
                        view.loadUrl("https://loyar-backend.loyarpost.workers.dev/staff")
                    }, 1200L * retryCount)
                }
            }
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                loadingLayer.visibility = View.VISIBLE
            }
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                retryCount = 0
                loadingLayer.visibility = View.GONE
                if (url?.startsWith("https://loyar-backend.loyarpost.workers.dev/staff") == true) {
                    val js = """
                      (function(){
                        document.querySelectorAll('img').forEach(function(img){
                          var src=(img.getAttribute('src')||'').toLowerCase();
                          if(src.includes('logo.png') || src.includes('loyar-logo')){
                            img.src='https://loyar-backend.loyarpost.workers.dev/logo.png?app=staff-1.0.2';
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

        if (savedInstanceState == null) webView.loadUrl("https://loyar-backend.loyarpost.workers.dev/staff")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }
}
