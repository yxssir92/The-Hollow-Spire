package com.hollowspire.app

import android.app.Activity
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams

class BillingManager(
    private val activity: Activity,
    private val onAdsRemovedChanged: (Boolean) -> Unit,
    private val onError: (String) -> Unit
) : PurchasesUpdatedListener {

    companion object {
        const val REMOVE_ADS_PRODUCT_ID = "com.hollowspire.removeads"
    }

    var isAdsRemoved: Boolean = false
        private set

    private val billingClient: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
        )
        .build()

    fun start() {
        if (billingClient.isReady) {
            queryOwnedPurchases(reportMissing = false)
            return
        }
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    queryOwnedPurchases(reportMissing = false)
                }
            }

            override fun onBillingServiceDisconnected() {
                // Will reconnect automatically on next user action.
            }
        })
    }

    fun destroy() {
        if (billingClient.isReady) {
            billingClient.endConnection()
        }
    }

    fun purchaseRemoveAds() {
        ensureReady {
            val productList = listOf(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(REMOVE_ADS_PRODUCT_ID)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build()
            )
            val params = QueryProductDetailsParams.newBuilder()
                .setProductList(productList)
                .build()

            billingClient.queryProductDetailsAsync(params) { result, detailsList ->
                val productDetails = detailsList.firstOrNull()
                if (result.responseCode != BillingClient.BillingResponseCode.OK || productDetails == null) {
                    activity.runOnUiThread { onError("Store product unavailable") }
                    return@queryProductDetailsAsync
                }

                val flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(
                        listOf(
                            BillingFlowParams.ProductDetailsParams.newBuilder()
                                .setProductDetails(productDetails)
                                .build()
                        )
                    )
                    .build()

                activity.runOnUiThread {
                    val launchResult = billingClient.launchBillingFlow(activity, flowParams)
                    if (launchResult.responseCode != BillingClient.BillingResponseCode.OK) {
                        onError("Could not start purchase")
                    }
                }
            }
        }
    }

    fun restorePurchases() {
        ensureReady {
            queryOwnedPurchases(reportMissing = true)
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                purchases?.forEach { handlePurchase(it) }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> {
                activity.runOnUiThread { onError("Purchase cancelled") }
            }
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> {
                queryOwnedPurchases(reportMissing = false)
            }
            else -> {
                activity.runOnUiThread { onError("Purchase failed") }
            }
        }
    }

    private fun queryOwnedPurchases(reportMissing: Boolean) {
        val params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build()
        billingClient.queryPurchasesAsync(params) { result, purchases ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                if (reportMissing) {
                    activity.runOnUiThread { onError("Restore failed") }
                }
                return@queryPurchasesAsync
            }

            var owned = false
            for (purchase in purchases) {
                if (purchase.products.contains(REMOVE_ADS_PRODUCT_ID) &&
                    purchase.purchaseState == Purchase.PurchaseState.PURCHASED
                ) {
                    owned = true
                    acknowledgeIfNeeded(purchase)
                }
            }
            updateOwnership(owned)
            if (reportMissing && !owned) {
                activity.runOnUiThread { onError("No previous purchase found") }
            }
        }
    }

    private fun handlePurchase(purchase: Purchase) {
        if (!purchase.products.contains(REMOVE_ADS_PRODUCT_ID)) return
        when (purchase.purchaseState) {
            Purchase.PurchaseState.PURCHASED -> {
                acknowledgeIfNeeded(purchase)
                updateOwnership(true)
            }
            Purchase.PurchaseState.PENDING -> {
                activity.runOnUiThread { onError("Purchase pending approval") }
            }
            else -> Unit
        }
    }

    private fun acknowledgeIfNeeded(purchase: Purchase) {
        if (purchase.isAcknowledged) return
        val params = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.purchaseToken)
            .build()
        billingClient.acknowledgePurchase(params) { }
    }

    private fun updateOwnership(owned: Boolean) {
        isAdsRemoved = owned
        activity.runOnUiThread {
            onAdsRemovedChanged(owned)
        }
    }

    private fun ensureReady(onReady: () -> Unit) {
        if (billingClient.isReady) {
            onReady()
            return
        }
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    onReady()
                } else {
                    activity.runOnUiThread { onError("Play Store unavailable") }
                }
            }

            override fun onBillingServiceDisconnected() {
                activity.runOnUiThread { onError("Play Store disconnected") }
            }
        })
    }
}
