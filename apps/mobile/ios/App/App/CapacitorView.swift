import SwiftUI
import Capacitor

/// WHILE A GAME IS ON (R-MOBILE-PLAYING-01). The game says when a game is on screen (packages/ui/src/mobileShell.ts,
/// `setShellPlaying`). Until it ends, the first swipe up from the bottom edge goes to the cards and only a second one
/// leaves the app, and the screen does not dim or lock. Menus keep the normal single swipe.
///
/// Never hide the home indicator as well: iOS then takes the first swipe for itself and ignores the deferral.
final class GameScreen: ObservableObject {
    static let shared = GameScreen()
    @Published private(set) var playing = false

    /// Main thread only.
    func set(_ on: Bool) {
        UIApplication.shared.isIdleTimerDisabled = on
        if playing != on { playing = on }
    }
}

@objc(GameScreenPlugin)
class GameScreenPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GameScreenPlugin"
    let jsName = "GameScreen"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setPlaying", returnType: CAPPluginReturnPromise)
    ]

    @objc func setPlaying(_ call: CAPPluginCall) {
        let on = call.getBool("playing", false)
        DispatchQueue.main.async {
            GameScreen.shared.set(on)
            (self.bridge?.viewController as? GameViewController)?.setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
            call.resolve()
        }
    }
}

class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameScreenPlugin())
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
        GameScreen.shared.playing ? .bottom : []
    }
}

private struct GameViewHost: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameViewController {
        GameViewController()
    }

    func updateUIViewController(_ vc: GameViewController, context: Context) {}
}

/// SwiftUI owns the window, so iOS asks SwiftUI, not the game's own controller, which edges to hold back.
struct CapacitorView: View {
    @ObservedObject private var screen = GameScreen.shared

    var body: some View {
        GameViewHost()
            .ignoresSafeArea()
            .defersSystemGestures(on: screen.playing ? .bottom : [])
    }
}
