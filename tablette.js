// =====================================================================
// TABLETTE.JS - LE MODE TABLETTE DU BAR (version 4.4)
// =====================================================================
// Un écran pensé pour le rush : une tablette posée au bar, de grosses cases, une par produit,
// rangées par onglets de catégorie (Apéritifs, Bières, Vins...).
// - On prend une bouteille d'Aperol → on touche la case "Aperol" → le stock baisse de 1.
// - Un bandeau "Aperol −1 · Annuler" reste quelques secondes, en cas d'erreur.
// - Chaque case montre la photo du produit s'il y en a une, sinon son nom sur la couleur
//   de sa catégorie, et ce qu'il en reste.
// - Le bouton "Photos" (responsable) permet d'ajouter une photo à chaque produit :
//   on touche la case, on choisit une photo (galerie ou appareil photo).
//
// Les photos sont rangées en ligne (Supabase Storage). Dans les données, on ne garde que
// leur adresse : { "Aperol": "https://.../photo.jpg" }. Les données restent légères à synchroniser.
//
// Chargé après synchro.js : utilise clientSupabase, utilisateurSynchro et CLES_SYNCHRO.

const CLE_PHOTOS = "stock-bar-photos";
CLES_SYNCHRO.push(CLE_PHOTOS);

const TAILLE_PHOTO = 360;           // en pixels (carré) : net sur une tablette, léger à charger
const DUREE_BANDEAU = 6000;         // le bandeau "Annuler" reste 6 secondes

// L'ordre des onglets (les catégories inconnues viennent à la fin, par ordre alphabétique)
const ORDRE_CATEGORIES = ["Apéritifs", "Spiritueux", "Liqueurs", "Bières", "Vins", "Softs", "Eaux", "Jus",
  "Sans alcool", "Sirops", "Ingrédients", "Café et thé"];

// Une couleur par catégorie, pour reconnaître les cases d'un coup d'œil
const COULEURS_CATEGORIES = {
  "Apéritifs": "#e8590c", "Spiritueux": "#7048e8", "Liqueurs": "#ae3ec9", "Bières": "#f59f00",
  "Vins": "#a61e4d", "Softs": "#1c7ed6", "Eaux": "#15aabf", "Jus": "#f76707", "Sans alcool": "#37b24d",
  "Sirops": "#d6336c", "Ingrédients": "#2f9e44", "Café et thé": "#795548"
};

const ecranTablette = document.getElementById("ecran-tablette");
const ongletsTablette = document.getElementById("onglets-tablette");
const grilleTablette = document.getElementById("grille-tablette");
const bandeauTablette = document.getElementById("bandeau-tablette");
const texteBandeau = document.getElementById("texte-bandeau-tablette");
const boutonPhotosTablette = document.getElementById("bouton-photos-tablette");
const champPhotoTablette = document.getElementById("champ-photo-tablette");
const aideTablette = document.getElementById("aide-tablette");

let categorieTablette = null;   // l'onglet ouvert
let modePhotos = false;         // true = toucher une case ajoute une photo (au lieu de retirer 1)
let produitPhoto = null;        // le produit dont on choisit la photo
// Le dernier retrait, pour "Annuler" : { nom, nombre, minuteur }
let dernierRetrait = null;

function lirePhotos() {
  return charger(CLE_PHOTOS, {});
}

function echapperTablette(texte) {
  return String(texte).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Les catégories qui ont au moins un produit, dans l'ordre des onglets
function categoriesTablette() {
  const presentes = new Set(produits.map(function (p) { return p.categorie || "Autres"; }));
  const connues = ORDRE_CATEGORIES.filter(function (c) { return presentes.has(c); });
  const autres = Array.from(presentes).filter(function (c) { return !ORDRE_CATEGORIES.includes(c); }).sort();
  return connues.concat(autres);
}

// Ce qu'il reste, en texte court : "3" ou "2 casiers + 5"
function resteCourt(produit) {
  if (produit.quantite <= 0) {
    return "épuisé";
  }
  return "reste " + produit.quantite;
}

// ---------------------------------------------------------------------
// OUVRIR, DESSINER, FERMER
// ---------------------------------------------------------------------
function ouvrirTablette() {
  fermerMenu();
  const categories = categoriesTablette();
  if (!categories.includes(categorieTablette)) {
    categorieTablette = categories[0] || null;
  }
  modePhotos = false;
  ecranTablette.classList.remove("cache");
  document.body.classList.add("tablette-ouverte");   // empêche la page derrière de défiler
  dessinerTablette();
}

function fermerTablette() {
  ecranTablette.classList.add("cache");
  document.body.classList.remove("tablette-ouverte");
  cacherBandeau();
  modePhotos = false;
  // On revient sur la page où l'on était, avec les quantités à jour
  allerA(pageActuelle === "code" ? "accueil" : pageActuelle, fournisseurAffiche);
  if (remplacementEnAttente && peutRemplacerMaintenant()) {
    appliquerVersionEnLigne(remplacementEnAttente);
  }
}

function dessinerTablette() {
  // Les onglets
  ongletsTablette.innerHTML = categoriesTablette().map(function (categorie) {
    const actif = categorie === categorieTablette ? " actif" : "";
    const couleur = COULEURS_CATEGORIES[categorie] || "#495057";
    return `<button type="button" class="onglet-tablette${actif}" data-categorie="${echapperTablette(categorie)}"
      style="--couleur-categorie: ${couleur}">${echapperTablette(categorie)}</button>`;
  }).join("");

  // Les cases de l'onglet ouvert, triées A → Z
  const photos = lirePhotos();
  const couleur = COULEURS_CATEGORIES[categorieTablette] || "#495057";
  const liste = produits
    .map(function (produit, index) { return { produit: produit, index: index }; })
    .filter(function (e) { return (e.produit.categorie || "Autres") === categorieTablette; })
    .sort(function (a, b) { return a.produit.nom.localeCompare(b.produit.nom, "fr"); });

  grilleTablette.innerHTML = liste.map(function (e) {
    const p = e.produit;
    const photo = photos[p.nom];
    const visuel = photo
      ? `<img src="${echapperTablette(photo)}" alt="" loading="lazy" draggable="false">`
      : `<span class="initiale-tablette">${echapperTablette(p.nom)}</span>`;
    const classes = "case-tablette" + (p.quantite <= 0 ? " epuise" : "") + (photo ? " avec-photo" : "");
    return `<button type="button" class="${classes}" data-nom="${echapperTablette(p.nom)}" style="--couleur-categorie: ${couleur}">
      <span class="visuel-tablette">${visuel}</span>
      <span class="nom-tablette">${echapperTablette(p.nom)}</span>
      <span class="reste-tablette">${resteCourt(p)}</span>
    </button>`;
  }).join("") || `<p class="aide">Aucun produit dans cette catégorie.</p>`;

  // Le bouton Photos : seulement pour le responsable (ou s'il n'y a pas encore de code)
  boutonPhotosTablette.classList.toggle("cache", estVerrouille());
  boutonPhotosTablette.classList.toggle("actif", modePhotos);
  boutonPhotosTablette.textContent = modePhotos ? "Terminer les photos" : "Photos";
  ecranTablette.classList.toggle("mode-photos", modePhotos);
  aideTablette.textContent = modePhotos
    ? "Touche un produit pour lui ajouter ou changer sa photo."
    : "Touche un produit quand tu prends une bouteille : le stock baisse de 1.";
}

// ---------------------------------------------------------------------
// RETIRER UNE BOUTEILLE, ET ANNULER
// ---------------------------------------------------------------------
// On retrouve le produit par son NOM (pas par sa position dans la liste : si un autre appareil
// ajoute un produit pendant que la tablette est ouverte, les positions changent)
function produitParNom(nom) {
  return produits.find(function (p) { return p.nom === nom; });
}

function retirerUn(nom) {
  const produit = produitParNom(nom);
  if (!produit) {
    return;
  }
  if (produit.quantite <= 0) {
    montrerBandeau(produit.nom + " est déjà à 0. Pense à recompter (inventaire).", false);
    return;
  }
  const avant = produit.quantite;
  produit.quantite = avant - 1;
  noterMouvement(produit.nom, "Vente", avant, produit.quantite);
  enregistrerTout();

  // Plusieurs touches de suite sur le même produit : on les additionne dans le même bandeau
  if (dernierRetrait && dernierRetrait.nom === produit.nom) {
    dernierRetrait.nombre = dernierRetrait.nombre + 1;
  } else {
    dernierRetrait = { nom: produit.nom, nombre: 1 };
  }
  montrerBandeau(produit.nom + " −" + dernierRetrait.nombre + " (reste " + produit.quantite + ")", true);
  dessinerTablette();

  // Un petit flash vert sur la case touchée, pour confirmer
  grilleTablette.querySelectorAll("[data-nom]").forEach(function (element) {
    if (element.dataset.nom === produit.nom) {
      element.classList.add("touchee");
    }
  });
  if (navigator.vibrate) {
    navigator.vibrate(30);   // petite vibration (Android ; l'iPhone l'ignore)
  }
}

// "Annuler" : on remet les bouteilles retirées, et on corrige la ligne de l'historique
function annulerDernierRetrait() {
  if (!dernierRetrait) {
    return;
  }
  const produit = produits.find(function (p) { return p.nom === dernierRetrait.nom; });
  if (produit) {
    produit.quantite = produit.quantite + dernierRetrait.nombre;
    // La ligne "Vente" la plus récente de ce produit (les retraits rapprochés y sont regroupés)
    const ligne = mouvements.find(function (m) { return m.produit === produit.nom && m.type === "Vente"; });
    if (ligne) {
      ligne.ecart = ligne.ecart + dernierRetrait.nombre;
      ligne.apres = produit.quantite;
      if (ligne.ecart >= 0) {
        mouvements.splice(mouvements.indexOf(ligne), 1);   // la vente est entièrement annulée
      }
    }
    enregistrerTout();
    montrerBandeau("Annulé : " + produit.nom + " remis à " + produit.quantite + ".", false);
  }
  dernierRetrait = null;
  dessinerTablette();
}

let minuteurBandeau = null;
function montrerBandeau(texte, avecAnnuler) {
  texteBandeau.textContent = texte;
  document.getElementById("bouton-annuler-tablette").classList.toggle("cache", !avecAnnuler);
  bandeauTablette.classList.remove("cache");
  clearTimeout(minuteurBandeau);
  minuteurBandeau = setTimeout(cacherBandeau, DUREE_BANDEAU);
}

function cacherBandeau() {
  bandeauTablette.classList.add("cache");
  dernierRetrait = null;   // passé ce délai, on ne peut plus annuler depuis le bandeau (l'historique reste)
}

// ---------------------------------------------------------------------
// LES PHOTOS
// ---------------------------------------------------------------------
function choisirPhoto(nom) {
  if (!clientSupabase || !utilisateurSynchro) {
    montrerBandeau("Pour ajouter des photos, connecte-toi d'abord (Réglages > Synchronisation en ligne).", false);
    return;
  }
  produitPhoto = produitParNom(nom);
  champPhotoTablette.value = "";
  champPhotoTablette.click();
}

champPhotoTablette.addEventListener("change", async function () {
  const fichier = champPhotoTablette.files[0];
  if (!fichier || !produitPhoto) {
    return;
  }
  const nom = produitPhoto.nom;
  try {
    montrerBandeau("Envoi de la photo de " + nom + "...", false);
    const image = await photoCarree(fichier);
    // Un nom de fichier unique, rangé dans le dossier du compte (règle de sécurité de Supabase)
    const chemin = utilisateurSynchro.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
    const envoi = await clientSupabase.storage.from("photos").upload(chemin, image, { contentType: "image/jpeg" });
    if (envoi.error) {
      throw envoi.error;
    }
    const adresse = clientSupabase.storage.from("photos").getPublicUrl(chemin).data.publicUrl;
    const photos = lirePhotos();
    const ancienne = photos[nom];
    photos[nom] = adresse;
    localStorage.setItem(CLE_PHOTOS, JSON.stringify(photos));
    // L'ancienne photo n'est plus utilisée : on la supprime pour ne pas encombrer
    if (ancienne && ancienne.includes("/photos/" + utilisateurSynchro.id + "/")) {
      clientSupabase.storage.from("photos").remove([ancienne.split("/photos/")[1]]);
    }
    montrerBandeau("Photo ajoutée pour " + nom + ".", false);
    dessinerTablette();
  } catch (erreur) {
    console.log("Photo impossible :", erreur);
    montrerBandeau("La photo n'a pas pu être envoyée : " + traduireErreur(erreur), false);
  }
});

// Recadrer la photo en carré (le centre), la réduire et la transformer en JPEG
async function photoCarree(fichier) {
  const image = await chargerImage(fichier);   // fonction de facture.js
  const cote = Math.min(image.width, image.height);
  const toile = document.createElement("canvas");
  toile.width = TAILLE_PHOTO;
  toile.height = TAILLE_PHOTO;
  const contexte = toile.getContext("2d");
  contexte.fillStyle = "#ffffff";
  contexte.fillRect(0, 0, TAILLE_PHOTO, TAILLE_PHOTO);
  contexte.drawImage(image, (image.width - cote) / 2, (image.height - cote) / 2, cote, cote,
    0, 0, TAILLE_PHOTO, TAILLE_PHOTO);
  return new Promise(function (resoudre) {
    toile.toBlob(resoudre, "image/jpeg", 0.82);
  });
}

// ---------------------------------------------------------------------
// LES BOUTONS
// ---------------------------------------------------------------------
document.getElementById("bouton-mode-tablette").addEventListener("click", ouvrirTablette);
document.getElementById("raccourci-tablette").addEventListener("click", ouvrirTablette);
document.getElementById("bouton-quitter-tablette").addEventListener("click", fermerTablette);
document.getElementById("bouton-annuler-tablette").addEventListener("click", annulerDernierRetrait);

boutonPhotosTablette.addEventListener("click", function () {
  modePhotos = !modePhotos;
  dessinerTablette();
});

ongletsTablette.addEventListener("click", function (evenement) {
  const onglet = evenement.target.closest("[data-categorie]");
  if (onglet) {
    categorieTablette = onglet.dataset.categorie;
    dessinerTablette();
    grilleTablette.scrollTop = 0;
  }
});

grilleTablette.addEventListener("click", function (evenement) {
  const caseTouchee = evenement.target.closest("[data-nom]");
  if (!caseTouchee) {
    return;
  }
  if (modePhotos) {
    choisirPhoto(caseTouchee.dataset.nom);
  } else {
    retirerUn(caseTouchee.dataset.nom);
  }
});

// Si un autre appareil change le stock pendant que la tablette est ouverte, on redessine :
// la synchronisation appelle allerA après avoir reçu de nouvelles données.
const allerAAvantTablette = allerA;
allerA = function (page, fournisseur) {
  allerAAvantTablette(page, fournisseur);
  if (!ecranTablette.classList.contains("cache")) {
    dessinerTablette();
  }
};
setInterval(function () {
  if (!ecranTablette.classList.contains("cache") && document.visibilityState === "visible") {
    dessinerTablette();
  }
}, 30000);
