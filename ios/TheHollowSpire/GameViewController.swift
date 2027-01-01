import UIKit
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

@MainActor
final class GameViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private static let backdrop = UIColor(red: 16.0 / 255.0, green: 16.0 / 255.0, blue: 15.0 / 255.0, alpha: 1.0)
    private let haptics = HapticsEngine()
    private let adManager = AdManager()
    private let storeManager = StoreManager()
    private var webView: WKWebView!
    private var didStartServices = false
    private var webReady = false

    override var prefersStatusBarHidden: Bool { true }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.backdrop
        haptics.prepare()
        configureNativeServices()

        let controller = WKUserContentController()
        let proxy = WeakScriptMessageHandler(self)
        controller.add(proxy, name: "haptics")
        controller.add(proxy, name: "shareCard")
        controller.add(proxy, name: "ads")
        controller.add(proxy, name: "iap")

        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.setURLSchemeHandler(LocalAssetSchemeHandler(), forURLScheme: LocalAssetSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = Self.backdrop
        webView.scrollView.backgroundColor = Self.backdrop
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false

        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])

        webView.load(URLRequest(url: LocalAssetSchemeHandler.entryURL))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !didStartServices else { return }
        didStartServices = true
        adManager.start(from: self)
        Task { [weak self] in
            await self?.storeManager.refreshEntitlements()
        }
    }

    private func configureNativeServices() {
        adManager.onStateChange = { [weak self] interstitialReady, rewardedReady in
            self?.pushAdState(interstitialReady: interstitialReady, rewardedReady: rewardedReady)
        }
        storeManager.onAdsRemovedChanged = { [weak self] removed in
            guard let self else { return }
            self.adManager.setAdsRemoved(removed)
            self.pushAdsRemoved(removed)
        }
        storeManager.onError = { [weak self] message in
            self?.pushIapError(message)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "haptics":
            if let kind = message.body as? String {
                haptics.trigger(kind)
            }
        case "shareCard":
            guard let payload = message.body as? [String: Any],
                  let dataUrl = payload["dataUrl"] as? String else {
                return
            }
            presentScoreCardShare(dataUrl: dataUrl)
        case "ads":
            guard let action = message.body as? String else { return }
            handleAdAction(action)
        case "iap":
            guard let action = message.body as? String else { return }
            handleIapAction(action)
        default:
            break
        }
    }

    private func handleAdAction(_ action: String) {
        switch action {
        case "interstitial":
            adManager.showInterstitial(from: self) { [weak self] in
                self?.evalNative("onInterstitialClosed()")
            }
        case "rewarded":
            adManager.showRewarded(from: self) { [weak self] earned in
                self?.evalNative("onRewardedResult(\(earned ? "true" : "false"))")
            }
        default:
            break
        }
    }

    private func handleIapAction(_ action: String) {
        switch action {
        case "purchaseRemoveAds":
            Task { [weak self] in
                await self?.storeManager.purchaseRemoveAds()
            }
        case "restore":
            Task { [weak self] in
                await self?.storeManager.restorePurchases()
            }
        default:
            break
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webReady = true
        pushAdsRemoved(storeManager.isAdsRemoved)
        pushAdState(
            interstitialReady: adManager.isInterstitialReady,
            rewardedReady: adManager.isRewardedReady
        )
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url, url.scheme == LocalAssetSchemeHandler.scheme {
            decisionHandler(.allow)
            return
        }
        if let url = navigationAction.request.url, url.scheme == "https" || url.scheme == "http" {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    private func pushAdState(interstitialReady: Bool, rewardedReady: Bool) {
        evalNative("onAdState({interstitial:\(interstitialReady ? "true" : "false"),rewarded:\(rewardedReady ? "true" : "false")})")
    }

    private func pushAdsRemoved(_ removed: Bool) {
        evalNative("onAdsRemoved(\(removed ? "true" : "false"))")
    }

    private func pushIapError(_ message: String) {
        let encoded = jsStringLiteral(message)
        evalNative("onIapError(\(encoded))")
    }

    private func evalNative(_ call: String) {
        guard webReady, webView != nil else { return }
        webView.evaluateJavaScript("window.__hollowNative && window.__hollowNative.\(call);")
    }

    private func jsStringLiteral(_ value: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [value]),
              let json = String(data: data, encoding: .utf8),
              json.count >= 2 else {
            return "\"\""
        }
        return String(json.dropFirst().dropLast())
    }

    private func presentScoreCardShare(dataUrl: String) {
        let prefix = "data:image/png;base64,"
        guard dataUrl.hasPrefix(prefix),
              let data = Data(base64Encoded: String(dataUrl.dropFirst(prefix.count))),
              let image = UIImage(data: data) else {
            return
        }
        let sheet = UIActivityViewController(activityItems: [image], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1)
        }
        present(sheet, animated: true)
    }
}
