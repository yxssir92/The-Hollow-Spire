package com.hollowspire.app

import android.app.Activity
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform

object AdConfig {
    // Official Google AdMob Android test unit IDs. Replace with your live IDs before release.
    const val INTERSTITIAL_UNIT_ID = "ca-app-pub-3940256099942544/1033173712"
    const val REWARDED_UNIT_ID = "ca-app-pub-3940256099942544/5224354917"
}

class AdManager(
    private val activity: Activity,
    private val onStateChange: (interstitialReady: Boolean, rewardedReady: Boolean) -> Unit
) {
    private var started = false
    private var adsRemoved = false
    private var interstitialAd: InterstitialAd? = null
    private var rewardedAd: RewardedAd? = null
    private var loadingInterstitial = false
    private var loadingRewarded = false

    val isInterstitialReady: Boolean
        get() = !adsRemoved && interstitialAd != null

    val isRewardedReady: Boolean
        get() = rewardedAd != null

    fun start() {
        if (started) {
            notifyState()
            return
        }
        started = true

        val params = ConsentRequestParameters.Builder().build()
        val consentInfo = UserMessagingPlatform.getConsentInformation(activity)
        consentInfo.requestConsentInfoUpdate(
            activity,
            params,
            {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) {
                    initializeAdsIfAllowed(consentInfo.canRequestAds())
                }
            },
            {
                initializeAdsIfAllowed(consentInfo.canRequestAds())
            }
        )
    }

    private fun initializeAdsIfAllowed(canRequestAds: Boolean) {
        if (!canRequestAds) {
            notifyState()
            return
        }
        MobileAds.initialize(activity) {
            activity.runOnUiThread {
                if (!adsRemoved) {
                    preloadInterstitial()
                }
                preloadRewarded()
                notifyState()
            }
        }
    }

    fun setAdsRemoved(removed: Boolean) {
        adsRemoved = removed
        if (removed) {
            interstitialAd = null
        } else if (started) {
            preloadInterstitial()
        }
        notifyState()
    }

    fun showInterstitial(onClosed: () -> Unit) {
        val ad = if (!adsRemoved) interstitialAd else null
        if (ad == null) {
            preloadInterstitial()
            onClosed()
            return
        }
        interstitialAd = null
        notifyState()
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                onClosed()
                preloadInterstitial()
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                onClosed()
                preloadInterstitial()
            }
        }
        ad.show(activity)
    }

    fun showRewarded(onResult: (Boolean) -> Unit) {
        val ad = rewardedAd
        if (ad == null) {
            preloadRewarded()
            onResult(false)
            return
        }
        rewardedAd = null
        notifyState()
        var earned = false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                onResult(earned)
                preloadRewarded()
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                onResult(false)
                preloadRewarded()
            }
        }
        ad.show(activity) {
            earned = true
        }
    }

    private fun preloadInterstitial() {
        if (adsRemoved || interstitialAd != null || loadingInterstitial) return
        loadingInterstitial = true
        InterstitialAd.load(
            activity,
            AdConfig.INTERSTITIAL_UNIT_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    loadingInterstitial = false
                    if (!adsRemoved) {
                        interstitialAd = ad
                    }
                    notifyState()
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    loadingInterstitial = false
                    notifyState()
                }
            }
        )
    }

    private fun preloadRewarded() {
        if (rewardedAd != null || loadingRewarded) return
        loadingRewarded = true
        RewardedAd.load(
            activity,
            AdConfig.REWARDED_UNIT_ID,
            AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    loadingRewarded = false
                    rewardedAd = ad
                    notifyState()
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    loadingRewarded = false
                    notifyState()
                }
            }
        )
    }

    private fun notifyState() {
        onStateChange(isInterstitialReady, isRewardedReady)
    }
}
