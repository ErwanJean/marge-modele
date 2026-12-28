import LocalAuthentication

/// Face ID, Touch ID ou le code de l'iPhone, à l'ouverture et après une absence.
/// La session du site dure trente jours : sans ce verrou, un iPhone prêté déverrouillé montrerait les comptes.
@MainActor
final class Verrou: ObservableObject {
    @Published private(set) var ferme = false
    private var enCours = false
    /// Face ID ne se propose seul qu'une fois par ouverture. Sa fenêtre rend l'app inactive puis active : sans ce repère,
    /// l'annuler la rouvrirait aussitôt.
    private var aProposer = false
    private var sortie: ContinuousClock.Instant?

    #if DEBUG
        /// Pour les tests seulement : absents de l'app installée.
        private static let coupe = ProcessInfo.processInfo.environment["MARGE_SANS_VERROU"] != nil
        private static let absence = Duration.seconds(Int(ProcessInfo.processInfo.environment["MARGE_ABSENCE"] ?? "") ?? 60)
    #else
        private static let coupe = false
        private static let absence = Duration.seconds(60)
    #endif

    /// Faux si l'iPhone n'a pas de code : il n'y a alors rien à demander.
    private var possible: Bool {
        !Self.coupe && LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }

    func fermer() {
        guard possible else { return }
        ferme = true
        aProposer = true
    }

    func partir() {
        sortie = .now
    }

    func revenir() {
        guard let depuis = sortie else { return }
        sortie = nil
        if ferme || ContinuousClock.now - depuis >= Self.absence { fermer() }
    }

    func proposer() async {
        guard aProposer else { return }
        aProposer = false
        await ouvrir()
    }

    func ouvrir() async {
        guard ferme, !enCours else { return }
        guard possible else {
            ferme = false
            return
        }
        enCours = true
        defer { enCours = false }
        if (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Ouvrir Marge")) == true {
            ferme = false
        }
    }
}
