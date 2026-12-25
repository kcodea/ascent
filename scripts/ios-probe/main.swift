import OSLog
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
        Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { _ in self.count(web) }
    }
    // The page's screen layers live here, in the app: every one that holds pixels, with its size in real pixels.
    func count(_ web: WKWebView) {
        var rows: [(Double, String)] = [], total = 0.0
        func walk(_ l: CALayer, _ hidden: Bool) {
            let h = hidden || l.isHidden
            if l.contents != nil {
                let w = l.bounds.width * l.contentsScale, t = l.bounds.height * l.contentsScale, mb = Double(w * t) * 4 / 1048576
                total += mb
                let r = l.convert(l.bounds, to: web.layer)
                rows.append((mb, "\(Int(w))x\(Int(t)) at \(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height)) o\(l.opacity) \(h ? "hidden " : "")\(l.name ?? "") \(l.contentsFormat.rawValue)"))
            }
            for c in l.sublayers ?? [] { walk(c, h) }
        }
        walk(web.layer, false)
        rows.sort { $0.0 > $1.0 }
        let body: [String: Any] = ["mb": total, "n": rows.count, "top": rows.prefix(40).map { String(format: "%.1f ", $0.0) + $0.1 }]
        var q = URLRequest(url: URL(string: "http://127.0.0.1:5199/__layers")!); q.httpMethod = "POST"; q.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: q).resume()
    }
    func go(_ web: WKWebView) { web.load(URLRequest(url: URL(string: "http://127.0.0.1:5199/")!)) }
    func webView(_ web: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        NSLog("probe load failed: \(e)")
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.go(web) }
    }
    // The recorder's own reading (apps/mobile CrashNotes.swift webKitReasons), tried here on a real page death.
    static let telling = ["reason=", "didBecomeUnresponsive", "has crashed", "process crash", "ExceededMemoryLimit", "process exited"]
    func why() {
        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 2) {
            let t0 = Date(); var out: [String] = []
            do {
                let store = try OSLogStore(scope: .currentProcessIdentifier)
                let start = store.position(date: t0.addingTimeInterval(-180))
                for e in try store.getEntries(at: start, matching: NSPredicate(format: "subsystem == %@", "com.apple.WebKit")) {
                    let s = e.composedMessage
                    if Self.telling.contains(where: { s.contains($0) }) { out.append("\(Int(t0.timeIntervalSince(e.date)))s ago: " + String(s.prefix(220))) }
                }
            } catch { out.append("FAILED \(error)") }
            out.append("read took \(Date().timeIntervalSince(t0)) s")
            var q = URLRequest(url: URL(string: "http://127.0.0.1:5199/__why")!); q.httpMethod = "POST"; q.httpBody = out.joined(separator: "\n").data(using: .utf8)
            URLSession.shared.dataTask(with: q).resume()
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        why()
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
