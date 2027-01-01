# Android Build & Monetization Setup

## 1. Sync Web Assets & Icons
Run this from the repository root whenever the web game changes:

```sh
python3 android/sync-web.py
```

## 2. Open in Android Studio
1. Open the `android/` folder in **Android Studio** (Gradle sync downloads Google Mobile Ads, UMP, Play Billing, and WebKit automatically).
2. Connect an Android device or start an emulator and click **Run**.

The project ships with Google's official Android test IDs so you can test interstitials, rewarded revives, and UMP consent safely right away.

## 3. Switch to Live IDs Before Google Play Submission
1. In `android/app/build.gradle.kts`, set your unique `applicationId` (if different from `com.hollowspire.app`).
2. In `android/app/src/main/AndroidManifest.xml`, replace `com.google.android.gms.ads.APPLICATION_ID` with your live Android AdMob App ID.
3. In `android/app/src/main/java/com/hollowspire/app/AdManager.kt`, replace `INTERSTITIAL_UNIT_ID` and `REWARDED_UNIT_ID` with your live Android Ad Unit IDs.
4. In Google Play Console, create a **One-time product** with Product ID `com.hollowspire.removeads` (matching `BillingManager.REMOVE_ADS_PRODUCT_ID`).
5. Use **Build → Generate Signed App Bundle / APK → Android App Bundle (.aab)** to export your release bundle for Google Play.
