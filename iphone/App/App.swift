import UIKit
import WebKit

@main
final class App: UIResponder, UIApplicationDelegate {
    func application(_: UIApplication, didFinishLaunchingWithOptions _: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Un fichier partagé dont la feuille n'a pas été refermée ne survit pas au lancement suivant.
        let t = URL.temporaryDirectory
        for f in (try? FileManager.default.contentsOfDirectory(at: t, includingPropertiesForKeys: nil)) ?? [] {
            try? FileManager.default.removeItem(at: f)
        }
        return true
    }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let principal = Principal()

    func scene(_ scene: UIScene, willConnectTo _: UISceneSession, options _: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: scene)
        window?.rootViewController = principal
        window?.makeKeyAndVisible()
    }

    func sceneWillResignActive(_: UIScene) { principal.cacher() }
    func sceneDidEnterBackground(_: UIScene) { principal.partir() }
    func sceneDidBecomeActive(_: UIScene) { principal.montrer() }
}

/// Ce que les tests règlent au lancement. Rien de tout cela n'existe dans l'app installée.
enum Essai {
    #if DEBUG
        private static var depart = ProcessInfo.processInfo.environment["MARGE_DEPART"]

        /// La première page peut être une autre que l'accueil.
        static func premierePage(_ adresse: URL) -> URL {
            defer { depart = nil }
            return depart.flatMap { URL(string: $0, relativeTo: adresse)?.absoluteURL } ?? adresse
        }
    #else
        static func premierePage(_ adresse: URL) -> URL { adresse }
    #endif
}
