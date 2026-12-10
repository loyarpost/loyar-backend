package com.loyar.staff;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    // The Worker explicitly serves this static page path.
    private static final String STAFF_URL =
            "https://loyar-backend.loyarpost.workers.dev/staff.html";

    private WebView web;
    private LinearLayout errorPanel;
    private TextView errorText;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(250,248,244));
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(250,248,244));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(28, 28, 28, 28);
        errorPanel.setVisibility(View.GONE);
        TextView title = new TextView(this);
        title.setText("LOYAR Staff ကို ချိတ်ဆက်မရပါ");
        title.setTextColor(Color.rgb(35,35,45));
        title.setTextSize(20);
        errorPanel.addView(title);
        errorText = new TextView(this);
        errorText.setTextColor(Color.DKGRAY);
        errorText.setTextSize(14);
        errorText.setPadding(0,16,0,16);
        errorPanel.addView(errorText);
        Button retry = new Button(this);
        retry.setText("ပြန်ကြိုးစားမည်");
        retry.setOnClickListener(v -> loadStaff());
        errorPanel.addView(retry);

        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(errorPanel, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Keep HTTPS pages inside the app; block clear-text navigation.
                return !"https".equalsIgnoreCase(r.getUrl().getScheme());
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                errorPanel.setVisibility(View.GONE);
                web.setVisibility(View.VISIBLE);
            }
            @Override public void onPageFinished(WebView v, String url) {
                CookieManager.getInstance().flush();
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showError("အမှားကုဒ်: " + e.getErrorCode() + "\n" + e.getDescription());
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, android.webkit.WebResourceResponse response) {
                if (r.isForMainFrame()) showError("Server HTTP အမှား: " + response.getStatusCode());
            }
            @Override public void onReceivedSslError(WebView v, SslErrorHandler h, android.net.http.SslError e) {
                h.cancel(); // Never bypass certificate validation.
                showError("လုံခြုံရေးလက်မှတ် (SSL) ကို အတည်မပြုနိုင်ပါ။");
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        if (state == null) loadStaff();
        else web.restoreState(state);
    }

    private void loadStaff() {
        errorPanel.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(STAFF_URL);
    }

    private void showError(String message) {
        errorText.setText(message + "\n\nအင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။");
        web.setVisibility(View.GONE);
        errorPanel.setVisibility(View.VISIBLE);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }
    @Override public void onBackPressed() {
        if (web != null && web.getVisibility() == View.VISIBLE && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}