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

// À changer à chaque nouvelle version, ici ET dans version.json (l'en-tête de l'appli suit tout seul)
const VERSION_APPLI = "4.10.0";

// Les fichiers du site à retélécharger : la page, le manifeste, et tous les fichiers CSS et JavaScript
// chargés par index.html (la liste se fait toute seule : rien à ajouter ici pour un nouveau fichier)
function fichiersDuSite() {
  const fichiers = ["./", "index.html", "manifest.json"];
  document.querySelectorAll('link[rel="stylesheet"], script[src]').forEach(function (element) {
    const adresse = element.getAttribute("href") || element.getAttribute("src");
    if (!/^https?:/.test(adresse)) {   // les bibliothèques venues d'internet ne changent pas
      fichiers.push(adresse);
    }
  });
  return fichiers;
}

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
    // Recharger la page effacerait une livraison ou un formulaire en cours : on réessaiera plus tard
    if (!peutRemplacerMaintenant()) {
      return;
    }
    // Sécurité : on n'essaie qu'une fois par version (pas de rechargement en boucle)
    if (sessionStorage.getItem("stock-bar-maj-tentee") === derniere) {
      return;
    }
    sessionStorage.setItem("stock-bar-maj-tentee", derniere);
    // "cache: reload" : on force le téléchargement de la nouvelle version de chaque fichier
    await Promise.all(fichiersDuSite().map(function (fichier) {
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
