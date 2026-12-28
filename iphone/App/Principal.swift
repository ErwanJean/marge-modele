import Combine
import SwiftUI
import WebKit

/// L'écran de l'app : le site de la personne, avec devant lui les écrans d'Ecrans.swift quand il le faut.
/// Aucune donnée ni calcul ici : tout vient du site.
final class Principal: UIViewController {
    /// Le site ouvre cette adresse, qui n'existe pas ailleurs, pour demander à en changer.
    private static let changer = "changer.palier.invalid"

    private let etat = Etat()
    private let verrou = Verrou()
    private let web: WKWebView
    private let bandeau = Bandeau()
    private lazy var devant = UIHostingController(rootView: Devant(etat: etat, verrou: verrou))
    private var suivis: [Any] = []
    private var telecharges: [ObjectIdentifier: URL] = [:]

    init() {
        let reglages = WKWebViewConfiguration()
        // Le site s'en sert pour montrer « App iPhone » dans ses réglages.
        reglages.userContentController.addUserScript(
            WKUserScript(source: "window.PALIER_IPHONE = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: reglages)
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        bandeau.isHidden = true
        bandeau.revenir = { [weak self] in self?.revenir() }

        let pile = UIStackView(arrangedSubviews: [bandeau, web])
        pile.axis = .vertical
        addChild(devant)
        for v in [pile, devant.view!] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
        }
        devant.didMove(toParent: self)
        NSLayoutConstraint.activate([
            pile.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            pile.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            pile.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            pile.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            devant.view.topAnchor.constraint(equalTo: view.topAnchor),
            devant.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            devant.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            devant.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        suivis = [
            // La barre de l'heure prend la couleur du haut de la page.
            web.observe(\.themeColor, options: .initial) { [weak self] _, _ in
                MainActor.assumeIsolated { self?.peindre() }
            },
            web.observe(\.url) { [weak self] _, _ in
                MainActor.assumeIsolated { self?.situer() }
            },
            Publishers.CombineLatest3(etat.$ecran, etat.$voile, verrou.$ferme).sink { [weak self] ecran, voile, ferme in
                self?.couvrir(voile || ferme || ecran != .aucun)
            },
        ]

        etat.ouvrir = { [weak self] in self?.ouvrir($0) }
        if let adresse = Adresse.retenue {
            verrou.fermer()
            ouvrir(adresse)
        }
    }

    private func ouvrir(_ adresse: URL) {
        etat.site = adresse
        etat.ecran = .attente
        web.load(URLRequest(url: Essai.premierePage(adresse), timeoutInterval: 20))
    }

    private func revenir() {
        if let adresse = etat.site { ouvrir(adresse) }
    }

    // MARK: Apparence

    private func couvrir(_ oui: Bool) {
        if oui { web.endEditing(true) }
        devant.view.isHidden = !oui
        web.accessibilityElementsHidden = oui
        bandeau.accessibilityElementsHidden = oui
        setNeedsStatusBarAppearanceUpdate()
    }

    private func peindre() {
        view.backgroundColor = web.themeColor ?? .toile
        setNeedsStatusBarAppearanceUpdate()
    }

    /// Le thème choisi dans Marge peut différer de celui de l'iPhone : l'heure doit rester lisible.
    override var preferredStatusBarStyle: UIStatusBarStyle {
        guard isViewLoaded, devant.view.isHidden, let fond = web.themeColor else { return .default }
        var (r, v, b, a) = (CGFloat(0), CGFloat(0), CGFloat(0), CGFloat(0))
        fond.getRed(&r, green: &v, blue: &b, alpha: &a)
        return 0.299 * r + 0.587 * v + 0.114 * b > 0.5 ? .darkContent : .lightContent
    }

    /// Sans barre d'adresse, un bandeau dit chez qui on est dès qu'on quitte Marge, par exemple chez la banque.
    private func situer() {
        let ailleurs = web.url.flatMap { $0.scheme == "https" && !Adresse.memeSite($0, etat.site) ? $0 : nil }
        bandeau.isHidden = ailleurs == nil
        bandeau.site = ailleurs.map(Adresse.lisible)
    }

    // MARK: Premier plan et arrière-plan

    func cacher() {
        etat.voile = true
    }

    func partir() {
        verrou.partir()
    }

    func montrer() {
        verrou.revenir()
        etat.voile = false
        if verrou.ferme {
            presentedViewController?.dismiss(animated: false)
            Task { await verrou.proposer() }
        }
    }

    private func dire(_ texte: String) {
        let a = UIAlertController(title: nil, message: texte, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "D’accord", style: .default))
        present(a, animated: true)
    }
}

// MARK: - Navigation

extension Principal: WKNavigationDelegate {
    func webView(_: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.host() == Self.changer {
            if Adresse.memeSite(web.url, etat.site) { etat.ecran = .adresse }
            return .cancel
        }
        if action.shouldPerformDownload { return .download }
        switch url.scheme?.lowercased() {
        case "https", "about", "blob", "data": return .allow
        case "http", "file", "javascript", nil: return .cancel
        default:
            // L'app de la banque, ou celle de Claude.
            await UIApplication.shared.open(url)
            return .cancel
        }
    }

    func webView(_: WKWebView, decidePolicyFor reponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if reponse.isForMainFrame, Adresse.memeSite(reponse.response.url, etat.site),
           let code = (reponse.response as? HTTPURLResponse)?.statusCode, code == 404 || code >= 500 {
            etat.ecran = .panne(code == 404 ? .pasMarge : .panne)
            return .cancel
        }
        return reponse.canShowMIMEType ? .allow : .download
    }

    func webView(_: WKWebView, didFinish _: WKNavigation!) {
        if etat.ecran == .attente { etat.ecran = .aucun }
    }

    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError erreur: any Error) {
        echouer(erreur)
    }

    func webView(_: WKWebView, didFail _: WKNavigation!, withError erreur: any Error) {
        echouer(erreur)
    }

    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        web.reload()
    }

    private func echouer(_ erreur: any Error) {
        let e = erreur as NSError
        // Une page remplacée par une autre, ou arrêtée par l'app elle-même, n'est pas une panne.
        guard e.domain == NSURLErrorDomain, e.code != NSURLErrorCancelled else { return }
        let url = e.userInfo[NSURLErrorFailingURLErrorKey] as? URL
        if etat.ecran == .attente || Adresse.memeSite(url, etat.site) {
            etat.ecran = .panne(.injoignable)
        } else {
            dire("Ce site ne répond pas. Réessaie dans quelques minutes.")
        }
    }

    func webView(_: WKWebView, navigationAction _: WKNavigationAction, didBecome telechargement: WKDownload) {
        telechargement.delegate = self
    }

    func webView(_: WKWebView, navigationResponse _: WKNavigationResponse, didBecome telechargement: WKDownload) {
        telechargement.delegate = self
    }
}

// MARK: - Fenêtres et messages

extension Principal: WKUIDelegate {
    /// Un lien prévu pour un nouvel onglet part dans Safari, ou dans l'app du site si elle est installée.
    func webView(_: WKWebView, createWebViewWith _: WKWebViewConfiguration, for action: WKNavigationAction,
                 windowFeatures _: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        return nil
    }

    func webView(_: WKWebView, runJavaScriptAlertPanelWithMessage texte: String, initiatedByFrame _: WKFrameInfo) async {
        await demander(texte, refus: false)
    }

    func webView(_: WKWebView, runJavaScriptConfirmPanelWithMessage texte: String, initiatedByFrame _: WKFrameInfo) async -> Bool {
        await demander(texte, refus: true)
    }

    @discardableResult
    private func demander(_ texte: String, refus: Bool) async -> Bool {
        guard presentedViewController == nil, devant.view.isHidden else { return false }
        return await withCheckedContinuation { suite in
            let a = UIAlertController(title: web.url.map(Adresse.lisible), message: texte, preferredStyle: .alert)
            if refus { a.addAction(UIAlertAction(title: "Annuler", style: .cancel) { _ in suite.resume(returning: false) }) }
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in suite.resume(returning: true) })
            present(a, animated: true)
        }
    }
}

// MARK: - Téléchargements

/// La sauvegarde et le fichier Excel passent par la feuille de partage : Fichiers, AirDrop, Mail.
extension Principal: WKDownloadDelegate {
    func download(_ t: WKDownload, decideDestinationUsing _: URLResponse, suggestedFilename nom: String) async -> URL? {
        let dossier = URL.temporaryDirectory.appending(path: UUID().uuidString)
        try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
        let fichier = dossier.appending(path: (nom as NSString).lastPathComponent)
        telecharges[ObjectIdentifier(t)] = fichier
        return fichier
    }

    func downloadDidFinish(_ t: WKDownload) {
        guard let fichier = telecharges.removeValue(forKey: ObjectIdentifier(t)) else { return }
        let partage = UIActivityViewController(activityItems: [fichier], applicationActivities: nil)
        // La sauvegarde n'est pas chiffrée : aucune copie ne reste dans l'app.
        partage.completionWithItemsHandler = { _, _, _, _ in Self.effacer(fichier) }
        present(partage, animated: true)
    }

    func download(_ t: WKDownload, didFailWithError _: any Error, resumeData _: Data?) {
        if let fichier = telecharges.removeValue(forKey: ObjectIdentifier(t)) { Self.effacer(fichier) }
        dire("Le fichier n’a pas pu être préparé. Réessaie.")
    }

    private static func effacer(_ fichier: URL) {
        try? FileManager.default.removeItem(at: fichier.deletingLastPathComponent())
    }
}

/// Le nom du site affiché et le chemin du retour, quand on n'est plus dans Marge.
private final class Bandeau: UIView {
    var revenir: () -> Void = {}
    var site: String? {
        didSet { nom.text = site }
    }

    private let nom = UILabel()

    init() {
        super.init(frame: .zero)
        backgroundColor = .panneau
        nom.font = .preferredFont(forTextStyle: .subheadline)
        nom.adjustsFontForContentSizeCategory = true
        nom.textColor = .secondaryLabel
        // Un nom trop long se coupe au début : la fin dit à qui appartient le site.
        nom.lineBreakMode = .byTruncatingHead
        nom.textAlignment = .right
        let bouton = UIButton(configuration: .plain(), primaryAction: UIAction(title: "Revenir à Marge") { [weak self] _ in
            self?.revenir()
        })
        bouton.tintColor = .label
        bouton.setContentCompressionResistancePriority(.required, for: .horizontal)
        let pile = UIStackView(arrangedSubviews: [bouton, nom])
        pile.spacing = 8
        pile.translatesAutoresizingMaskIntoConstraints = false
        addSubview(pile)
        NSLayoutConstraint.activate([
            pile.topAnchor.constraint(equalTo: topAnchor),
            pile.bottomAnchor.constraint(equalTo: bottomAnchor),
            pile.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 4),
            pile.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16),
            pile.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
        ])
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { nil }
}
