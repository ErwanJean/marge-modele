//! L'adresse du site de la personne : la comprendre, vérifier que Marge y répond, la retenir.

use std::{fs, io, path::Path, time::Duration};

use ureq::ResponseExt;
use url::Url;

const DELAI: Duration = Duration::from_secs(12);
const TAILLE_MAX: u64 = 64 * 1024;

/// Ce que la personne a tapé ou collé devient une origine : `mon-palier.netlify.app/#/budget`
/// donne `https://mon-palier.netlify.app/`. Le HTTP simple n'est accepté que pour son propre ordinateur.
pub fn lire(texte: &str) -> Result<Url, &'static str> {
    let t = texte.trim();
    if t.is_empty() {
        return Err("vide");
    }
    let complete = if t.contains("://") {
        t.to_string()
    } else if t == "localhost" || t.starts_with("localhost:") || t.starts_with("localhost/") {
        format!("http://{t}")
    } else {
        format!("https://{t}")
    };
    let u = Url::parse(&complete).map_err(|_| "format")?;
    let hote = u.host_str().ok_or("format")?;
    let ici = hote == "localhost";
    if !ici && !hote.contains('.') {
        return Err("format");
    }
    match u.scheme() {
        "https" => {}
        "http" if ici => {}
        "http" => return Err("https"),
        _ => return Err("format"),
    }
    Url::parse(&format!("{}/", u.origin().ascii_serialization())).map_err(|_| "format")
}

pub fn meme_site(a: &Url, b: &Url) -> bool {
    a.origin() == b.origin()
}

/// Demande au site sa fiche d'application. Rend l'adresse finale, car un site peut renvoyer vers une autre.
pub fn verifier(adresse: &Url) -> Result<Url, &'static str> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(DELAI))
        .tls_config(
            // Les certificats connus de Windows : certains antivirus et réseaux d'école en ajoutent un.
            ureq::tls::TlsConfig::builder()
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into();
    let fiche = adresse.join("manifest.webmanifest").map_err(|_| "format")?;
    let mut r = agent.get(fiche.as_str()).call().map_err(|e| match e {
        ureq::Error::StatusCode(c) if c < 500 => "pas-marge",
        ureq::Error::StatusCode(_) => "panne",
        _ => "injoignable",
    })?;
    let finale = lire(&r.get_uri().to_string())?;
    let texte = r
        .body_mut()
        .with_config()
        .limit(TAILLE_MAX)
        .read_to_string()
        .map_err(|_| "pas-marge")?;
    if est_marge(&texte) {
        Ok(finale)
    } else {
        Err("pas-marge")
    }
}

fn est_marge(fiche: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(fiche)
        .ok()
        // Palier : le premier nom de l'app, encore porté par les sites qui n'ont pas été mis à jour.
        .and_then(|v| {
            v.get("name")?
                .as_str()
                .map(|n| n.starts_with("Marge") || n.starts_with("Palier"))
        })
        .unwrap_or(false)
}

pub fn retenue(fichier: &Path) -> Option<Url> {
    lire(&fs::read_to_string(fichier).ok()?).ok()
}

pub fn retenir(fichier: &Path, adresse: &Url) -> io::Result<()> {
    if let Some(d) = fichier.parent() {
        fs::create_dir_all(d)?;
    }
    fs::write(fichier, adresse.as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(t: &str) -> String {
        lire(t).unwrap().to_string()
    }

    #[test]
    fn complete_ce_qui_manque_et_retire_le_reste() {
        assert_eq!(
            ok("mon-palier.netlify.app"),
            "https://mon-palier.netlify.app/"
        );
        assert_eq!(
            ok("  https://Mon-Palier.netlify.app/#/budget  "),
            "https://mon-palier.netlify.app/"
        );
        assert_eq!(ok("https://exemple.fr/reglages?x=1"), "https://exemple.fr/");
        assert_eq!(
            ok("https://quelquun:secret@exemple.fr"),
            "https://exemple.fr/"
        );
        assert_eq!(ok("localhost:8787"), "http://localhost:8787/");
    }

    #[test]
    fn refuse_ce_qui_n_est_pas_sur() {
        assert_eq!(lire(""), Err("vide"));
        assert_eq!(lire("mon palier"), Err("format"));
        assert_eq!(lire("palier"), Err("format"));
        assert_eq!(lire("http://exemple.fr"), Err("https"));
        assert_eq!(lire("http://localhost.exemple.fr"), Err("https"));
        assert_eq!(lire("file:///C:/Windows"), Err("format"));
        assert_eq!(lire("javascript://exemple.fr/%0aalert(1)"), Err("format"));
    }

    #[test]
    fn reconnait_marge_et_son_ancien_nom() {
        assert!(est_marge(r#"{"name":"Marge","lang":"fr"}"#));
        assert!(est_marge(r#"{"name":"Palier","lang":"fr"}"#));
        assert!(!est_marge(r#"{"name":"Autre app"}"#));
        assert!(!est_marge("<!doctype html>"));
    }

    #[test]
    fn deux_ports_sont_deux_sites() {
        let a = lire("localhost:8787").unwrap();
        assert!(meme_site(
            &a,
            &Url::parse("http://localhost:8787/retour-banque?code=1").unwrap()
        ));
        assert!(!meme_site(
            &a,
            &Url::parse("http://localhost:9999/").unwrap()
        ));
    }

    #[test]
    fn retient_l_adresse() {
        let f =
            std::env::temp_dir().join(format!("palier-test-{}/adresse.txt", std::process::id()));
        assert!(retenue(&f).is_none());
        let u = lire("exemple.fr").unwrap();
        retenir(&f, &u).unwrap();
        assert_eq!(retenue(&f), Some(u));
        fs::remove_dir_all(f.parent().unwrap()).unwrap();
    }
}
