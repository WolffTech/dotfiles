import Foundation

struct Monitor: Decodable {
    let id: Int
    let screen: Int
    let isMain: Bool

    enum CodingKeys: String, CodingKey {
        case id = "monitor-id"
        case screen = "monitor-appkit-nsscreen-screens-id"
        case isMain = "monitor-is-main"
    }
}

enum DisplayError: Error {
    case inconsistentScreens, ambiguousExternal, unexpectedConfig, commandFailed, lockFailed
}

enum Assignment: Equatable {
    case main
    case external(Int)

    static func resolve(monitors: [Monitor], builtIn: [Bool]) throws -> Assignment {
        guard !monitors.isEmpty,
              monitors.count == builtIn.count,
              Set(monitors.map(\.screen)) == Set(1...builtIn.count),
              monitors.filter(\.isMain).map(\.screen) == [1] else {
            throw DisplayError.inconsistentScreens
        }
        let candidates = monitors.filter { !$0.isMain && !builtIn[$0.screen - 1] }
        guard candidates.count <= 1 else { throw DisplayError.ambiguousExternal }
        guard let secondary = candidates.first else { return .main }
        return .external(secondary.id)
    }

    func applying(to config: String) throws -> String {
        let target: String
        switch self {
        case .main: target = "'main'"
        case .external(let id): target = String(id)
        }

        var lines = config.components(separatedBy: "\n")
        guard let header = lines.firstIndex(of: "[workspace-to-monitor-force-assignment]") else {
            throw DisplayError.unexpectedConfig
        }
        let section = lines.indices.dropFirst(header + 1).prefix { !lines[$0].hasPrefix("[") }
        for workspace in [8, 9] {
            let key = "\(workspace) = "
            let matches = section.filter { lines[$0].hasPrefix(key) }
            guard matches.count == 1, let index = matches.first else { throw DisplayError.unexpectedConfig }
            lines[index] = key + target
        }
        return lines.joined(separator: "\n")
    }
}
