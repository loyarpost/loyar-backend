# LOYAR Staff Android app

This first Android deliverable is a lightweight WebView client for the Staff Portal at `/staff.html`. It keeps the portal's existing login token in Android WebView storage and uses HTTPS only.

## Build
The repository's GitHub Actions workflow builds a debug APK:

- Workflow: `.github/workflows/android-apk.yml`
- Gradle project: `android/`
- Task: `gradle -p android :app:assembleDebug`
- Artifact: `loyar-staff-debug-apk`

## First launch
Enter the deployed Cloudflare Worker HTTPS origin, without a trailing slash. Example format: `https://<your-worker>.<your-subdomain>.workers.dev`.

The app then opens `/staff.html`. The backend must be deployed and the Staff Portal must be reachable before staff can sign in.

This is a debug APK for initial testing, not a signed Play Store release. A production release will need a signing key, secure key storage in GitHub Actions, app icon/branding, and device testing.
