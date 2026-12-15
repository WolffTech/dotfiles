import AppKit

@main
@MainActor
final class DisplayAgent: NSObject {
    private let home = FileManager.default.homeDirectoryForCurrentUser
    private var pending: DispatchWorkItem?
    private var needsReload = false

    static func main() throws {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let agent = DisplayAgent()
        if CommandLine.arguments.contains("--dry-run") {
            print(try agent.assignment())
            return
        }
        NotificationCenter.default.addObserver(agent, selector: #selector(scheduleUpdate),
            name: NSApplication.didChangeScreenParametersNotification, object: nil)
        let workspace = NSWorkspace.shared.notificationCenter
        workspace.addObserver(agent, selector: #selector(scheduleUpdate),
            name: NSWorkspace.didWakeNotification, object: nil)
        workspace.addObserver(agent, selector: #selector(applicationLaunched),
            name: NSWorkspace.didLaunchApplicationNotification, object: nil)
        agent.schedule()
        withExtendedLifetime(agent) { app.run() }
    }

    @objc private func applicationLaunched(_ notification: Notification) {
        let app = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
        if app?.bundleIdentifier == "bobko.aerospace" { schedule() }
    }

    @objc private func scheduleUpdate(_ notification: Notification) {
        schedule()
    }

    private func schedule(retries: Int = 5) {
        pending?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            do {
                try update()
            } catch {
                if retries > 0 {
                    schedule(retries: retries - 1)
                } else {
                    NSLog("AeroSpace display update failed: %@", String(describing: error))
                }
            }
        }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 1, execute: work)
    }

    private func aerospace(_ arguments: String...) throws -> Data {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        process.arguments = ["aerospace"] + arguments
        let output = Pipe()
        process.standardOutput = output
        try process.run()
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw DisplayError.commandFailed }
        return data
    }

    private func assignment() throws -> Assignment {
        let data = try aerospace("list-monitors", "--json", "--format",
            "%{monitor-id} %{monitor-is-main} %{monitor-appkit-nsscreen-screens-id}")
        let monitors = try JSONDecoder().decode([Monitor].self, from: data)
        let builtIn = try NSScreen.screens.map { screen in
            guard let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
            else { throw DisplayError.inconsistentScreens }
            return CGDisplayIsBuiltin(id) != 0
        }
        return try Assignment.resolve(monitors: monitors, builtIn: builtIn)
    }

    private func update() throws {
        let target = try assignment()
        let config = home.appendingPathComponent(".aerospace.toml")
        let lock = open(home.appendingPathComponent(".config/aerospace/config.lock").path, O_CREAT | O_RDWR, 0o600)
        guard lock >= 0 else { throw DisplayError.lockFailed }
        defer { close(lock) }
        guard flock(lock, LOCK_EX) == 0 else { throw DisplayError.lockFailed }
        let current = try String(contentsOf: config, encoding: .utf8)
        let updated = try target.applying(to: current)
        if updated != current {
            try updated.write(to: config, atomically: true, encoding: .utf8)
            needsReload = true
        }
        if needsReload {
            _ = try aerospace("reload-config", "--no-gui")
            needsReload = false
        }
    }
}
