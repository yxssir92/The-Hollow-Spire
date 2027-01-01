# iOS Build & Monetization Setup

## 1. Sync Web Assets
Run this from the repository root whenever the web game changes:

```sh
python3 ios/sync-web.py
```

## 2. Add Google Mobile Ads (AdMob + UMP) in Xcode
Open `ios/TheHollowSpire.xcodeproj` in Xcode, then:

1. Go to **File → Add Package Dependencies…**
2. Paste: `https://github.com/googleads/swift-package-manager-google-mobile-ads`
3. Select **Up to Next Major Version** (`12.0.0` or newer) and add the `GoogleMobileAds` product to the **TheHollowSpire** target.
4. Set your **Team** and unique **Bundle Identifier** under **Signing & Capabilities**, and add the **In-App Purchase** capability.

The project ships with Google's official test IDs so you can test interstitials, rewarded revives, UMP consent, and ATT safely on your iPhone right away.

## 3. Switch to Live IDs Before App Store Submission
1. In `ios/TheHollowSpire/Info.plist`, replace `GADApplicationIdentifier` with your live iOS AdMob App ID.
2. In `ios/TheHollowSpire/AdManager.swift`, replace `AdConfig.interstitialUnitID` and `AdConfig.rewardedUnitID` with your live iOS Ad Unit IDs.
3. In App Store Connect, create a **Non-Consumable** In-App Purchase with Product ID `com.hollowspire.removeads` (matching `StoreManager.removeAdsProductID`).
