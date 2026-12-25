import UIKit
import WebKit

// A bare WKWebView around the bench build, for the memory probe (run.mjs). Not shipped.
final class Page: UIViewController, WKNavigationDelegate {
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isInspectable = true
        web.navigationDelegate = self
        view.addSubview(web)
        go(web)
    }
    func go(_ web: WKWebView) { web.load(URLRequest(url: URL(string: "http://127.0.0.1:5199/")!)) }
    func webView(_ web: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        NSLog("probe load failed: \(e)")
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.go(web) }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        URLSession.shared.dataTask(with: URL(string: "http://127.0.0.1:5199/__died")!).resume()
    }
}

@main
final class App: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = Page()
        window?.makeKeyAndVisible()
        return true
    }
}
