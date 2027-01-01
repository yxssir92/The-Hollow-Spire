import AppTrackingTransparency
import Foundation
import UIKit

#if canImport(GoogleMobileAds)
import GoogleMobileAds
#endif
#if canImport(UserMessagingPlatform)
import UserMessagingPlatform
#endif

enum AdConfig {
    // Official Google AdMob test unit IDs. Replace with your live AdMob IDs before release.
    static let interstitialUnitID = "ca-app-pub-3940256099942544/4411468910"
    static let rewardedUnitID = "ca-app-pub-3940256099942544/1712485313"
}

@MainActor
final class AdManager: NSObject {
    var onStateChange: ((_ interstitialReady: Bool, _ rewardedReady: Bool) -> Void)?

    private var adsRemoved = false
    private var started = false

    #if canImport(GoogleMobileAds)
    private var interstitialAd: InterstitialAd?
    private var rewardedAd: RewardedAd?
    private var isLoadingInterstitial = false
    private var isLoadingRewarded = false
    private var pendingInterstitialClose: (() -> Void)?
    private var pendingRewardedResult: ((Bool) -> Void)?
    private var earnedCurrentReward = false
    #endif

    var isInterstitialReady: Bool {
        #if canImport(GoogleMobileAds)
        return !adsRemoved && interstitialAd != nil
        #else
        return false
        #endif
    }

    var isRewardedReady: Bool {
        #if canImport(GoogleMobileAds)
        return rewardedAd != nil
        #else
        return false
        #endif
    }

    func start(from viewController: UIViewController) {
        guard !started else {
            notifyState()
            return
        }
        started = true

        #if canImport(UserMessagingPlatform)
        let parameters = RequestParameters()
        ConsentInformation.shared.requestConsentInfoUpdate(with: parameters) { [weak self, weak viewController] _ in
            Task { @MainActor [weak self, weak viewController] in
                guard let self else { return }
                if let vc = viewController {
                    ConsentForm.loadAndPresentIfRequired(from: vc) { [weak self] _ in
                        Task { @MainActor [weak self] in
                            await self?.requestTrackingAndStartAds()
                        }
                    }
                } else {
                    await self.requestTrackingAndStartAds()
                }
            }
        }
        #else
        Task { [weak self] in
            await self?.requestTrackingAndStartAds()
        }
        #endif
    }

    func setAdsRemoved(_ removed: Bool) {
        adsRemoved = removed
        #if canImport(GoogleMobileAds)
        if removed {
            interstitialAd = nil
        } else if started {
            preloadInterstitial()
        }
        #endif
        notifyState()
    }

    func showInterstitial(from viewController: UIViewController, onClosed: @escaping () -> Void) {
        #if canImport(GoogleMobileAds)
        guard !adsRemoved, let ad = interstitialAd else {
            preloadInterstitial()
            onClosed()
            return
        }
        interstitialAd = nil
        notifyState()
        pendingInterstitialClose = onClosed
        ad.fullScreenContentDelegate = self
        ad.present(from: viewController)
        #else
        onClosed()
        #endif
    }

    func showRewarded(from viewController: UIViewController, onResult: @escaping (Bool) -> Void) {
        #if canImport(GoogleMobileAds)
        guard let ad = rewardedAd else {
            preloadRewarded()
            onResult(false)
            return
        }
        rewardedAd = nil
        notifyState()
        earnedCurrentReward = false
        pendingRewardedResult = onResult
        ad.fullScreenContentDelegate = self
        ad.present(from: viewController) { [weak self] in
            Task { @MainActor [weak self] in
                self?.earnedCurrentReward = true
            }
        }
        #else
        onResult(false)
        #endif
    }

    private func requestTrackingAndStartAds() async {
        if ATTrackingManager.trackingAuthorizationStatus == .notDetermined {
            await withCheckedContinuation { continuation in
                ATTrackingManager.requestTrackingAuthorization { _ in
                    continuation.resume()
                }
            }
        }

        #if canImport(GoogleMobileAds)
        await MobileAds.shared.start()
        if !adsRemoved {
            preloadInterstitial()
        }
        preloadRewarded()
        #endif
        notifyState()
    }

    #if canImport(GoogleMobileAds)
    private func preloadInterstitial() {
        guard !adsRemoved, interstitialAd == nil, !isLoadingInterstitial else { return }
        isLoadingInterstitial = true
        Task { [weak self] in
            do {
                let ad = try await InterstitialAd.load(
                    with: AdConfig.interstitialUnitID,
                    request: Request()
                )
                await MainActor.run {
                    guard let self else { return }
                    self.isLoadingInterstitial = false
                    if !self.adsRemoved {
                        self.interstitialAd = ad
                    }
                    self.notifyState()
                }
            } catch {
                await MainActor.run {
                    self?.isLoadingInterstitial = false
                    self?.notifyState()
                }
            }
        }
    }

    private func preloadRewarded() {
        guard rewardedAd == nil, !isLoadingRewarded else { return }
        isLoadingRewarded = true
        Task { [weak self] in
            do {
                let ad = try await RewardedAd.load(
                    with: AdConfig.rewardedUnitID,
                    request: Request()
                )
                await MainActor.run {
                    guard let self else { return }
                    self.isLoadingRewarded = false
                    self.rewardedAd = ad
                    self.notifyState()
                }
            } catch {
                await MainActor.run {
                    self?.isLoadingRewarded = false
                    self?.notifyState()
                }
            }
        }
    }
    #endif

    private func notifyState() {
        onStateChange?(isInterstitialReady, isRewardedReady)
    }
}

#if canImport(GoogleMobileAds)
extension AdManager: FullScreenContentDelegate {
    nonisolated func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        Task { @MainActor [weak self] in
            guard let self else { return }
            if let onClosed = self.pendingInterstitialClose {
                self.pendingInterstitialClose = nil
                onClosed()
                self.preloadInterstitial()
            } else if let onResult = self.pendingRewardedResult {
                let earned = self.earnedCurrentReward
                self.earnedCurrentReward = false
                self.pendingRewardedResult = nil
                onResult(earned)
                self.preloadRewarded()
            }
        }
    }

    nonisolated func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        Task { @MainActor [weak self] in
            guard let self else { return }
            if let onClosed = self.pendingInterstitialClose {
                self.pendingInterstitialClose = nil
                onClosed()
                self.preloadInterstitial()
            } else if let onResult = self.pendingRewardedResult {
                self.earnedCurrentReward = false
                self.pendingRewardedResult = nil
                onResult(false)
                self.preloadRewarded()
            }
        }
    }
}
#endif
