package com.loyar.staff;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Color;
import android.view.Gravity;
import android.text.InputType;
import android.content.SharedPreferences;

public class MainActivity extends Activity {
    private LinearLayout root;
    private WebView web;
    private EditText urlInput;
    private SharedPreferences prefs;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("loyar_staff", MODE_PRIVATE);
        String saved = prefs.getString("base_url", "");
        if (saved.isEmpty()) showSetup(); else openPortal(saved);
    }

    private void showSetup() {
        root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(28, 48, 28, 24); root.setGravity(Gravity.CENTER_VERTICAL); root.setBackgroundColor(Color.WHITE);
        TextView title = new TextView(this); title.setText("LOYAR Staff"); title.setTextSize(28); title.setTextColor(Color.rgb(20,45,80)); root.addView(title);
        TextView help = new TextView(this); help.setText("ထည့်သွင်းထားသော Cloudflare Worker URL ကို ထည့်ပါ။ ဥပမာ https://your-worker.workers.dev"); help.setTextSize(16); help.setPadding(0,18,0,18); root.addView(help);
        urlInput = new EditText(this); urlInput.setSingleLine(true); urlInput.setInputType(InputType.TYPE_TEXT_VARIATION_URI); urlInput.setHint("https://your-worker.workers.dev"); root.addView(urlInput);
        Button go = new Button(this); go.setText("Staff Portal ဖွင့်မည်"); root.addView(go); go.setOnClickListener(v -> { String url=urlInput.getText().toString().trim().replaceAll("/+$", ""); if (!url.matches("https://[^\\s]+")) { urlInput.setError("HTTPS URL မှန်ကန်စွာ ထည့်ပါ"); return; } prefs.edit().putString("base_url",url).apply(); openPortal(url); });
        setContentView(root);
    }

    private void openPortal(String base) {
        root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        Button change = new Button(this); change.setText("Server URL ပြောင်းရန်"); root.addView(change); change.setOnClickListener(v -> { if(web!=null) web.destroy(); prefs.edit().remove("base_url").apply(); showSetup(); });
        web = new WebView(this); web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true); web.setWebViewClient(new WebViewClient()); web.setWebChromeClient(new WebChromeClient()); root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root); web.loadUrl(base + "/staff.html");
    }
    @Override public void onBackPressed() { if(web!=null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if(web!=null) web.destroy(); super.onDestroy(); }
}
