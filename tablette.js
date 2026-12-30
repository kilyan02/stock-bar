// =====================================================================
// TABLETTE.JS - LE MODE TABLETTE DU BAR (version 4.4)
// =====================================================================
// Un écran pensé pour le rush : une tablette posée au bar, de grosses cases, une par produit,
// rangées par onglets de catégorie (Apéritifs, Bières, Vins...).
// - On prend une bouteille d'Aperol → on touche la case "Aperol" → le stock baisse de 1.
// - Un bandeau "Aperol −1 · Annuler" reste quelques secondes, en cas d'erreur (un par produit touché).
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
// Version 4.4.1 : une PILE de bandeaux. Chaque produit retiré a sa propre ligne "Annuler",
// avec son propre compte à rebours : si on touche Campari puis Aperol par erreur, on peut annuler les deux.
const pileTablette = document.getElementById("pile-tablette");
const MAX_BANDEAUX = 4;   // au-delà, les plus anciens disparaissent
const boutonPhotosTablette = document.getElementById("bouton-photos-tablette");
const champPhotoTablette = document.getElementById("champ-photo-tablette");
const aideTablette = document.getElementById("aide-tablette");
const compteurTablette = document.getElementById("compteur-tablette");

let categorieTablette = null;   // l'onglet ouvert
let modePhotos = false;         // true = toucher une case ajoute une photo (au lieu de retirer 1)
let produitPhoto = null;        // le produit dont on choisit la photo
// Les retraits qu'on peut encore annuler : [{ id, nom, nombre, minuteur }] (le plus récent en dernier)
let retraitsAnnulables = [];
let compteurBandeaux = 0;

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
    return "ÉPUISÉ";
  }
  return estACommander(produit) ? "À COMMANDER · reste " + produit.quantite : "reste " + produit.quantite;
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
  afficheSoiree = false;
  vueGrille.classList.remove("cache");
  vueSoiree.classList.add("cache");
  ongletsTablette.classList.remove("cache");
  boutonSoiree.textContent = "Soirée";
  boutonSoiree.classList.remove("actif");
  ecranTablette.classList.remove("cache");
  document.body.classList.add("tablette-ouverte");   // empêche la page derrière de défiler
  dessinerTablette();
}

function fermerTablette() {
  ecranTablette.classList.add("cache");
  document.body.classList.remove("tablette-ouverte");
  viderPile();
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
    // Version 4.9 : un bord orange quand le produit est passé sous son seuil (à commander)
    const classes = "case-tablette" + (p.quantite <= 0 ? " epuise" : "") + (photo ? " avec-photo" : "") +
      (p.quantite > 0 && estACommander(p) ? " a-commander" : "");
    return `<button type="button" class="${classes}" data-nom="${echapperTablette(p.nom)}" style="--couleur-categorie: ${couleur}">
      <span class="visuel-tablette">${visuel}</span>
      <span class="nom-tablette">${echapperTablette(p.nom)}</span>
      <span class="reste-tablette">${resteCourt(p)}</span>
    </button>`;
  }).join("") || `<p class="aide">Aucun produit dans cette catégorie.</p>`;

  // Le compteur "À commander (3)" en haut de l'écran
  const nombreACommander = produits.filter(estACommander).length;
  compteurTablette.textContent = "À commander : " + nombreACommander;
  compteurTablette.classList.toggle("cache", nombreACommander === 0 || afficheSoiree);

  // Le bouton Photos : seulement pour le responsable (ou s'il n'y a pas encore de code)
  boutonPhotosTablette.classList.toggle("cache", estVerrouille() || afficheSoiree);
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
    montrerInfo(produit.nom + " est déjà à 0. Pense à recompter (inventaire).");
    return;
  }
  const avant = produit.quantite;
  const dejaACommander = estACommander(produit);
  produit.quantite = avant - 1;
  noterMouvement(produit.nom, "Vente", avant, produit.quantite);
  enregistrerTout();
  // Le produit vient de passer sous son seuil : on prévient tout de suite
  if (!dejaACommander && estACommander(produit)) {
    montrerInfo(produit.nom + (produit.quantite === 0 ? " est épuisé" : " passe sous le seuil") + " : à commander.");
  }

  // Le même produit déjà dans la pile : on additionne sur sa ligne (et son compte à rebours repart)
  let retrait = retraitsAnnulables.find(function (r) { return r.nom === produit.nom; });
  if (retrait) {
    retrait.nombre = retrait.nombre + 1;
    clearTimeout(retrait.minuteur);
  } else {
    compteurBandeaux = compteurBandeaux + 1;
    retrait = { id: compteurBandeaux, nom: produit.nom, nombre: 1 };
    retraitsAnnulables.push(retrait);
    // Trop de lignes : la plus ancienne disparaît (son retrait reste dans l'historique)
    while (retraitsAnnulables.length > MAX_BANDEAUX) {
      const ancien = retraitsAnnulables.shift();
      clearTimeout(ancien.minuteur);
    }
  }
  retrait.debut = Date.now();   // pour que la barre du compte à rebours reparte de là où elle en est
  retrait.minuteur = setTimeout(function () { oublierRetrait(retrait.id); }, DUREE_BANDEAU);
  dessinerPile();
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

// "Annuler" sur une ligne : on remet les bouteilles retirées de CE produit,
// et on corrige l'historique (ses lignes "Vente" les plus récentes)
function annulerRetrait(id) {
  const retrait = retraitsAnnulables.find(function (r) { return r.id === id; });
  if (!retrait) {
    return;
  }
  clearTimeout(retrait.minuteur);
  retraitsAnnulables = retraitsAnnulables.filter(function (r) { return r.id !== id; });

  const produit = rendreAuStock(retrait.nom, retrait.nombre, null);
  if (produit) {
    montrerInfo("Annulé : " + produit.nom + " remis à " + produit.quantite + ".");
  }
  dessinerPile();
  dessinerTablette();
}

// Remettre des bouteilles dans le stock et effacer les ventes correspondantes de l'historique.
// Les retraits d'un produit peuvent être sur plusieurs lignes (ex. : Campari, Aperol, Campari) :
// on les reprend de la plus récente à la plus ancienne. "depuis" (une date) limite aux ventes
// faites après cette date (pour le récap de la soirée) ; null = pas de limite.
// Renvoie le produit, ou null.
function rendreAuStock(nom, nombre, depuis) {
  const produit = produitParNom(nom);
  if (!produit) {
    return null;
  }
  let aRendre = nombre;
  for (let i = 0; i < mouvements.length && aRendre > 0; i++) {
    const ligne = mouvements[i];
    if (depuis && new Date(ligne.date) < depuis) {
      break;   // les mouvements sont du plus récent au plus ancien : on est sorti de la période
    }
    if (ligne.produit !== nom || ligne.type !== "Vente") {
      continue;
    }
    const repris = Math.min(aRendre, -ligne.ecart);
    ligne.ecart = ligne.ecart + repris;
    aRendre = aRendre - repris;
    if (ligne.ecart === 0) {
      mouvements.splice(i, 1);   // cette ligne de vente est entièrement annulée
      i = i - 1;
    }
  }
  const rendu = nombre - aRendre;
  produit.quantite = produit.quantite + rendu;
  // La quantité "après" de la dernière ligne de ce produit doit rester juste
  const derniere = mouvements.find(function (m) { return m.produit === nom; });
  if (derniere && derniere.type === "Vente") {
    derniere.apres = produit.quantite;
  }
  enregistrerTout();
  return produit;
}

// Le délai est passé : la ligne disparaît (le retrait reste dans l'historique)
function oublierRetrait(id) {
  retraitsAnnulables = retraitsAnnulables.filter(function (r) { return r.id !== id; });
  dessinerPile();
}

// Un message court sans bouton (ex. : "déjà à 0"), en haut de la pile
let messageInfo = "";
let minuteurInfo = null;
function montrerInfo(texte) {
  messageInfo = texte;
  clearTimeout(minuteurInfo);
  minuteurInfo = setTimeout(function () { messageInfo = ""; dessinerPile(); }, 4000);
  dessinerPile();
}

// Dessiner la pile : le message d'info en haut, puis une ligne par retrait (le plus récent en bas)
function dessinerPile() {
  let html = "";
  if (messageInfo) {
    html += `<div class="bandeau-tablette info"><span>${echapperTablette(messageInfo)}</span></div>`;
  }
  retraitsAnnulables.forEach(function (r) {
    const produit = produitParNom(r.nom);
    const reste = produit ? " (reste " + produit.quantite + ")" : "";
    html += `<div class="bandeau-tablette">
      <span>${echapperTablette(r.nom)} −${r.nombre}${reste}</span>
      <button type="button" data-annuler="${r.id}">Annuler</button>
      <span class="compte-a-rebours" style="animation-duration: ${DUREE_BANDEAU}ms; animation-delay: -${Date.now() - r.debut}ms"></span>
    </div>`;
  });
  pileTablette.innerHTML = html;
}

function viderPile() {
  retraitsAnnulables.forEach(function (r) { clearTimeout(r.minuteur); });
  retraitsAnnulables = [];
  messageInfo = "";
  dessinerPile();
}

// ---------------------------------------------------------------------
// LES PHOTOS
// ---------------------------------------------------------------------
function choisirPhoto(nom) {
  if (!clientSupabase || !utilisateurSynchro) {
    montrerInfo("Pour ajouter des photos, connecte-toi d'abord (Réglages > Synchronisation en ligne).");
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
    montrerInfo("Envoi de la photo de " + nom + "...");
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
    montrerInfo("Photo ajoutée pour " + nom + ".");
    dessinerTablette();
  } catch (erreur) {
    console.log("Photo impossible :", erreur);
    montrerInfo("La photo n'a pas pu être envoyée : " + traduireErreur(erreur));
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
pileTablette.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-annuler]");
  if (bouton) {
    annulerRetrait(Number(bouton.dataset.annuler));
  }
});

// Toucher le compteur : la liste de ce qui est à commander (pour prévenir le responsable)
compteurTablette.addEventListener("click", function () {
  const noms = produits.filter(estACommander).map(function (p) { return p.nom; });
  montrerInfo("À commander : " + noms.slice(0, 8).join(", ") + (noms.length > 8 ? " et " + (noms.length - 8) + " autre(s)" : "") + ".");
});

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
    if (afficheSoiree) {
      dessinerSoiree();
    }
  }
};
setInterval(function () {
  if (!ecranTablette.classList.contains("cache") && document.visibilityState === "visible") {
    dessinerTablette();
  }
}, 30000);


// =====================================================================
// LE RÉCAP DE LA SOIRÉE (version 4.5)
// =====================================================================
// Bouton "Soirée" en haut du mode tablette (ou "Fin de soirée" dans le menu) :
// la liste de tout ce qui a été retiré depuis le début de la soirée, produit par produit.
// En fin de service, on vérifie : un produit compté en trop → "−1" le remet en stock ;
// un oubli → "+1" le retire. Puis "Clôturer la soirée" : la prochaine soirée repart de zéro.
//
// Le début de la soirée = la dernière clôture, ou à défaut 6 h du matin (une soirée qui
// finit après minuit compte encore pour la veille).
const CLE_CLOTURE = "stock-bar-cloture-soiree";
CLES_SYNCHRO.push(CLE_CLOTURE);

const vueGrille = document.getElementById("vue-grille-tablette");
const vueSoiree = document.getElementById("vue-soiree-tablette");
const listeSoiree = document.getElementById("liste-soiree");
const resumeSoiree = document.getElementById("resume-soiree");
const boutonSoiree = document.getElementById("bouton-soiree-tablette");
let afficheSoiree = false;
let attenteCloture = false;
let minuteurCloture = null;

// Le début de la soirée en cours
function debutSoiree() {
  const maintenant = new Date();
  const sixHeures = new Date(maintenant);
  sixHeures.setHours(6, 0, 0, 0);
  if (maintenant < sixHeures) {
    sixHeures.setDate(sixHeures.getDate() - 1);   // entre minuit et 6 h : la soirée a commencé la veille
  }
  const cloture = lireCle(CLE_CLOTURE);
  const dateCloture = cloture ? new Date(cloture) : null;
  // La dernière clôture compte si elle est plus récente que 6 h du matin
  return dateCloture && dateCloture > sixHeures ? dateCloture : sixHeures;
}

// Les retraits de la soirée, regroupés par produit : [{ nom, total, heures: ["21:04", ...] }]
function retraitsDeLaSoiree() {
  const debut = debutSoiree();
  const parProduit = {};
  mouvements.forEach(function (m) {
    if (m.type !== "Vente" || new Date(m.date) < debut) {
      return;
    }
    if (!parProduit[m.produit]) {
      parProduit[m.produit] = { nom: m.produit, total: 0, heures: [] };
    }
    parProduit[m.produit].total += -m.ecart;
    parProduit[m.produit].heures.push(new Date(m.date).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }));
  });
  return Object.values(parProduit).sort(function (a, b) {
    return b.total - a.total || a.nom.localeCompare(b.nom, "fr");
  });
}

function dessinerSoiree() {
  const debut = debutSoiree();
  const liste = retraitsDeLaSoiree();
  const total = liste.reduce(function (somme, l) { return somme + l.total; }, 0);
  const valeur = liste.reduce(function (somme, l) {
    const produit = produitParNom(l.nom);
    return somme + l.total * (produit && produit.prixAchat ? produit.prixAchat : 0);
  }, 0);
  resumeSoiree.textContent = "Depuis le " + debut.toLocaleString("fr-BE", { weekday: "long", hour: "2-digit", minute: "2-digit" }) +
    " : " + total + " bouteille(s) retirée(s), " + liste.length + " produit(s)" +
    (valeur > 0 ? ", " + enEuros(valeur) + " au prix d'achat" : "") + ".";

  if (liste.length === 0) {
    listeSoiree.innerHTML = `<p class="aide">Rien n'a été retiré pour l'instant.</p>`;
    return;
  }
  listeSoiree.innerHTML = liste.map(function (l) {
    const produit = produitParNom(l.nom);
    // Les heures, de la plus ancienne à la plus récente (on en montre 8 au maximum)
    const heures = l.heures.slice().reverse();
    const texteHeures = heures.slice(0, 8).join(", ") + (heures.length > 8 ? "..." : "");
    return `<div class="ligne-soiree">
      <div class="infos-soiree">
        <strong>${echapperTablette(l.nom)}</strong>
        <span class="aide">${texteHeures}${produit ? " · reste " + produit.quantite : ""}</span>
      </div>
      <button type="button" class="bouton-secondaire" data-soiree-moins="${echapperTablette(l.nom)}" aria-label="Un de moins">−1</button>
      <span class="total-soiree">${l.total}</span>
      <button type="button" class="bouton-secondaire" data-soiree-plus="${echapperTablette(l.nom)}" aria-label="Un de plus">+1</button>
    </div>`;
  }).join("");
}

function montrerSoiree(oui) {
  afficheSoiree = oui;
  vueGrille.classList.toggle("cache", oui);
  vueSoiree.classList.toggle("cache", !oui);
  ongletsTablette.classList.toggle("cache", oui);
  boutonPhotosTablette.classList.toggle("cache", oui || estVerrouille());
  compteurTablette.classList.toggle("cache", oui || produits.filter(estACommander).length === 0);
  boutonSoiree.textContent = oui ? "Retour aux produits" : "Soirée";
  boutonSoiree.classList.toggle("actif", oui);
  if (oui) {
    modePhotos = false;
    // Les lignes "Annuler" de la tablette disparaissent : dans le récap, on corrige avec −1 / +1
    // (sinon on pourrait remettre deux fois la même bouteille)
    viderPile();
    dessinerSoiree();
  } else {
    dessinerTablette();
  }
  remettreBoutonCloture();
}

boutonSoiree.addEventListener("click", function () {
  montrerSoiree(!afficheSoiree);
});

// "Fin de soirée" dans le menu : ouvre le mode tablette directement sur le récap
document.getElementById("bouton-fin-soiree").addEventListener("click", function () {
  ouvrirTablette();
  montrerSoiree(true);
});

// −1 : compté en trop, on le remet en stock. +1 : oublié, on le retire.
listeSoiree.addEventListener("click", function (evenement) {
  const moins = evenement.target.closest("[data-soiree-moins]");
  const plus = evenement.target.closest("[data-soiree-plus]");
  if (moins) {
    const produit = rendreAuStock(moins.dataset.soireeMoins, 1, debutSoiree());
    if (produit) {
      montrerInfo(produit.nom + " : 1 remis en stock (reste " + produit.quantite + ").");
    }
  } else if (plus) {
    const produit = produitParNom(plus.dataset.soireePlus);
    if (!produit) {
      return;
    }
    if (produit.quantite <= 0) {
      montrerInfo(produit.nom + " est déjà à 0 : impossible d'en retirer un de plus.");
      return;
    }
    const avant = produit.quantite;
    produit.quantite = avant - 1;
    noterMouvement(produit.nom, "Vente", avant, produit.quantite);
    enregistrerTout();
    montrerInfo(produit.nom + " : 1 de plus retiré (reste " + produit.quantite + ").");
  } else {
    return;
  }
  dessinerSoiree();
});

// Clôturer : la soirée suivante repartira de zéro (en deux pressions, pour éviter une erreur)
const boutonCloture = document.getElementById("bouton-cloturer-soiree");
function remettreBoutonCloture() {
  attenteCloture = false;
  clearTimeout(minuteurCloture);
  boutonCloture.textContent = "Clôturer la soirée";
  boutonCloture.classList.remove("a-confirmer");
}
boutonCloture.addEventListener("click", function () {
  if (!attenteCloture) {
    attenteCloture = true;
    boutonCloture.textContent = "Sûr ? Appuie encore pour clôturer";
    boutonCloture.classList.add("a-confirmer");
    minuteurCloture = setTimeout(remettreBoutonCloture, 5000);
    return;
  }
  remettreBoutonCloture();
  const liste = retraitsDeLaSoiree();
  const total = liste.reduce(function (somme, l) { return somme + l.total; }, 0);
  localStorage.setItem(CLE_CLOTURE, new Date().toISOString());
  montrerInfo("Soirée clôturée : " + total + " bouteille(s) retirée(s). La prochaine soirée repart de zéro.");
  dessinerSoiree();
});
