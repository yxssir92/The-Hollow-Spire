import UIKit

@MainActor
final class HapticsEngine {
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private let selection = UISelectionFeedbackGenerator()
    private let notification = UINotificationFeedbackGenerator()

    func prepare() {
        light.prepare()
        medium.prepare()
    }

    func trigger(_ kind: String) {
        switch kind {
        case "light":
            light.impactOccurred(intensity: 0.45)
            light.prepare()
        case "medium":
            medium.impactOccurred(intensity: 0.75)
            medium.prepare()
        case "heavy":
            heavy.impactOccurred(intensity: 0.95)
            heavy.prepare()
        case "selection":
            selection.selectionChanged()
            selection.prepare()
        case "success":
            notification.notificationOccurred(.success)
            notification.prepare()
        case "warning":
            notification.notificationOccurred(.warning)
            notification.prepare()
        case "error":
            notification.notificationOccurred(.error)
            notification.prepare()
        default:
            break
        }
    }
}
