import Foundation

/// Pourquoi une adresse est refusée, ou pourquoi Marge ne s'ouvre pas.
enum Souci: Error, Equatable {
    case vide, format, https, pasMarge, injoignable, panne

    var texte: String {
        switch self {
        case .vide: "Écris ton adresse Marge."
        case .format: "Cette adresse n’est pas complète. Exemple : mon-adresse.netlify.app"
        case .https: "Cette adresse n’est pas protégée. Elle doit commencer par https://"
        case .pasMarge: "Un site répond à cette adresse, mais ce n’est pas Marge. Vérifie chaque lettre."
        case .injoignable: "Aucune réponse. Vérifie ta connexion à Internet, puis l’adresse."
        case .panne: "Le site répond, mais il est en panne. Réessaie dans quelques minutes."
        }
    }
}

/// L'adresse du site de la personne : la comprendre, vérifier que Marge y répond, la retenir.
/// Mêmes règles que l'app Windows (bureau/src/adresse.rs), sauf le HTTP simple, toujours refusé ici.
enum Adresse {
    private static let cle = "adresse"
    private static let tailleMax = 64 * 1024

    /// Ce que la personne a tapé ou collé devient une origine : `mon-adresse.netlify.app/#/budget`
    /// donne `https://mon-adresse.netlify.app/`.
    static func lire(_ texte: String) throws -> URL {
        let t = texte.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { throw Souci.vide }
        guard !t.contains(where: \.isWhitespace) else { throw Souci.format }
        guard let lue = URLComponents(string: t.contains("://") ? t : "https://\(t)"),
              let hote = lue.host?.lowercased(),
              hote == "localhost" || hote.split(separator: ".", omittingEmptySubsequences: false).allSatisfy({ !$0.isEmpty }),
              hote == "localhost" || hote.contains(".")
        else { throw Souci.format }
        switch lue.scheme?.lowercased() {
        case "https": break
        case "http": throw Souci.https
        default: throw Souci.format
        }
        var origine = URLComponents()
        origine.scheme = "https"
        origine.host = hote
        origine.port = lue.port == 443 ? nil : lue.port
        origine.path = "/"
        guard let url = origine.url else { throw Souci.format }
        return url
    }

    static func memeSite(_ a: URL?, _ b: URL?) -> Bool {
        guard let a, let b else { return false }
        return a.scheme?.lowercased() == b.scheme?.lowercased()
            && a.host()?.lowercased() == b.host()?.lowercased()
            && (a.port ?? 443) == (b.port ?? 443)
    }

    /// `https://mon-adresse.netlify.app/` se lit `mon-adresse.netlify.app`.
    static func lisible(_ url: URL) -> String {
        (url.host() ?? "") + (url.port.map { ":\($0)" } ?? "")
    }

    /// Demande au site sa fiche d'application. Rend l'adresse finale, car un site peut renvoyer vers une autre.
    static func verifier(_ url: URL) async throws -> URL {
        let reglages = URLSessionConfiguration.ephemeral
        reglages.timeoutIntervalForRequest = 12
        reglages.timeoutIntervalForResource = 12
        let session = URLSession(configuration: reglages)
        defer { session.finishTasksAndInvalidate() }
        let donnees: Data
        let reponse: URLResponse
        do {
            (donnees, reponse) = try await session.data(from: url.appending(path: "manifest.webmanifest"))
        } catch {
            throw Souci.injoignable
        }
        guard let http = reponse as? HTTPURLResponse, let finale = http.url else { throw Souci.injoignable }
        if http.statusCode >= 500 { throw Souci.panne }
        guard http.statusCode < 400, estMarge(donnees) else { throw Souci.pasMarge }
        return try lire(finale.absoluteString)
    }

    static func estMarge(_ fiche: Data) -> Bool {
        guard fiche.count <= tailleMax,
              let v = try? JSONSerialization.jsonObject(with: fiche) as? [String: Any],
              let nom = v["name"] as? String
        else { return false }
        // Palier : le premier nom de l'app, encore porté par les sites qui n'ont pas été mis à jour.
        return nom.hasPrefix("Marge") || nom.hasPrefix("Palier")
    }

    static var retenue: URL? {
        UserDefaults.standard.string(forKey: cle).flatMap { try? lire($0) }
    }

    static func retenir(_ url: URL) {
        UserDefaults.standard.set(url.absoluteString, forKey: cle)
    }
}
