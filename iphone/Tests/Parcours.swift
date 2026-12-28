import XCTest

/// L'app dans un simulateur, du premier lancement à la panne du site. Le site est tenu par tests/iphone.mjs.
final class Parcours: XCTestCase {
    private let site = "localhost:8443"
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"]
    }

    override func tearDown() {
        vue("fin")
        app.terminate()
    }

    // MARK: Règles d'adresse

    func test1Adresses() throws {
        func ok(_ t: String) throws -> String { try Adresse.lire(t).absoluteString }
        XCTAssertEqual(try ok("mon-adresse.netlify.app"), "https://mon-adresse.netlify.app/")
        XCTAssertEqual(try ok("  https://Mon-Adresse.netlify.app/#/budget "), "https://mon-adresse.netlify.app/")
        XCTAssertEqual(try ok("https://quelquun:secret@exemple.fr:443/a?b"), "https://exemple.fr/")
        XCTAssertEqual(try ok("exemple.fr:8443"), "https://exemple.fr:8443/")
        let refus: [(String, Souci)] = [
            ("", .vide), ("mon adresse", .format), ("marge", .format), ("marge.", .format), ("http://exemple.fr", .https),
            ("file:///etc", .format), ("javascript://exemple.fr/%0aalert(1)", .format),
        ]
        for (t, s) in refus {
            XCTAssertThrowsError(try Adresse.lire(t), t) { XCTAssertEqual($0 as? Souci, s, t) }
        }
        XCTAssertTrue(Adresse.estMarge(Data(#"{"name":"Marge"}"#.utf8)))
        XCTAssertTrue(Adresse.estMarge(Data(#"{"name":"Palier"}"#.utf8)))
        XCTAssertFalse(Adresse.estMarge(Data(#"{"name":"Autre app"}"#.utf8)))
        XCTAssertFalse(Adresse.estMarge(Data("<!doctype html>".utf8)))
        XCTAssertFalse(Adresse.memeSite(URL(string: "https://a.fr:1/"), URL(string: "https://a.fr/")))
    }

    // MARK: Le parcours

    func test2Parcours() {
        app.launchEnvironment["MARGE_SANS_VERROU"] = "1"
        app.launch()

        etape("premier lancement : l'app demande l'adresse")
        voir(app.staticTexts["Ton adresse Marge"])
        XCTAssertFalse(app.buttons["Annuler"].exists)
        vue("1-adresse")

        etape("une mauvaise adresse est refusée avec une explication")
        essayer("http://exemple.fr")
        voir(texte("Cette adresse n’est pas protégée"))
        essayer("localhost:8444")
        voir(texte("ce n’est pas Marge"))
        vue("2-refus")

        etape("la bonne adresse ouvre le site")
        essayer("\(site)/#/budget")
        let mdp = app.webViews.secureTextFields.firstMatch
        voir(mdp)
        XCTAssertFalse(app.webViews.buttons["Face ID ou Windows Hello"].exists)
        mdp.tap()
        mdp.typeText(ProcessInfo.processInfo.environment["MDP"] ?? "")
        vue("3-connexion")
        app.webViews.buttons["Entrer"].tap()
        voir(app.webViews.staticTexts["Bienvenue"])
        refuserMotDePasse()
        vue("4-accueil")

        etape("au lancement suivant, le site s'ouvre seul et la session tient")
        relancer("#/reglages/iphone")
        voir(app.webViews.staticTexts["Adresse ouverte"])
        voir(app.webViews.staticTexts[site])
        vue("5-reglages")

        etape("on peut changer d'adresse, puis renoncer")
        app.webViews.links["Changer d’adresse"].tap()
        voir(app.staticTexts["Ton adresse Marge"])
        XCTAssertEqual(app.textFields["Adresse"].value as? String, site)
        app.buttons["Annuler"].tap()
        voir(app.webViews.staticTexts["Bienvenue"])

        etape("la sauvegarde passe par la feuille de partage")
        relancer("#/reglages/donnees")
        let sauver = app.webViews.buttons["Télécharger une sauvegarde"]
        voir(sauver)
        sauver.tap()
        voir(app.otherElements["ActivityListView"])
        vue("6-partage")

        etape("hors de Marge, un bandeau dit où on est et ramène")
        relancer("/essai/ailleurs")
        voir(app.webViews.staticTexts["Autre site"])
        voir(app.staticTexts["localhost:8444"])
        vue("7-ailleurs")
        app.buttons["Revenir à Marge"].tap()
        voir(app.webViews.staticTexts["Bienvenue"])
        XCTAssertFalse(app.buttons["Revenir à Marge"].exists)

        etape("en panne, l'app le dit et permet de réessayer")
        commander("panne")
        relancer("")
        voir(app.staticTexts["Marge ne répond pas"])
        vue("8-panne")
        commander("marche")
        app.buttons["Réessayer"].tap()
        voir(app.webViews.staticTexts["Bienvenue"])
    }

    // MARK: Le verrou

    func test3Verrou() {
        app.launchEnvironment["MARGE_ABSENCE"] = "0"
        app.launch()
        etape("à l'ouverture, seul le bon visage montre les comptes")
        autoriserFaceID()
        voir(app.staticTexts["Marge est verrouillée"])
        XCTAssertFalse(app.webViews.staticTexts["Bienvenue"].exists)
        vue("9-verrou")
        commander("visage")
        voir(app.webViews.staticTexts["Bienvenue"])

        etape("après une absence, le verrou revient")
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 10) || app.wait(for: .runningBackgroundSuspended, timeout: 10))
        app.activate()
        voir(app.staticTexts["Marge est verrouillée"])
        commander("inconnu")
        XCTAssertFalse(app.webViews.staticTexts["Bienvenue"].waitForExistence(timeout: 3))

        etape("annuler laisse verrouillé, et le bouton redemande")
        let systeme = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let annuler = systeme.buttons.matching(NSPredicate(format: "label IN {'Annuler', 'Cancel'}")).firstMatch
        if !annuler.waitForExistence(timeout: 5) { print(systeme.debugDescription) }
        annuler.tap()
        XCTAssertFalse(annuler.waitForExistence(timeout: 3), "Face ID se repropose tout seul")
        voir(app.staticTexts["Marge est verrouillée"])
        app.buttons["Déverrouiller"].tap()
        XCTAssertFalse(app.webViews.staticTexts["Bienvenue"].waitForExistence(timeout: 2))
        commander("visage")
        voir(app.webViews.staticTexts["Bienvenue"])
    }

    // MARK: Outils

    private func etape(_ t: String) { print("·", t) }

    private func texte(_ debut: String) -> XCUIElement {
        app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", debut)).firstMatch
    }

    private func voir(_ e: XCUIElement, ligne: UInt = #line) {
        if !e.waitForExistence(timeout: 30) {
            print(app.debugDescription)
            XCTFail("introuvable : \(e)", line: ligne)
        }
    }

    private func essayer(_ t: String) {
        let champ = app.textFields["Adresse"]
        champ.tap()
        if let v = champ.value as? String, !v.isEmpty {
            champ.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: v.count))
        }
        champ.typeText(t)
        app.buttons["Ouvrir Marge"].tap()
    }

    private func relancer(_ page: String) {
        app.terminate()
        app.launchEnvironment["MARGE_DEPART"] = page
        app.launch()
    }

    /// iOS propose d'enregistrer le mot de passe : ce n'est pas l'app.
    private func refuserMotDePasse() {
        for nom in ["Plus tard", "Pas maintenant", "Not Now"] where app.buttons[nom].exists { app.buttons[nom].tap() }
    }

    private func autoriserFaceID() {
        let alerte = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
        if alerte.waitForExistence(timeout: 10) { alerte.buttons.element(boundBy: alerte.buttons.count - 1).tap() }
    }

    private func commander(_ c: String) {
        let fini = expectation(description: c)
        URLSession.shared.dataTask(with: URL(string: "https://\(site)/essai/\(c)")!) { _, r, _ in
            XCTAssertEqual((r as? HTTPURLResponse)?.statusCode, 204)
            fini.fulfill()
        }.resume()
        wait(for: [fini], timeout: 20)
    }

    private func vue(_ nom: String) {
        let v = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        v.name = nom
        v.lifetime = .keepAlways
        add(v)
    }
}
