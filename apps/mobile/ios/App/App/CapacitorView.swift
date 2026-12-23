import SwiftUI
import Capacitor

/// TWO SWIPES TO LEAVE (R-MOBILE-PLAYING-01). Everywhere in the app, the first swipe up from the bottom edge goes to
/// the game and only a second one leaves.
///
/// Never hide the home indicator as well: iOS then takes the first swipe for itself and ignores the deferral.
class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameScreenPlugin())
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .bottom }
}

/// THE SCREEN STAYS ON WHILE A GAME IS ON (same rule). The game says when one is on screen
/// (packages/ui/src/mobileShell.ts, `setShellPlaying`); in the menus the phone dims and locks as usual.
@objc(GameScreenPlugin)
class GameScreenPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GameScreenPlugin"
    let jsName = "GameScreen"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setPlaying", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "crashNotes", returnType: CAPPluginReturnPromise)
    ]

    @objc func setPlaying(_ call: CAPPluginCall) {
        let on = call.getBool("playing", false)
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }

    /// What the app noted about the phone, for the page's crash report (CrashNotes.swift, R-MOBILE-CRASH-NOTES-01).
    @objc func crashNotes(_ call: CAPPluginCall) {
        CrashNotes.shared.read { notes in
            call.resolve(notes.map { ["notes": $0] } ?? [:])
        }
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
    var body: some View {
        GameViewHost()
            .ignoresSafeArea()
            .defersSystemGestures(on: .bottom)
    }
}
