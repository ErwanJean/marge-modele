fn main() {
    // Déclarer les commandes les ferme par défaut : seul l'écran d'accueil livré avec l'app y a droit
    // (capabilities/ecran.json). Une page venue d'Internet, Marge comprise, ne peut pas les appeler.
    let commandes = tauri_build::AppManifest::new().commands(&["adresse_connue", "ouvrir"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commandes))
        .expect("la configuration de l'app est invalide");
}
