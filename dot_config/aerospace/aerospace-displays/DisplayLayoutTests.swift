import Foundation

@main
struct DisplayLayoutTests {
    static func main() throws {
        let home = [
            Monitor(id: 1, screen: 3, isMain: false),
            Monitor(id: 2, screen: 1, isMain: true),
            Monitor(id: 3, screen: 2, isMain: false),
        ]
        let work = [
            Monitor(id: 1, screen: 2, isMain: false),
            Monitor(id: 2, screen: 1, isMain: true),
            Monitor(id: 3, screen: 3, isMain: false),
        ]
        let main = Monitor(id: 1, screen: 1, isMain: true)
        let other = Monitor(id: 2, screen: 2, isMain: false)
        let cases: [([Monitor], [Bool], Assignment)] = [
            (home, [false, true, false], .external(1)),
            (work, [false, true, false], .external(3)),
            (work, [false, false, true], .external(1)),
            ([main, other], [false, false], .external(2)),
            ([main, other], [false, true], .main),
            ([main], [true], .main),
        ]
        for (monitors, builtIn, expected) in cases {
            let result = try Assignment.resolve(monitors: monitors, builtIn: builtIn)
            precondition(result == expected)
        }
        do {
            _ = try Assignment.resolve(monitors: home, builtIn: [false, true])
            preconditionFailure("Mismatched screen snapshots must be retried")
        } catch DisplayError.inconsistentScreens {}
        do {
            _ = try Assignment.resolve(monitors: work, builtIn: [true, false, false])
            preconditionFailure("Two eligible monitors are ambiguous")
        } catch DisplayError.ambiguousExternal {}

        let config = """
        [workspace-to-monitor-force-assignment]
        7 = 'main'
        8 = 'main'
        9 = 'main'
        10 = ['^Built-in Retina Display$', 'main']
        [gaps]
        outer.bottom =     [{ monitor.main = 55 }, 8]
        [mode.main.binding]
        alt-8 = 'workspace 8'

        """
        let updated = try Assignment.external(3).applying(to: config)
        precondition(updated.contains("\n8 = 3\n9 = 3\n"))
        let unchanged = try Assignment.external(3).applying(to: updated)
        precondition(unchanged == updated)
        let restored = try Assignment.main.applying(to: updated)
        precondition(restored == config)
        do {
            _ = try Assignment.main.applying(to: config.replacingOccurrences(of: "9 = 'main'", with: ""))
            preconditionFailure("Missing assignments must leave the file untouched")
        } catch DisplayError.unexpectedConfig {}
    }
}
