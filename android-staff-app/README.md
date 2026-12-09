# LOYAR Delivery Staff — Android

This is a dedicated Android APK wrapper for the existing LOYAR Delivery Staff web portal. It does not include the admin or customer interfaces.

- App name: LOYAR Delivery Staff
- Android application ID: `com.loyar.delivery.staff`
- Staff portal: `https://loyar-backend.loyarpost.workers.dev/staff`
- Backend/API: the existing deployed LOYAR service

## Build the APK

The GitHub Actions workflow `Build LOYAR Staff APK` creates a debug APK on pushes to this branch when files under `android-staff-app/` change, or when run manually.

After the workflow succeeds, open the workflow run in GitHub Actions and download the `loyar-delivery-staff-debug-apk` artifact. The APK is a WebView app and requires an internet connection to use the hosted staff portal.

## Important

This app loads the existing hosted staff website; it does not copy or modify the backend, database, admin portal, or customer portal. Staff login and API access continue to be handled by the existing service. Test login, order assignment, status updates, COD and deposits on a real Android phone before distributing it.
