import Foundation
import OSLog
import UIKit

/// WHY DID THE GAME CLOSE? (R-MOBILE-CRASH-NOTES-01). When iOS ends the game's page it gives no reason, and the page
/// itself cannot see how much memory it holds. The app around it survives, so the app keeps these notes and the next
/// page sends them with its crash report (packages/ui/src/crashReport.ts).
///
///  - Every 5 s in the foreground: how much of the PHONE's memory is free, in use and compressed, and how hot it is.
///    iOS will not tell an app the size of another process, and the page is one. But when the page dies, what it held
///    comes back, so the jump in free memory right after a crash is roughly its size.
///  - Events: launch, low-memory warnings, going to the background and back, heat changes. A warning is evidence of
///    memory trouble; NO warning is not evidence against it, since iOS warns the process that is over its own limit.
///
///  - The reason, in WebKit's own words (`why`). WebKit runs partly inside this app, and when it loses the page or its
///    graphics process it writes the reason to the app's log ("reason=Crash", "reason=ExceededMemoryLimit"). The page's
///    death comes just before the next page asks for these notes, so they are read then, and only then.
///
/// The notes are on disk, so when the whole app was closed the next launch still has them (`previous`). Nothing here
/// names the player or any other app.
final class CrashNotes {
    static let shared = CrashNotes()

    struct Event: Codable {
        /// ms since 1970
        let t: Double
        let k: String
    }

    struct Notes: Codable {
        /// ms since 1970: a crashed page that started AFTER this lived in this same run of the app
        var launchedAt: Double
        var events: [Event] = []
        /// [seconds since launch, free MB, in use MB, compressed MB, heat 0-3, what the compressed part holds unpacked MB]:
        /// the last three minutes, every 5 s. iOS counts a process at its UNPACKED size, so that is the last number to read
        var recent: [[Int]] = []
        /// the same, one a minute, for the last hour
        var minutes: [[Int]] = []
    }

    private struct Answer: Codable {
        let current: Notes
        let previous: Notes?
        /// WebKit's log lines about lost processes, oldest first: [seconds ago, line]
        let why: [Line]
    }

    private struct Line: Codable {
        let ago: Int
        let text: String
    }

    private static let every = 5
    private static let keepRecent = 36
    private static let keepMinutes = 60
    private static let keepEvents = 40
    private static let keepLines = 30
    private static let logSeconds: TimeInterval = 180
    /// Seconds. Shorter than the page's own wait (readShellCrashNotes), so a slow log never costs the other notes
    private static let logWait: TimeInterval = 20

    private let queue = DispatchQueue(label: "com.kcodea.ascent.crash-notes", qos: .utility)
    private let logQueue = DispatchQueue(label: "com.kcodea.ascent.crash-log", qos: .utility)
    private let host = mach_host_self()
    private var notes = Notes(launchedAt: Date().timeIntervalSince1970 * 1000)
    private var previous: Notes?
    private var timer: DispatchSourceTimer?
    private var observers: [NSObjectProtocol] = []

    private let file: URL? = FileManager.default
        .urls(for: .cachesDirectory, in: .userDomainMask).first?
        .appendingPathComponent("crash-notes.json")

    /// Once, on the main thread, as the app opens.
    func start() {
        guard observers.isEmpty else { return }
        queue.async {
            if let file = self.file, let data = try? Data(contentsOf: file) {
                self.previous = try? JSONDecoder().decode(Notes.self, from: data)
            }
            self.add("launch")
        }
        let center = NotificationCenter.default
        let watch: [(Notification.Name, String)] = [
            (UIApplication.didReceiveMemoryWarningNotification, "memory warning"),
            (UIApplication.willTerminateNotification, "closing"),
            (ProcessInfo.thermalStateDidChangeNotification, "heat")
        ]
        observers = watch.map { name, label in
            center.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in
                self?.queue.async { self?.add(label) }
            }
        }
        observers.append(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil) { [weak self] _ in
            self?.queue.async { self?.add("background"); self?.stopSampling() }
        })
        observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: nil) { [weak self] _ in
            self?.queue.async { self?.add("active"); self?.startSampling() }
        })
    }

    /// The notes as JSON, for the page.
    func read(_ done: @escaping (String?) -> Void) {
        // The log takes seconds to read, so it has its own queue, and the notes never wait for it longer than `logWait`.
        var answered = false
        let answer = { (why: [Line]) in
            self.queue.async {
                guard !answered else { return }
                answered = true
                let data = try? JSONEncoder().encode(Answer(current: self.notes, previous: self.previous, why: why))
                done(data.flatMap { String(data: $0, encoding: .utf8) })
            }
        }
        logQueue.async { answer(self.webKitReasons()) }
        queue.asyncAfter(deadline: .now() + Self.logWait) { answer([Line(ago: 0, text: "log not read in time")]) }
    }

    // MARK: - On `logQueue` only

    /// What WebKit logged about lost processes in the last three minutes. This app's own log only: iOS gives no other.
    private func webKitReasons() -> [Line] {
        let now = Date()
        let oldest = now.addingTimeInterval(-Self.logSeconds)
        var lines: [Line] = []
        do {
            let store = try OSLogStore(scope: .currentProcessIdentifier)
            let telling = NSCompoundPredicate(orPredicateWithSubpredicates: Self.telling.map { NSPredicate(format: "composedMessage CONTAINS %@", $0) })
            let webKit = NSCompoundPredicate(andPredicateWithSubpredicates: [NSPredicate(format: "subsystem == %@", "com.apple.WebKit"), telling])
            // The store ignores the start position and hands back the whole session, so the dates are checked here as well
            for entry in try store.getEntries(at: store.position(date: oldest), matching: webKit) where entry.date >= oldest {
                lines.append(Line(ago: Int(now.timeIntervalSince(entry.date)), text: String(entry.composedMessage.prefix(220))))
            }
        } catch {
            return [Line(ago: 0, text: "log unreadable")]
        }
        return Array(lines.suffix(Self.keepLines))
    }

    /// The only lines kept: a process that ended or stopped answering. None of them carries an address or a name.
    /// Not "reason=": WebKit writes that for ordinary drawing too, dozens of times a session.
    private static let telling = ["processDidTerminate", "didClose:", "gpuProcessExited", "didBecomeUnresponsive", "ExceededMemoryLimit"]

    // MARK: - On `queue` only

    private func startSampling() {
        guard timer == nil else { return }
        let source = DispatchSource.makeTimerSource(queue: queue)
        source.schedule(deadline: .now(), repeating: .seconds(Self.every), leeway: .seconds(1))
        source.setEventHandler { [weak self] in self?.sample(); self?.save() }
        timer = source
        source.resume()
    }

    private func stopSampling() {
        timer?.cancel()
        timer = nil
    }

    private func add(_ kind: String) {
        notes.events.append(Event(t: Date().timeIntervalSince1970 * 1000, k: kind))
        if notes.events.count > Self.keepEvents { notes.events.removeFirst(notes.events.count - Self.keepEvents) }
        sample()
        save()
    }

    private func sample() {
        guard let memory = phoneMemory() else { return }
        let second = Int(Date().timeIntervalSince1970 - notes.launchedAt / 1000)
        let row = [second, memory.free, memory.used, memory.compressed, ProcessInfo.processInfo.thermalState.rawValue, memory.unpacked]
        notes.recent.append(row)
        if notes.recent.count > Self.keepRecent { notes.recent.removeFirst(notes.recent.count - Self.keepRecent) }
        if second - (notes.minutes.last?.first ?? -60) >= 60 {
            notes.minutes.append(row)
            if notes.minutes.count > Self.keepMinutes { notes.minutes.removeFirst(notes.minutes.count - Self.keepMinutes) }
        }
    }

    private func save() {
        guard let file = file, let data = try? JSONEncoder().encode(notes) else { return }
        try? data.write(to: file, options: .atomic)
    }

    /// The whole phone's memory, in MB. Free counts what iOS can hand out at once: empty and inactive pages.
    private func phoneMemory() -> (free: Int, used: Int, compressed: Int, unpacked: Int)? {
        var pageSize: vm_size_t = 0
        guard host_page_size(host, &pageSize) == KERN_SUCCESS else { return nil }
        var stats = vm_statistics64_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &stats) { pointer in
            pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
                host_statistics64(host, HOST_VM_INFO64, $0, &count)
            }
        }
        guard result == KERN_SUCCESS else { return nil }
        let mb = { (pages: UInt64) -> Int in Int(pages * UInt64(pageSize) / 1_048_576) }
        return (
            free: mb(UInt64(stats.free_count) + UInt64(stats.inactive_count)),
            used: mb(UInt64(stats.active_count) + UInt64(stats.wire_count)),
            compressed: mb(UInt64(stats.compressor_page_count)),
            unpacked: mb(UInt64(stats.total_uncompressed_pages_in_compressor))
        )
    }
}
