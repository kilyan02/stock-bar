// =====================================================================
// MAJ.JS - LA MISE À JOUR AUTOMATIQUE (version 4.1.1)
// =====================================================================
// Le problème : GitHub Pages dit au téléphone de garder les fichiers du site en mémoire
// (le "cache") pendant 10 minutes. Après une mise à jour, le téléphone peut donc continuer
// à afficher l'ancienne version.
//
// La solution : le petit fichier "version.json" contient le numéro de la dernière version.
// À l'ouverture de l'appli et quand on revient dessus, on le lit (en demandant la version
// la plus fraîche, sans cache). S'il annonce une autre version que celle-ci, on retélécharge
// tous les fichiers du site, puis on recharge la page : la nouvelle version s'affiche.
// Les données ne sont pas touchées (elles sont dans l'appareil et en ligne, pas dans ces fichiers).

const VERSION_APPLI = "4.9.1";

// Tous les fichiers du site à retélécharger
const FICHIERS_DU_SITE = ["./", "index.html", "style.css", "app1.js", "app2.js", "app3.js",
  "synchro.js", "facture.js", "tablette.js", "rapport.js", "prix.js", "maj.js", "manifest.json"];

async function verifierMiseAJour() {
  // Seulement sur le vrai site (pas dans un fichier ouvert à la main ni dans Claude)
  if (!/^https?:$/.test(window.location.protocol) || !navigator.onLine) {
    return;
  }
  try {
    const reponse = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!reponse.ok) {
      return;
    }
    const derniere = (await reponse.json()).version;
    if (!derniere || derniere === VERSION_APPLI) {
      return;   // déjà à jour
    }
    // Sécurité : on n'essaie qu'une fois par version (pas de rechargement en boucle)
    if (sessionStorage.getItem("stock-bar-maj-tentee") === derniere) {
      return;
    }
    sessionStorage.setItem("stock-bar-maj-tentee", derniere);
    // "cache: reload" : on force le téléchargement de la nouvelle version de chaque fichier
    await Promise.all(FICHIERS_DU_SITE.map(function (fichier) {
      return fetch(fichier, { cache: "reload" }).catch(function () { return null; });
    }));
    window.location.reload();
  } catch (erreur) {
    console.log("Vérification de mise à jour impossible :", erreur);
  }
}

// À l'ouverture (après 2 secondes, pour ne pas ralentir le démarrage) et quand on revient sur l'appli
setTimeout(verifierMiseAJour, 2000);
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible") {
    verifierMiseAJour();
  }
});
