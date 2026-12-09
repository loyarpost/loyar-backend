package com.loyar.delivery.staff;

import android.net.Uri;
import android.os.Bundle;
import android.content.Intent;

import androidx.browser.customtabs.CustomTabsIntent;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String STAFF_URL = "https://loyar-backend.loyarpost.workers.dev/staff";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build();

        try {
            customTabsIntent.launchUrl(this, Uri.parse(STAFF_URL));
        } catch (Exception e) {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(STAFF_URL));
            startActivity(browserIntent);
        }
    }
}
