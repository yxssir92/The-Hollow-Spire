import Foundation
import StoreKit

@MainActor
final class StoreManager {
    static let removeAdsProductID = "com.hollowspire.removeads"

    var onAdsRemovedChanged: ((Bool) -> Void)?
    var onError: ((String) -> Void)?

    private(set) var isAdsRemoved = false
    private var updatesTask: Task<Void, Never>?

    init() {
        updatesTask = Task { [weak self] in
            for await verification in Transaction.updates {
                guard let self else { return }
                await self.handle(verification: verification)
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    func refreshEntitlements() async {
        var owned = false
        for await verification in Transaction.currentEntitlements {
            if case .verified(let transaction) = verification,
               transaction.productID == Self.removeAdsProductID,
               transaction.revocationDate == nil {
                owned = true
                break
            }
        }
        updateOwnership(owned)
    }

    func purchaseRemoveAds() async {
        do {
            let products = try await Product.products(for: [Self.removeAdsProductID])
            guard let product = products.first else {
                onError?("Store product unavailable")
                return
            }

            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                await handle(verification: verification)
            case .userCancelled:
                onError?("Purchase cancelled")
            case .pending:
                onError?("Purchase pending approval")
            @unknown default:
                onError?("Purchase could not complete")
            }
        } catch {
            onError?("Purchase failed")
        }
    }

    func restorePurchases() async {
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            if !isAdsRemoved {
                onError?("No previous purchase found")
            }
        } catch {
            onError?("Restore failed")
        }
    }

    private func handle(verification: VerificationResult<Transaction>) async {
        guard case .verified(let transaction) = verification else {
            onError?("Could not verify purchase")
            return
        }
        if transaction.productID == Self.removeAdsProductID {
            updateOwnership(transaction.revocationDate == nil)
        }
        await transaction.finish()
    }

    private func updateOwnership(_ owned: Bool) {
        isAdsRemoved = owned
        onAdsRemovedChanged?(owned)
    }
}
