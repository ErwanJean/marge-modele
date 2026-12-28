import SwiftUI

/// Ce que l'app montre à la place du site : l'adresse à donner, l'attente, la panne.
enum Ecran: Equatable {
    case adresse
    case attente
    case panne(Souci)
    case aucun
}

@MainActor
final class Etat: ObservableObject {
    @Published var ecran = Ecran.adresse
    @Published var site: URL?
    /// Posé dès que l'app quitte le premier plan : l'aperçu des apps ouvertes ne montre pas les comptes.
    @Published var voile = false
    var ouvrir: (URL) -> Void = { _ in }
}

/// Les écrans propres à l'app, posés devant le site.
struct Devant: View {
    @ObservedObject var etat: Etat
    @ObservedObject var verrou: Verrou

    var body: some View {
        ZStack {
            Color(.toile).ignoresSafeArea()
            if verrou.ferme {
                EcranVerrou(verrou: verrou)
            } else if etat.voile {
                Image(.logo).resizable().frame(width: 72, height: 72).accessibilityHidden(true)
            } else {
                switch etat.ecran {
                case .adresse: EcranAdresse(etat: etat)
                case .attente: EcranAttente(etat: etat)
                case let .panne(souci): EcranPanne(etat: etat, souci: souci)
                case .aucun: EmptyView()
                }
            }
        }
        .tint(.primary)
    }
}

private struct Page<Contenu: View>: View {
    let titre: String
    @ViewBuilder let contenu: Contenu

    var body: some View {
        GeometryReader { g in
            ScrollView {
                VStack(spacing: 16) {
                    Image(.logo).resizable().frame(width: 72, height: 72).accessibilityHidden(true)
                    Text(titre)
                        .font(.title.weight(.semibold))
                        .multilineTextAlignment(.center)
                        .accessibilityAddTraits(.isHeader)
                    contenu
                }
                .frame(maxWidth: 400)
                .padding(.horizontal, 24)
                .padding(.vertical, 32)
                .frame(maxWidth: .infinity, minHeight: g.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
        }
    }
}

private struct Grand: ButtonStyle {
    var plein = true
    @Environment(\.isEnabled) private var actif

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.medium))
            .frame(maxWidth: .infinity, minHeight: 50)
            .foregroundStyle(plein ? Color(.toile) : .primary)
            .background(plein ? Color.primary : Color.primary.opacity(0.08), in: .capsule)
            .contentShape(.capsule)
            .opacity(!actif ? 0.5 : configuration.isPressed ? 0.7 : 1)
    }
}

private struct EcranAdresse: View {
    @ObservedObject var etat: Etat
    @State private var texte = ""
    @State private var souci: Souci?
    @State private var attente = false
    @State private var aide = false
    @FocusState private var saisie: Bool

    var body: some View {
        Page(titre: "Ton adresse Marge") {
            Text("C’est l’adresse que tu ouvres dans ton navigateur. L’app la retient.")
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            VStack(alignment: .leading, spacing: 8) {
                TextField("mon-adresse.netlify.app", text: $texte)
                    .keyboardType(.URL)
                    .textContentType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .focused($saisie)
                    .onSubmit(envoyer)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 50)
                    .background(Color(.panneau), in: .rect(cornerRadius: 14))
                    .overlay {
                        RoundedRectangle(cornerRadius: 14).strokeBorder(souci == nil ? Color(.systemGray) : Color(.alerte))
                    }
                    .accessibilityLabel("Adresse")
                if let souci {
                    Text(souci.texte).font(.callout).foregroundStyle(Color(.alerte)).fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.top, 8)
            VStack(spacing: 8) {
                Button(attente ? "Vérification…" : "Ouvrir Marge", action: envoyer)
                    .buttonStyle(Grand())
                    .disabled(attente)
                if let connue = etat.site {
                    Button("Annuler") { etat.ouvrir(connue) }
                        .buttonStyle(Grand(plein: false))
                        .disabled(attente)
                } else {
                    Button("Je n’ai pas encore d’adresse") { aide = true }
                        .frame(minHeight: 44)
                }
            }
        }
        .onAppear { texte = etat.site.map(Adresse.lisible) ?? "" }
        .alert("Chacun a son espace", isPresented: $aide) {
            Button("D’accord", role: .cancel) {}
        } message: {
            Text("Il est sur ton propre compte : personne d’autre ne voit tes chiffres. La personne qui t’a donné cette app peut t’aider à créer le tien.")
        }
    }

    private func envoyer() {
        guard !attente else { return }
        saisie = false
        souci = nil
        attente = true
        Task {
            defer { attente = false }
            do {
                let url = try await Adresse.verifier(Adresse.lire(texte))
                Adresse.retenir(url)
                etat.ouvrir(url)
            } catch {
                let s = error as? Souci ?? .injoignable
                souci = s
                UIAccessibility.post(notification: .announcement, argument: s.texte)
            }
        }
    }
}

private struct EcranAttente: View {
    @ObservedObject var etat: Etat

    var body: some View {
        Page(titre: "Ouverture de Marge") {
            if let url = etat.site { Text(Adresse.lisible(url)).foregroundStyle(.secondary) }
            ProgressView().controlSize(.large).padding(.top, 8)
        }
    }
}

private struct EcranPanne: View {
    @ObservedObject var etat: Etat
    let souci: Souci

    var body: some View {
        Page(titre: souci == .pasMarge ? "Marge n’est plus à cette adresse" : "Marge ne répond pas") {
            if let url = etat.site {
                Text("\(Adresse.lisible(url))\n\(souci.texte)").foregroundStyle(.secondary).multilineTextAlignment(.center)
                VStack(spacing: 8) {
                    Button("Réessayer") { etat.ouvrir(url) }.buttonStyle(Grand())
                    Button("Changer d’adresse") { etat.ecran = .adresse }.buttonStyle(Grand(plein: false))
                }
                .padding(.top, 8)
            }
        }
    }
}

private struct EcranVerrou: View {
    @ObservedObject var verrou: Verrou

    var body: some View {
        Page(titre: "Marge est verrouillée") {
            Button("Déverrouiller") { Task { await verrou.ouvrir() } }.buttonStyle(Grand()).padding(.top, 8)
        }
    }
}
