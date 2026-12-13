# LOYAR Delivery Staff App

Flutter source for the Delivery Staff application.

## Included in this change
- Four bottom navigation destinations: Home, Item List, Rate Calculator, Profile.
- Rate Calculator loads pickup townships, delivery townships, and route fares from the shared backend endpoint `GET /api/public/townships`.
- Fare calculation uses the Admin-managed route `amount`, `baseKg`, and `extraKgFee` values. The app does not store a separate local fare table.

## Build
Run `flutter pub get`, then `flutter build apk` from this directory.

## Backend requirement
Configure the backend URL on the staff login screen. The backend must expose `GET /api/public/townships` and the Admin-managed `/api/rates` endpoints.
