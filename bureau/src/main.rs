//! Marge dans une fenêtre Windows. L'app ne contient aucune donnée et aucun calcul : elle affiche le site
//! de la personne, donc elle est toujours à jour. Elle ajoute l'écran qui demande l'adresse au premier lancement.

// Sans cette ligne, Windows ouvrirait aussi une fenêtre noire de terminal.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adresse;

use std::{path::PathBuf, sync::Mutex};

use tauri::{
    webview::{NewWindowResponse, PageLoadEvent},
    AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_opener::OpenerExt;
use url::Url;

const FENETRE: &str = "principale";
/// Adresse qui n'existe pas (`.invalid` est réservé à cet usage). Le bouton « Changer d'adresse » de Marge
/// y mène, et l'app affiche alors son propre écran.
const CHANGER: &str = "changer.palier.invalid";

struct Memoire {
    fichier: PathBuf,
    adresse: Mutex<Option<Url>>,
    /// L'écran livré avec l'app. Son adresse interne dépend du système : on la retient quand il s'affiche.
    ecran: Mutex<Option<Url>>,
}

impl Memoire {
    fn adresse(&self) -> Option<Url> {
        self.adresse.lock().unwrap().clone()
    }
}

#[tauri::command]
fn adresse_connue(memoire: State<'_, Memoire>) -> Option<String> {
    memoire.adresse().map(|u| u.to_string())
}

/// Vérifie que Marge répond, retient son adresse et l'affiche.
#[tauri::command]
async fn ouvrir(app: AppHandle, texte: String) -> Result<(), String> {
    let voulue = adresse::lire(&texte)?;
    let finale = tauri::async_runtime::spawn_blocking(move || adresse::verifier(&voulue))
        .await
        .map_err(|_| "injoignable")??;
    let memoire = app.state::<Memoire>();
    adresse::retenir(&memoire.fichier, &finale).map_err(|_| "ecriture")?;
    *memoire.adresse.lock().unwrap() = Some(finale.clone());
    fenetre(&app)
        .ok_or("fenetre")?
        .navigate(finale)
        .map_err(|_| "fenetre".into())
}

fn fenetre(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(FENETRE)
}

fn montrer_ecran(app: &AppHandle) {
    let app = app.clone();
    // Hors de l'appel en cours : la page ne peut pas changer pendant qu'elle demande à changer.
    tauri::async_runtime::spawn(async move {
        let ecran = app.state::<Memoire>().ecran.lock().unwrap().clone();
        if let (Some(f), Some(mut u)) = (fenetre(&app), ecran) {
            u.set_fragment(Some("changer"));
            let _ = f.navigate(u);
        }
    });
}

fn est_ecran(u: &Url) -> bool {
    u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost")
}

/// Les pages permises dans la fenêtre : l'écran de l'app, Marge, et les sites en HTTPS, car l'accord de la
/// banque se donne sur son site avant de revenir dans Marge.
fn permise(u: &Url, palier: Option<&Url>) -> bool {
    match u.scheme() {
        "tauri" | "https" | "about" | "blob" => true,
        "http" => {
            u.host_str() == Some("tauri.localhost")
                || palier.is_some_and(|p| adresse::meme_site(p, u))
        }
        _ => false,
    }
}

/// Sans barre d'adresse, le titre dit chez qui on est dès qu'on quitte Marge.
fn titre(u: &Url, palier: Option<&Url>) -> String {
    match u.host_str() {
        Some(h) if !est_ecran(u) && !palier.is_some_and(|p| adresse::meme_site(p, u)) => {
            format!("{h} · Marge")
        }
        _ => "Marge".into(),
    }
}

fn creer_fenetre(app: &AppHandle) -> tauri::Result<()> {
    let (navigation, lien) = (app.clone(), app.clone());
    WebviewWindowBuilder::new(app, FENETRE, WebviewUrl::App("index.html".into()))
        .title("Marge")
        .inner_size(1240.0, 820.0)
        .min_inner_size(380.0, 560.0)
        // Le site s'en sert pour montrer « App Windows » dans ses réglages.
        .initialization_script("window.PALIER_BUREAU = true;")
        .on_navigation(move |u| {
            if u.host_str() == Some(CHANGER) {
                montrer_ecran(&navigation);
                return false;
            }
            let memoire = navigation.state::<Memoire>();
            if est_ecran(u) {
                *memoire.ecran.lock().unwrap() = Some(u.clone());
            }
            permise(u, memoire.adresse().as_ref())
        })
        .on_page_load(|f, p| {
            if p.event() == PageLoadEvent::Started {
                let _ = f.set_title(&titre(p.url(), f.state::<Memoire>().adresse().as_ref()));
            }
        })
        // Un lien prévu pour un nouvel onglet part dans le navigateur habituel.
        .on_new_window(move |u, _| {
            if u.scheme() == "https" {
                let _ = lien.opener().open_url(u.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        // En premier : un second lancement ramène la fenêtre déjà ouverte.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(f) = fenetre(app) {
                let _ = f.unminimize();
                let _ = f.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![adresse_connue, ouvrir])
        .setup(|app| {
            let fichier = app.path().app_config_dir()?.join("adresse.txt");
            app.manage(Memoire {
                adresse: Mutex::new(adresse::retenue(&fichier)),
                fichier,
                ecran: Mutex::new(None),
            });
            creer_fenetre(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Marge n'a pas pu s'ouvrir");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(t: &str) -> Url {
        Url::parse(t).unwrap()
    }

    #[test]
    fn laisse_passer_palier_et_la_banque_seulement() {
        let ici = u("http://localhost:8787/");
        assert!(permise(&u("https://banque.exemple/accord"), None));
        assert!(permise(&u("http://tauri.localhost/index.html"), None));
        assert!(permise(&u("http://localhost:8787/#/budget"), Some(&ici)));
        assert!(!permise(&u("http://localhost:9999/"), Some(&ici)));
        assert!(!permise(&u("http://exemple.fr/"), Some(&ici)));
        assert!(!permise(&u("file:///C:/Users"), Some(&ici)));
    }

    #[test]
    fn le_titre_dit_chez_qui_on_est() {
        let p = u("https://mon-palier.exemple/");
        assert_eq!(
            titre(&u("https://mon-palier.exemple/#/budget"), Some(&p)),
            "Marge"
        );
        assert_eq!(titre(&u("http://tauri.localhost/"), Some(&p)), "Marge");
        assert_eq!(
            titre(&u("https://banque.exemple/accord"), Some(&p)),
            "banque.exemple · Marge"
        );
    }
}
