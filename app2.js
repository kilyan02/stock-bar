// 6 DECIES. LE RÉGLAGE RAPIDE (version 2.5)
// Régler seuil, stock idéal et prix de plusieurs produits, et en supprimer, puis tout enregistrer d'un coup.

// Les changements pas encore enregistrés, par nom de produit. Ex. :
// { "Aperol": { seuil: "2", stockIdeal: "4", prixAchat: "15,50", supprimer: false } }
// Ils restent en mémoire si on change de page, mais pas si on ferme l'appli.
let changementsReglage = {};

// Les valeurs actuelles d'un produit, écrites comme dans les cases ("" = case vide)
function valeursActuelles(produit) {
  return {
    seuil: produit.seuil ? String(produit.seuil) : "",
    stockIdeal: produit.stockIdeal ? String(produit.stockIdeal) : "",
    prixAchat: produit.prixAchat ? String(produit.prixAchat).replace(".", ",") : "",
    supprimer: false
  };
}

// Ce qu'on affiche dans les cases : le changement en cours s'il y en a un, sinon la valeur actuelle
function valeursReglage(produit) {
  return changementsReglage[produit.nom] || valeursActuelles(produit);
}

// Les valeurs des cases sont-elles identiques au produit ? (alors il n'y a rien à enregistrer)
function estInchange(produit, valeurs) {
  return enNombre(valeurs.seuil) === (produit.seuil || 0) &&
    enNombre(valeurs.stockIdeal) === (produit.stockIdeal || 0) &&
    enPrix(valeurs.prixAchat) === (produit.prixAchat || 0) &&
    !valeurs.supprimer;
}

// Le HTML d'une ligne de réglage
function ligneReglage(produit, index) {
  const valeurs = valeursReglage(produit);
  // L'unité du seuil et du stock idéal : "casiers", "cartons" ou "bout."
  const unite = estParLot(produit) ? nomDuLot(produit, 2) : "bout.";

  let classes = "ligne-reglage";
  if (changementsReglage[produit.nom]) {
    classes = classes + " modifie";
  }
  if (valeurs.supprimer) {
    classes = classes + " a-supprimer";
  }

  // Pour le prix : type="text" avec inputmode="decimal", pour pouvoir taper une virgule sur l'iPhone
  return `
    <div class="${classes}" id="ligne-reglage-${index}">
      <div class="entete-reglage">
        <span class="nom">${produit.nom}</span>
        <label class="case-supprimer">
          <input type="checkbox" class="champ-reglage" data-index="${index}" data-champ="supprimer" ${valeurs.supprimer ? "checked" : ""}>
          Supprimer
        </label>
      </div>
      <div class="cases-reglage">
        <div>
          <label for="seuil-${index}">Seuil (${unite})</label>
          <input type="number" inputmode="numeric" min="0" id="seuil-${index}" class="champ-reglage"
            data-index="${index}" data-champ="seuil" value="${valeurs.seuil}">
        </div>
        <div>
          <label for="ideal-${index}">Idéal (${unite})</label>
          <input type="number" inputmode="numeric" min="0" id="ideal-${index}" class="champ-reglage"
            data-index="${index}" data-champ="stockIdeal" value="${valeurs.stockIdeal}">
        </div>
        <div>
          <label for="prix-${index}">Prix € / bout.</label>
          <input type="text" inputmode="decimal" id="prix-${index}" class="champ-reglage"
            data-index="${index}" data-champ="prixAchat" value="${valeurs.prixAchat}">
        </div>
      </div>
    </div>
  `;
}

// Le message en bas : combien de changements attendent d'être enregistrés
function afficherEtatReglage() {
  const changements = Object.values(changementsReglage);
  const suppressions = changements.filter(function (valeurs) {
    return valeurs.supprimer;
  }).length;
  const modifications = changements.length - suppressions;

  if (changements.length === 0) {
    messageReglage.textContent = "";
    messageReglage.className = "";
    return;
  }
  let texte = modifications + " produit(s) modifié(s)";
  if (suppressions > 0) {
    texte = texte + ", " + suppressions + " à supprimer";
  }
  messageReglage.textContent = texte + " : pas encore enregistré.";
  messageReglage.className = "attention";
}

// Dessiner toute la page de réglage rapide
function afficherReglage() {
  // La liste des fournisseurs dans le filtre (on garde le choix en cours)
  const choix = filtreReglage.value;
  let options = `<option value="">Tous les fournisseurs</option>`;
  fournisseurs.forEach(function (fournisseur) {
    const nombre = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom;
    }).length;
    if (nombre > 0) {
      options += `<option value="${fournisseur.nom}">${fournisseur.nom} (${nombre})</option>`;
    }
  });
  filtreReglage.innerHTML = options;
  filtreReglage.value = choix;

  // Le texte cherché (sans accents) : "sucre" trouve "Sucre de canne liquide"
  const cherche = sansAccents(rechercheReglage.value);

  // Les produits, groupés par fournisseur et triés A → Z
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    if (filtreReglage.value !== "" && fournisseur.nom !== filtreReglage.value) {
      return;
    }
    const duGroupe = [];
    produits.forEach(function (produit, index) {
      // On cherche dans le nom ET dans la catégorie ("sirop" montre tous les sirops)
      const trouve = cherche === "" || sansAccents(produit.nom).includes(cherche) ||
        sansAccents(produit.categorie).includes(cherche);
      if (produit.fournisseur === fournisseur.nom && trouve) {
        duGroupe.push({ produit: produit, index: index });
      }
    });
    if (duGroupe.length === 0) {
      return;
    }
    duGroupe.sort(function (a, b) {
      return a.produit.nom.localeCompare(b.produit.nom, "fr");
    });
    html += `<section class="groupe"><div class="groupe-titre"><h3>${fournisseur.titre}</h3></div>`;
    duGroupe.forEach(function (element) {
      html += ligneReglage(element.produit, element.index);
    });
    html += `</section>`;
  });
  if (html === "" && cherche !== "") {
    html = `<p class="page-vide">Aucun produit ne correspond à « ${rechercheReglage.value.trim()} ».</p>`;
  }
  listeReglage.innerHTML = html;
  afficherEtatReglage();
}

filtreReglage.addEventListener("change", afficherReglage);
// La liste se met à jour à chaque lettre tapée. Les changements pas encore enregistrés
// sont gardés : on peut chercher "sucre", régler son seuil, puis chercher "rhum", etc.
rechercheReglage.addEventListener("input", afficherReglage);

// Quand on tape dans une case ou qu'on coche "Supprimer" : on retient le changement,
// et on met à jour CETTE ligne seulement (sinon le clavier se fermerait à chaque chiffre)
function changementReglage(evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("champ-reglage")) {
    return;
  }
  const index = Number(champ.dataset.index);
  const produit = produits[index];

  // Object.assign fait une copie, pour ne pas modifier les valeurs d'origine par erreur
  const valeurs = Object.assign({}, valeursReglage(produit));
  if (champ.type === "checkbox") {
    valeurs.supprimer = champ.checked;
  } else {
    valeurs[champ.dataset.champ] = champ.value.trim();
  }

  if (estInchange(produit, valeurs)) {
    delete changementsReglage[produit.nom];   // revenu comme avant : plus rien à enregistrer
  } else {
    changementsReglage[produit.nom] = valeurs;
  }

  const ligne = document.getElementById("ligne-reglage-" + index);
  ligne.classList.toggle("modifie", Boolean(changementsReglage[produit.nom]));
  ligne.classList.toggle("a-supprimer", valeurs.supprimer);
  afficherEtatReglage();
}

listeReglage.addEventListener("input", changementReglage);
listeReglage.addEventListener("change", changementReglage);   // pour la case à cocher

// Enregistrer (en deux clics s'il y a des produits à supprimer)
let attenteReglage = false;
let minuteurReglage = null;

function remettreBoutonReglage() {
  attenteReglage = false;
  clearTimeout(minuteurReglage);
  boutonEnregistrerReglage.textContent = "Enregistrer";
  boutonEnregistrerReglage.classList.remove("a-confirmer");
}

boutonEnregistrerReglage.addEventListener("click", function () {
  const noms = Object.keys(changementsReglage);
  if (noms.length === 0) {
    messageReglage.className = "";
    messageReglage.textContent = "Aucun changement à enregistrer.";
    return;
  }

  const aSupprimer = noms.filter(function (nom) {
    return changementsReglage[nom].supprimer;
  });

  // Une suppression ne se rattrape pas : on demande confirmation
  if (aSupprimer.length > 0 && !attenteReglage) {
    attenteReglage = true;
    boutonEnregistrerReglage.textContent = "Sûr ? " + aSupprimer.length +
      " produit(s) seront supprimés. Cliquer encore pour enregistrer";
    boutonEnregistrerReglage.classList.add("a-confirmer");
    minuteurReglage = setTimeout(remettreBoutonReglage, 5000);
    return;
  }
  remettreBoutonReglage();

  // On applique les modifications
  let modifies = 0;
  noms.forEach(function (nom) {
    const valeurs = changementsReglage[nom];
    const produit = produits.find(function (p) {
      return p.nom === nom;
    });
    if (!produit || valeurs.supprimer) {
      return;
    }
    produit.seuil = enNombre(valeurs.seuil);             // case vide = 0 = pas de seuil
    produit.stockIdeal = enNombre(valeurs.stockIdeal);   // case vide = 0 = pas de stock idéal
    produit.prixAchat = enPrix(valeurs.prixAchat);       // case vide = 0 = prix inconnu
    modifies = modifies + 1;
  });

  // On retire les produits supprimés (filter garde tous les AUTRES)
  produits = produits.filter(function (produit) {
    return !aSupprimer.includes(produit.nom);
  });
  // Leurs comptages d'inventaire en cours n'ont plus de sens
  aSupprimer.forEach(function (nom) {
    delete comptages[nom];
  });
  enregistrerComptages();

  changementsReglage = {};
  indexASupprimer = null;
  afficherProduits();
  afficherReglage();
  messageReglage.className = "";
  messageReglage.textContent = "Enregistré : " + modifies + " produit(s) modifié(s), " +
    aSupprimer.length + " supprimé(s).";
});

// Annuler tous les changements pas encore enregistrés
boutonAnnulerReglage.addEventListener("click", function () {
  remettreBoutonReglage();
  changementsReglage = {};
  afficherReglage();
  messageReglage.className = "";
  messageReglage.textContent = "Changements annulés : rien n'a été modifié.";
});

// 6 UNDECIES. LE MODE RESPONSABLE (version 2.6)
// Sans code : tout le monde a accès à tout (comme avant).
// Avec un code : l'appli démarre verrouillée ; les éléments marqués "reserve" sont cachés,
// et les pages réservées demandent le code.
// Limite : le code est rangé dans l'appareil. Il protège contre les erreurs et les curieux,
// pas contre quelqu'un qui s'y connaît en informatique. La vraie sécurité viendra avec les comptes (V2).
const PAGES_RESERVEES = ["ajouter", "reglage", "recaps", "reglages", "responsable"];
const DELAI_VERROUILLAGE = 10 * 60 * 1000;   // 10 minutes, en millisecondes

let modeResponsable = false;           // true = le code a été tapé
let derniereActivite = Date.now();     // le dernier clic ou la dernière touche
let pageApresCode = "accueil";         // où aller une fois le code tapé

// Lire et écrire une clé simple dans l'appareil (null = effacer)
function lireCle(cle) {
  try {
    return localStorage.getItem(cle);
  } catch (erreur) {
    return null;
  }
}

function ecrireCle(cle, valeur) {
  try {
    if (valeur === null) {
      localStorage.removeItem(cle);
    } else {
      localStorage.setItem(cle, valeur);
    }
  } catch (erreur) {
    console.log("Impossible d'enregistrer le code :", erreur);
  }
}

function codeExiste() {
  return lireCle(CLE_CODE) !== null;
}

// Verrouillée = il existe un code ET il n'a pas été tapé
function estVerrouille() {
  return codeExiste() && !modeResponsable;
}

// Vérifier qu'un texte fait exactement le bon nombre de chiffres (ex. : 4)
// "^\d{4}$" veut dire : du début à la fin, exactement 4 chiffres
function bonNombreDeChiffres(texte, nombre) {
  return new RegExp("^\\d{" + nombre + "}$").test(texte);
}

// Un code de secours au hasard, à 8 chiffres (ex. : "04718263")
function nouveauCodeSecours() {
  const hasard = new Uint32Array(1);
  crypto.getRandomValues(hasard);   // un vrai tirage au hasard, fourni par le navigateur
  return String(hasard[0] % 100000000).padStart(8, "0");
}

// Mettre l'affichage en accord avec l'état (verrouillé ou non)
function appliquerVerrouillage() {
  // body.verrouille cache tout ce qui a la classe "reserve" (voir style.css)
  document.body.classList.toggle("verrouille", estVerrouille());
  boutonCadenas.classList.toggle("cache", !codeExiste());
  boutonCadenas.classList.toggle("ouvert", codeExiste() && modeResponsable);
  boutonCadenas.textContent = modeResponsable ? "Verrouiller" : "Responsable";
  afficherEtatCode();
}

function verrouiller() {
  modeResponsable = false;
  appliquerVerrouillage();
  // Si on était sur une page réservée, on retourne à l'accueil
  if (PAGES_RESERVEES.includes(pageActuelle)) {
    allerA("accueil");
  }
}

function deverrouiller() {
  modeResponsable = true;
  derniereActivite = Date.now();
  appliquerVerrouillage();
  allerA(pageApresCode);
}

// Le bouton de l'en-tête : "Responsable" (ouvrir) ou "Verrouiller"
boutonCadenas.addEventListener("click", function () {
  if (modeResponsable) {
    verrouiller();
    return;
  }
  // Après le code, on revient sur la page où on était
  pageApresCode = pageActuelle === "code" ? "accueil" : pageActuelle;
  allerA("code");
});

// Taper le code
function essayerCode() {
  if (champCode.value === lireCle(CLE_CODE)) {
    champCode.value = "";
    messageCode.textContent = "";
    deverrouiller();
  } else {
    champCode.value = "";
    messageCode.textContent = "Code incorrect.";
  }
}

document.getElementById("bouton-deverrouiller").addEventListener("click", essayerCode);
// La touche Entrée fait la même chose que le bouton
champCode.addEventListener("keydown", function (evenement) {
  if (evenement.key === "Enter") {
    essayerCode();
  }
});

// Code oublié : le code de secours permet d'en choisir un nouveau
document.getElementById("bouton-reinitialiser-code").addEventListener("click", function () {
  const secours = champSecours.value.replace(/\s/g, "");   // on enlève les espaces éventuels
  const nouveau = champNouveauCodeSecours.value;
  if (secours !== lireCle(CLE_SECOURS)) {
    messageSecours.textContent = "Code de secours incorrect.";
    return;
  }
  if (!bonNombreDeChiffres(nouveau, 4)) {
    messageSecours.textContent = "Le nouveau code doit faire exactement 4 chiffres.";
    return;
  }
  ecrireCle(CLE_CODE, nouveau);
  champSecours.value = "";
  champNouveauCodeSecours.value = "";
  messageSecours.textContent = "";
  deverrouiller();
});

// La carte "Mode responsable" de la page Réglages
function afficherEtatCode() {
  if (codeExiste()) {
    etatCode.textContent = "Un code responsable est actif.";
    labelCodeCreation.textContent = "Nouveau code à 4 chiffres";
    boutonCreerCode.textContent = "Changer le code";
    boutonSupprimerCode.classList.remove("cache");
  } else {
    etatCode.textContent = "Aucun code : tout le monde a accès à tout.";
    labelCodeCreation.textContent = "Choisis un code à 4 chiffres";
    boutonCreerCode.textContent = "Créer le code";
    boutonSupprimerCode.classList.add("cache");
  }
}

// Créer (ou changer) le code
boutonCreerCode.addEventListener("click", function () {
  const code = champCodeCreation.value;
  messageCreationCode.className = "erreur";
  if (!bonNombreDeChiffres(code, 4)) {
    messageCreationCode.textContent = "Le code doit faire exactement 4 chiffres.";
    return;
  }
  if (code !== champCodeConfirmation.value) {
    messageCreationCode.textContent = "Les deux codes ne sont pas identiques.";
    return;
  }

  const premiereFois = !codeExiste();
  ecrireCle(CLE_CODE, code);
  champCodeCreation.value = "";
  champCodeConfirmation.value = "";
  messageCreationCode.className = "";

  if (premiereFois) {
    // Première création : on fabrique le code de secours et on le montre UNE fois
    const secours = nouveauCodeSecours();
    ecrireCle(CLE_SECOURS, secours);
    texteSecours.textContent = secours.slice(0, 4) + " " + secours.slice(4);   // "0471 8263", plus lisible
    zoneSecours.classList.remove("cache");
    modeResponsable = true;   // celui qui vient de créer le code reste en mode responsable
    derniereActivite = Date.now();
    messageCreationCode.textContent = "Code créé. Tu restes en mode responsable jusqu'à ce que tu verrouilles.";
  } else {
    messageCreationCode.textContent = "Code changé.";
  }
  appliquerVerrouillage();
});

// "Je l'ai noté" : le code de secours disparaît de l'écran
document.getElementById("bouton-secours-note").addEventListener("click", function () {
  texteSecours.textContent = "";
  zoneSecours.classList.add("cache");
});

// Supprimer le code (en deux clics) : l'appli n'est plus protégée
let attenteSupprimerCode = false;
let minuteurSupprimerCode = null;

boutonSupprimerCode.addEventListener("click", function () {
  if (!attenteSupprimerCode) {
    attenteSupprimerCode = true;
    boutonSupprimerCode.textContent = "Sûr ? Cliquer encore pour supprimer le code";
    boutonSupprimerCode.classList.add("a-confirmer");
    minuteurSupprimerCode = setTimeout(function () {
      attenteSupprimerCode = false;
      boutonSupprimerCode.textContent = "Supprimer le code";
      boutonSupprimerCode.classList.remove("a-confirmer");
    }, 5000);
    return;
  }
  clearTimeout(minuteurSupprimerCode);
  attenteSupprimerCode = false;
  boutonSupprimerCode.textContent = "Supprimer le code";
  boutonSupprimerCode.classList.remove("a-confirmer");

  ecrireCle(CLE_CODE, null);
  ecrireCle(CLE_SECOURS, null);
  zoneSecours.classList.add("cache");
  modeResponsable = false;
  appliquerVerrouillage();
  messageCreationCode.className = "";
  messageCreationCode.textContent = "Code supprimé : l'appli n'est plus protégée.";
});

// Le verrouillage automatique après 10 minutes sans utilisation
["click", "input", "keydown", "touchstart"].forEach(function (typeEvenement) {
  document.addEventListener(typeEvenement, function () {
    derniereActivite = Date.now();
  }, true);   // "true" : on le note avant que le reste de l'appli réagisse
});

function verifierInactivite() {
  if (modeResponsable && codeExiste() && Date.now() - derniereActivite > DELAI_VERROUILLAGE) {
    verrouiller();
  }
}

// On vérifie toutes les 30 secondes...
setInterval(verifierInactivite, 30 * 1000);
// ... et dès qu'on revient sur l'appli (un téléphone en veille met les minuteurs en pause)
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible") {
    verifierInactivite();
  }
});

// 6 DUODECIES. L'APPARENCE (version 2.7)
// Le responsable choisit un style de départ, puis peut changer 4 couleurs, l'arrondi des coins
// et le nom affiché en haut. Tout s'applique tout de suite et est gardé dans l'appareil (et dans les sauvegardes).
// Le principe : style.css utilise des "variables" (--accent, --fond...). On change leur valeur ici,
// et toute l'appli change d'un coup.

// Les styles de départ (les 6 styles proposés). Chacun = 4 couleurs + un arrondi.
const STYLES = {
  "moderne": { nom: "Moderne épuré", accent: "#2563eb", entete: "#ffffff", fond: "#f6f7f9", alerte: "#d97706", rayon: "14px" },
  "marine": { nom: "Bleu marine", accent: "#1f3864", entete: "#1f3864", fond: "#f4f4f4", alerte: "#e65100", rayon: "10px" },
  "trattoria": { nom: "Trattoria (bordeaux et or)", accent: "#6e1a26", entete: "#6e1a26", fond: "#faf6f0", alerte: "#b5651d", rayon: "10px" },
  "nuit": { nom: "Bar de nuit (sombre)", accent: "#f2a93b", entete: "#14161b", fond: "#14161b", alerte: "#ff7a59", rayon: "14px" },
  "olive": { nom: "Olive et terracotta", accent: "#3f5a2a", entete: "#3f5a2a", fond: "#f3f1e8", alerte: "#c2603a", rayon: "14px" },
  "ardoise": { nom: "Ardoise et corail", accent: "#e0533f", entete: "#2b3a4a", fond: "#eef1f4", alerte: "#d97706", rayon: "10px" }
};
const STYLE_PAR_DEFAUT = "moderne";
const NOM_PAR_DEFAUT = "Stock du bar";

// L'apparence actuelle : { style, accent, entete, fond, alerte, rayon, nom }
let apparence = chargerApparence();

// Lire l'apparence enregistrée (ou le style par défaut s'il n'y a rien)
function chargerApparence() {
  const enregistree = charger(CLE_APPARENCE, null);
  return nettoyerApparence(enregistree);
}

// Vérifier une apparence (venant de l'appareil ou d'une sauvegarde) : chaque valeur manquante
// ou incorrecte est remplacée par celle du style par défaut
function nettoyerApparence(donnees) {
  const base = STYLES[STYLE_PAR_DEFAUT];
  const propre = {
    style: STYLE_PAR_DEFAUT,
    accent: base.accent,
    entete: base.entete,
    fond: base.fond,
    alerte: base.alerte,
    rayon: base.rayon,
    nom: NOM_PAR_DEFAUT,
    // Version 3.3 : les coordonnées mises en bas des commandes (toutes facultatives)
    adresse: "",
    telephone: "",
    tva: "",
    emailEtablissement: "",
    // Version 3.4 : on peut couper la signature (si Gmail ajoute déjà la sienne)
    signatureActive: true
  };
  if (!donnees || typeof donnees !== "object") {
    return propre;
  }
  // Une couleur valable s'écrit "#" + 6 chiffres ou lettres de a à f (ex. : #2563eb)
  ["accent", "entete", "fond", "alerte"].forEach(function (cle) {
    if (/^#[0-9a-f]{6}$/i.test(donnees[cle])) {
      propre[cle] = donnees[cle].toLowerCase();
    }
  });
  if (["4px", "10px", "14px", "20px"].includes(donnees.rayon)) {
    propre.rayon = donnees.rayon;
  }
  if (STYLES[donnees.style] || donnees.style === "perso") {
    propre.style = donnees.style;
  }
  if (typeof donnees.nom === "string" && donnees.nom.trim() !== "") {
    propre.nom = donnees.nom.trim().slice(0, 40);
  }
  CHAMPS_COORDONNEES.forEach(function (element) {
    if (typeof donnees[element.cle] === "string") {
      propre[element.cle] = donnees[element.cle].trim().slice(0, element.max);
    }
  });
  if (donnees.signatureActive === false) {
    propre.signatureActive = false;
  }
  return propre;
}

function enregistrerApparence() {
  ecrireCle(CLE_APPARENCE, JSON.stringify(apparence));
}

// LES CALCULS DE COULEURS
// Transformer "#2563eb" en trois nombres : rouge, vert, bleu (de 0 à 255)
function enRVB(couleur) {
  return [1, 3, 5].map(function (debut) {
    return parseInt(couleur.slice(debut, debut + 2), 16);   // 16 = lecture en hexadécimal
  });
}

// Transformer trois nombres en "#2563eb"
function enHex(rvb) {
  return "#" + rvb.map(function (nombre) {
    return Math.round(nombre).toString(16).padStart(2, "0");
  }).join("");
}

// Mélanger deux couleurs : part = 0.1 => 10 % de la 2e couleur dans la 1re
function melanger(couleur1, couleur2, part) {
  const a = enRVB(couleur1);
  const b = enRVB(couleur2);
  return enHex(a.map(function (valeur, i) {
    return valeur + (b[i] - valeur) * part;
  }));
}

// La luminosité perçue d'une couleur, de 0 (noir) à 1 (blanc).
// L'œil voit le vert plus lumineux que le rouge, et le rouge plus que le bleu : d'où les coefficients.
function luminosite(couleur) {
  const valeurs = enRVB(couleur).map(function (v) {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * valeurs[0] + 0.7152 * valeurs[1] + 0.0722 * valeurs[2];
}

// Le contraste entre deux couleurs : 1 = aucun, 21 = noir sur blanc. Le texte est bien lisible à partir de 4,5.
function contraste(couleur1, couleur2) {
  const l1 = luminosite(couleur1);
  const l2 = luminosite(couleur2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// Le texte le plus lisible sur un fond : blanc ou presque noir
function texteLisibleSur(fond) {
  return contraste(fond, "#ffffff") >= contraste(fond, "#111827") ? "#ffffff" : "#111827";
}

// APPLIQUER L'APPARENCE : on calcule toutes les variables de style.css et on les remplace
function appliquerApparence() {
  const racine = document.documentElement.style;   // les variables posées ici gagnent sur celles de style.css
  const sombre = luminosite(apparence.fond) < 0.2;  // un fond foncé = mode sombre

  // Les couleurs des cartes et du texte se déduisent du fond
  let surface, texte, texteDoux, bordure, secondaire;
  if (sombre) {
    surface = melanger(apparence.fond, "#ffffff", 0.07);     // un peu plus clair que le fond
    texte = "#eceef2";
    texteDoux = "#9aa1ad";
    bordure = melanger(apparence.fond, "#ffffff", 0.16);
    secondaire = melanger(apparence.fond, "#ffffff", 0.14);
  } else {
    surface = "#ffffff";
    texte = "#111827";
    texteDoux = "#6b7280";
    bordure = melanger(apparence.fond, "#000000", 0.09);     // un peu plus foncé que le fond
    secondaire = melanger(apparence.fond, "#000000", 0.05);
  }

  racine.setProperty("--fond", apparence.fond);
  racine.setProperty("--surface", surface);
  racine.setProperty("--texte", texte);
  racine.setProperty("--texte-doux", texteDoux);
  racine.setProperty("--bordure", bordure);
  racine.setProperty("--secondaire", secondaire);
  racine.setProperty("--entete", apparence.entete);
  racine.setProperty("--entete-texte", texteLisibleSur(apparence.entete));
  racine.setProperty("--accent", apparence.accent);
  racine.setProperty("--accent-texte", texteLisibleSur(apparence.accent));
  racine.setProperty("--alerte", apparence.alerte);
  racine.setProperty("--rayon", apparence.rayon);

  // La barre du haut du téléphone prend la couleur de l'en-tête
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", apparence.entete);
  }

  // Le nom de l'établissement : en haut de l'écran et dans l'onglet du navigateur
  document.getElementById("nom-etablissement").textContent = apparence.nom;
  document.title = apparence.nom;

  // Un conseil si la couleur principale se lit mal sur les cartes (elle sert aussi pour du texte)
  if (contraste(apparence.accent, surface) < 2.5) {
    messageApparence.className = "attention";
    messageApparence.textContent = "La couleur principale se lit mal sur ce fond : choisis-la plus " +
      (sombre ? "claire." : "foncée.");
  } else if (messageApparence.className === "attention") {
    messageApparence.className = "";
    messageApparence.textContent = "";
  }
}

// Remplir la carte "Apparence" de la page Réglages avec l'apparence actuelle
function afficherApparence() {
  let options = "";
  Object.entries(STYLES).forEach(function (element) {
    options += `<option value="${element[0]}">${element[1].nom}</option>`;
  });
  options += `<option value="perso">Personnalisé</option>`;
  champStyle.innerHTML = options;

  champStyle.value = apparence.style;
  champNomEtablissement.value = apparence.nom === NOM_PAR_DEFAUT ? "" : apparence.nom;
  couleurAccent.value = apparence.accent;
  couleurEntete.value = apparence.entete;
  couleurFond.value = apparence.fond;
  couleurAlerte.value = apparence.alerte;
  champArrondi.value = apparence.rayon;
  CHAMPS_COORDONNEES.forEach(function (element) {
    document.getElementById(element.id).value = apparence[element.cle];
  });
  document.getElementById("case-signature").checked = apparence.signatureActive;  afficherApercuSignature();
}

// Choisir un style de départ : ses 4 couleurs et son arrondi remplacent les réglages actuels
champStyle.addEventListener("change", function () {
  const style = STYLES[champStyle.value];
  if (!style) {
    return;   // "Personnalisé" : rien à changer
  }
  apparence.style = champStyle.value;
  apparence.accent = style.accent;
  apparence.entete = style.entete;
  apparence.fond = style.fond;
  apparence.alerte = style.alerte;
  apparence.rayon = style.rayon;
  enregistrerApparence();
  appliquerApparence();
  afficherApparence();
});

// Changer une couleur ou l'arrondi à la main : le style devient "Personnalisé".
// "input" se déclenche pendant qu'on fait glisser dans le sélecteur : on voit le résultat en direct.
[
  { champ: couleurAccent, cle: "accent" },
  { champ: couleurEntete, cle: "entete" },
  { champ: couleurFond, cle: "fond" },
  { champ: couleurAlerte, cle: "alerte" },
  { champ: champArrondi, cle: "rayon" }
].forEach(function (element) {
  ["input", "change"].forEach(function (typeEvenement) {
    element.champ.addEventListener(typeEvenement, function () {
      apparence[element.cle] = element.champ.value;
      apparence.style = "perso";
      champStyle.value = "perso";
      enregistrerApparence();
      appliquerApparence();
    });
  });
});

// Le nom affiché (case vide = "Stock du bar")
champNomEtablissement.addEventListener("input", function () {
  apparence.nom = champNomEtablissement.value.trim().slice(0, 40) || NOM_PAR_DEFAUT;
  enregistrerApparence();
  appliquerApparence();
  afficherApercuSignature();
});

// Les coordonnées : enregistrées à chaque lettre tapée
CHAMPS_COORDONNEES.forEach(function (element) {
  document.getElementById(element.id).addEventListener("input", function (evenement) {
    apparence[element.cle] = evenement.target.value.trim().slice(0, element.max);
    enregistrerApparence();
    afficherApercuSignature();
  });
});

// L'interrupteur "Ajouter la signature en bas des commandes"
document.getElementById("case-signature").addEventListener("change", function (evenement) {
  apparence.signatureActive = evenement.target.checked;
  enregistrerApparence();
  afficherApercuSignature();
});

// L'aperçu de la signature sous les cases
function afficherApercuSignature() {
  const zone = document.getElementById("apercu-signature");
  const signature = signatureCommande().trim();
  if (!apparence.signatureActive) {
    zone.textContent = "(signature désactivée : c'est la signature de ta messagerie qui sera utilisée)";
  } else {
    zone.textContent = signature || "(aucune signature : remplis au moins le nom ou une case)";
  }
}

// Revenir au style d'origine (le nom affiché et les coordonnées sont gardés)
document.getElementById("bouton-apparence-defaut").addEventListener("click", function () {
  const garde = { nom: apparence.nom, signatureActive: apparence.signatureActive };
  CHAMPS_COORDONNEES.forEach(function (element) {
    garde[element.cle] = apparence[element.cle];
  });
  apparence = nettoyerApparence(garde);
  enregistrerApparence();
  appliquerApparence();
  afficherApparence();
  messageApparence.className = "";
  messageApparence.textContent = "Style d'origine remis.";
});

// 6 TREDECIES. L'ACCUEIL "COMMANDES DU JOUR" (version 2.8)
// L'accueil montre les fournisseurs à commander aujourd'hui (selon leur jour de commande),
// puis le prochain jour de commande, puis les fournisseurs sans jour fixe qui ont quelque chose à commander.
const NOMS_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

// La date du jour, écrite pour le titre : "Lundi 30 novembre"
function titreDuJour() {
  const texte = new Date().toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Les produits à commander chez un fournisseur
function produitsACommander(nomFournisseur) {
  return produits.filter(function (produit) {
    return produit.fournisseur === nomFournisseur && estACommander(produit);
  });
}

// Le résumé d'une commande : "8 produits · 5 cartons, 1 casier, 3 bouteilles"
function resumeCommande(aCommander) {
  const totaux = { carton: 0, casier: 0, bouteille: 0 };
  aCommander.forEach(function (produit) {
    const type = estParLot(produit) ? typeDuLot(produit) : "bouteille";
    totaux[type] = totaux[type] + quantiteSuggeree(produit);
  });
  const morceaux = [];
  ["carton", "casier", "bouteille"].forEach(function (type) {
    if (totaux[type] > 0) {
      morceaux.push(totaux[type] + " " + type + (totaux[type] > 1 ? "s" : ""));
    }
  });
  const nombre = aCommander.length + (aCommander.length > 1 ? " produits" : " produit");
  return nombre + " · " + morceaux.join(", ");
}

// Une ligne de l'accueil (version 2.8.1 : toute la ligne se touche). "avecBouton" = true pour le jour même (gros bouton "Préparer"),
// false pour les autres jours (une simple pastille "3 produits", qu'on peut aussi toucher).
function ligneFournisseurDuJour(fournisseur, position, avecBouton) {
  const aCommander = produitsACommander(fournisseur.nom);
  // Version 3.0 : une commande déjà envoyée et pas encore reçue => "en attente", la ligne ouvre la réception
  const envoi = commandeEnAttente(fournisseur.nom);
  if (envoi) {
    return `
      <div class="ligne-jour cliquable" data-livraison="${fournisseur.nom}">
        <div>
          <span class="nom">${fournisseur.titre}</span>
          <span class="resume">Commandé ${NOMS_JOURS_COURTS[envoi.getDay()]} · en attente de livraison</span>
        </div>
        <button type="button" class="pastille-attente" data-livraison="${fournisseur.nom}">Réceptionner</button>
      </div>
    `;
  }
  let droite;
  let resume;
  if (aCommander.length === 0) {
    droite = `<span class="pastille-ok">Rien à commander</span>`;
    resume = "Tout est au-dessus des seuils";
  } else if (avecBouton) {
    droite = `<button type="button" class="bouton-preparer" data-preparer="${position}">Préparer</button>`;
    resume = resumeCommande(aCommander);
  } else {
    droite = `<button type="button" class="pastille-commande" data-preparer="${position}">${aCommander.length} à commander</button>`;
    resume = resumeCommande(aCommander);
  }
  // S'il y a quelque chose à commander, TOUTE la ligne se touche (pas seulement le bouton)
  const cliquable = aCommander.length > 0 ? ` cliquable" data-preparer="${position}` : "";
  return `
    <div class="ligne-jour${cliquable}">
      <div>
        <span class="nom">${fournisseur.titre}</span>
        <span class="resume">${resume}</span>
      </div>
      ${droite}
    </div>
  `;
}

// Les fournisseurs (avec leur position dans la liste) qui se commandent un jour donné (0 à 6)
function fournisseursDuJour(jour) {
  const liste = [];
  fournisseurs.forEach(function (fournisseur, position) {
    if (fournisseur.jours.includes(jour)) {
      liste.push({ fournisseur: fournisseur, position: position });
    }
  });
  return liste;
}

function afficherCommandesDuJour() {
  const aujourdhui = new Date().getDay();   // 0 = dimanche, 1 = lundi...
  pastilleJour.textContent = NOMS_JOURS[aujourdhui];

  // 1. AUJOURD'HUI
  const duJour = fournisseursDuJour(aujourdhui);
  if (duJour.length === 0) {
    commandesAujourdhui.innerHTML = `<p class="aide">Pas de commande prévue le ${NOMS_JOURS[aujourdhui]}.</p>`;
  } else {
    commandesAujourdhui.innerHTML = duJour.map(function (element) {
      return ligneFournisseurDuJour(element.fournisseur, element.position, true);
    }).join("");
  }

  // 2. LE PROCHAIN JOUR DE COMMANDE (on cherche dans les 6 jours suivants)
  let html = "";
  for (let decalage = 1; decalage <= 6; decalage++) {
    const jour = (aujourdhui + decalage) % 7;   // % 7 : après samedi (6), on revient à dimanche (0)
    const prochains = fournisseursDuJour(jour);
    if (prochains.length > 0) {
      titreProchaine.textContent = decalage === 1
        ? "Demain (" + NOMS_JOURS[jour] + ")"
        : "Prochaine commande : " + NOMS_JOURS[jour];
      html = prochains.map(function (element) {
        return ligneFournisseurDuJour(element.fournisseur, element.position, false);
      }).join("");
      break;   // on a trouvé le prochain jour : on arrête de chercher
    }
  }
  commandesProchaines.innerHTML = html || `<p class="aide">Aucun jour de commande réglé.</p>`;

  // 3. AU BESOIN (version 4.3) : les fournisseurs sans jour de commande (ex. : Romboots).
  // On les commande quand il le faut : la carte le rappelle, montre ceux qui ont quelque chose
  // à commander, et cite les autres pour penser à vérifier leur stock.
  let htmlSansJour = "";
  const rienACommander = [];
  fournisseurs.forEach(function (fournisseur, position) {
    if (fournisseur.jours.length > 0 || fournisseur.nom === NOM_A_DEFINIR) {
      return;
    }
    const nombreProduits = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom;
    }).length;
    if (nombreProduits === 0) {
      return;   // fournisseur sans produit : rien à surveiller
    }
    if (produitsACommander(fournisseur.nom).length > 0) {
      htmlSansJour += ligneFournisseurDuJour(fournisseur, position, true);
    } else {
      rienACommander.push(fournisseur.titre);
    }
  });
  if (rienACommander.length > 0) {
    htmlSansJour += `<p class="aide">Rien à commander pour l'instant chez : ${rienACommander.join(", ")}.</p>`;
  }
  commandesSansJour.innerHTML = htmlSansJour;
  carteSansJour.classList.toggle("cache", htmlSansJour === "");

  // Le titre en haut de l'écran : la date du jour
  if (pageActuelle === "accueil") {
    titrePage.textContent = titreDuJour();
  }
}

// "Préparer" (ou une pastille) : on ouvre la page À commander, directement sur ce fournisseur
document.getElementById("page-accueil").addEventListener("click", function (evenement) {
  // Une commande en attente : on ouvre la réception de livraison de ce fournisseur
  const attente = evenement.target.closest("[data-livraison]");
  if (attente) {
    ouvrirLivraison(attente.dataset.livraison);
    return;
  }
  const bouton = evenement.target.closest("[data-preparer]");
  if (!bouton) {
    return;
  }
  allerA("commander");
  const section = document.getElementById("commande-fournisseur-" + bouton.dataset.preparer);
  if (section) {
    section.scrollIntoView();   // fait défiler la page jusqu'à ce fournisseur
  }
});

// "Chercher un produit" : la page Tout le stock, avec le curseur dans la barre de recherche
document.getElementById("bouton-chercher").addEventListener("click", function () {
  viderRecherche();
  allerA("stock");
  champRecherche.focus();
});

// 6 QUATTUORDECIES. LA LIVRAISON REÇUE (version 3.0)
// On choisit le fournisseur, on indique ce qu'on a reçu (en cartons, casiers ou bouteilles),
// et on valide : toutes les quantités sont ajoutées d'un coup, et la commande en attente est effacée.

// Ce qui a été saisi, par nom de produit, dans l'unité du produit (cartons, casiers ou bouteilles).
// Ex. : { "Bardolino - Aldo Adami": 1, "Sambuca": 2 }
let recus = {};

// La taille d'une unité de réception : 6 pour un carton de 6, 24 pour un casier, 1 pour une bouteille
function tailleUnite(produit) {
  return estParLot(produit) ? produit.parCasier : 1;
}

// Le nom de l'unité, au pluriel : "cartons", "casiers" ou "bout."
function nomUnite(produit) {
  return estParLot(produit) ? nomDuLot(produit, 2) : "bout.";
}

// Ouvrir la page Livraison directement sur un fournisseur (depuis l'accueil)
function ouvrirLivraison(nomFournisseur) {
  if (champLivraisonFournisseur.value !== nomFournisseur) {
    recus = {};   // autre fournisseur : on repart d'une saisie vide
  }
  allerA("livraison");
  champLivraisonFournisseur.value = nomFournisseur;
  afficherLivraison();
}

// Le fournisseur proposé par défaut : celui dont une commande est en attente,
// sinon un fournisseur du jour, sinon le premier qui a des produits
function fournisseurLivraisonParDefaut() {
  const enAttente = fournisseurs.find(function (f) { return commandeEnAttente(f.nom); });
  if (enAttente) {
    return enAttente.nom;
  }
  const aujourdhui = new Date().getDay();
  const duJour = fournisseurs.find(function (f) { return f.jours.includes(aujourdhui); });
  if (duJour) {
    return duJour.nom;
  }
  const avecProduits = fournisseurs.find(function (f) {
    return produits.some(function (p) { return p.fournisseur === f.nom; });
  });
  return avecProduits ? avecProduits.nom : fournisseurs[0].nom;
}

function ligneLivraison(produit, index) {
  const n = recus[produit.nom] || 0;
  const stock = estParLot(produit) ? texteEnLots(produit) : produit.quantite + " bout.";
  const conseil = estACommander(produit) ? ` · commande prévue : ${texteSuggestion(produit)}` : "";
  return `
    <div class="ligne-livraison ${n > 0 ? "recu" : ""}" id="ligne-livraison-${index}">
      <div class="infos-inventaire">
        <span class="nom">${produit.nom}</span>
        <span class="stock-appli">en stock : ${stock}${conseil}</span>
      </div>
      <div class="zone-livraison">
        <button type="button" class="bouton-rond bouton-moins" data-livraison-moins="${index}">−</button>
        <input type="number" inputmode="numeric" min="0" class="case-livraison" data-index="${index}"
          value="${n > 0 ? n : ""}" placeholder="0">
        <button type="button" class="bouton-rond" data-livraison-plus="${index}">+</button>
        <span class="unite-livraison">${nomUnite(produit)}</span>
      </div>
    </div>
  `;
}

function afficherLivraison() {
  // La liste des fournisseurs (on garde le choix en cours)
  const choix = champLivraisonFournisseur.value || fournisseurLivraisonParDefaut();
  champLivraisonFournisseur.innerHTML = fournisseurs.filter(function (f) {
    return produits.some(function (p) { return p.fournisseur === f.nom; });
  }).map(function (f) {
    return `<option value="${f.nom}">${f.titre}</option>`;
  }).join("");
  champLivraisonFournisseur.value = choix;
  if (champLivraisonFournisseur.value === "" && champLivraisonFournisseur.options.length > 0) {
    champLivraisonFournisseur.selectedIndex = 0;
  }
  const nomFournisseur = champLivraisonFournisseur.value;

  const envoi = commandeEnAttente(nomFournisseur);
  infoLivraison.textContent = envoi
    ? "Commande envoyée le " + texteDateCourte(envoi) + "."
    : "";

  // Les produits de ce fournisseur : d'abord ceux qui étaient à commander, puis les autres (A → Z)
  const duFournisseur = [];
  produits.forEach(function (produit, index) {
    if (produit.fournisseur === nomFournisseur) {
      duFournisseur.push({ produit: produit, index: index });
    }
  });
  duFournisseur.sort(function (a, b) {
    return a.produit.nom.localeCompare(b.produit.nom, "fr");
  });
  const prevus = duFournisseur.filter(function (e) { return estACommander(e.produit); });
  const autres = duFournisseur.filter(function (e) { return !estACommander(e.produit); });

  let html = "";
  if (prevus.length > 0) {
    html += `<p class="titre-partie">Prévus dans la commande (${prevus.length})</p>`;
    html += prevus.map(function (e) { return ligneLivraison(e.produit, e.index); }).join("");
  }
  if (autres.length > 0) {
    html += `<p class="titre-partie">Autres produits de ce fournisseur</p>`;
    html += autres.map(function (e) { return ligneLivraison(e.produit, e.index); }).join("");
  }
  listeLivraison.innerHTML = html || `<p class="page-vide">Aucun produit chez ce fournisseur.</p>`;
  afficherTotalLivraison();
}

// Le résumé sous la liste : "3 produits · 14 bouteilles"
function totauxLivraison() {
  let nbProduits = 0;
  let nbBouteilles = 0;
  produits.forEach(function (produit) {
    const n = recus[produit.nom] || 0;
    if (n > 0 && produit.fournisseur === champLivraisonFournisseur.value) {
      nbProduits = nbProduits + 1;
      nbBouteilles = nbBouteilles + n * tailleUnite(produit);
    }
  });
  return { produits: nbProduits, bouteilles: nbBouteilles };
}

function afficherTotalLivraison() {
  const t = totauxLivraison();
  messageLivraison.className = "";
  messageLivraison.textContent = t.produits > 0
    ? t.produits + " produit(s) · " + t.bouteilles + " bouteille(s) à ajouter au stock."
    : "";
}

// Changer la quantité reçue d'une ligne, sans redessiner toute la page (le clavier resterait sinon ouvert/fermé)
function changerRecu(index, valeur) {
  const produit = produits[index];
  const n = Math.max(0, Math.floor(Number(valeur) || 0));
  if (n === 0) {
    delete recus[produit.nom];
  } else {
    recus[produit.nom] = n;
  }
  const ligne = document.getElementById("ligne-livraison-" + index);
  ligne.classList.toggle("recu", n > 0);
  const caseQuantite = ligne.querySelector(".case-livraison");
  if (document.activeElement !== caseQuantite) {
    caseQuantite.value = n > 0 ? n : "";
  }
  remettreBoutonLivraison();
  afficherTotalLivraison();
}

listeLivraison.addEventListener("click", function (evenement) {
  const plus = evenement.target.closest("[data-livraison-plus]");
  const moins = evenement.target.closest("[data-livraison-moins]");
  if (plus) {
    const index = Number(plus.dataset.livraisonPlus);
    changerRecu(index, (recus[produits[index].nom] || 0) + 1);
  }
  if (moins) {
    const index = Number(moins.dataset.livraisonMoins);
    changerRecu(index, (recus[produits[index].nom] || 0) - 1);
  }
});

listeLivraison.addEventListener("input", function (evenement) {
  if (evenement.target.classList.contains("case-livraison")) {
    changerRecu(Number(evenement.target.dataset.index), evenement.target.value);
  }
});

champLivraisonFournisseur.addEventListener("change", function () {
  recus = {};
  remettreBoutonLivraison();
  afficherLivraison();
});

// "Remplir avec la commande prévue" : chaque produit à commander reçoit sa quantité suggérée
document.getElementById("bouton-remplir-livraison").addEventListener("click", function () {
  produits.forEach(function (produit) {
    if (produit.fournisseur === champLivraisonFournisseur.value && estACommander(produit)) {
      recus[produit.nom] = quantiteSuggeree(produit);
    }
  });
  afficherLivraison();
});

document.getElementById("bouton-vider-livraison").addEventListener("click", function () {
  recus = {};
  remettreBoutonLivraison();
  afficherLivraison();
});

// Valider (en deux clics, avec le résumé)
let attenteLivraison = false;
let minuteurLivraison = null;

function remettreBoutonLivraison() {
  attenteLivraison = false;
  clearTimeout(minuteurLivraison);
  boutonValiderLivraison.textContent = "Valider la livraison";
  boutonValiderLivraison.classList.remove("a-confirmer");
}

boutonValiderLivraison.addEventListener("click", function () {
  const t = totauxLivraison();
  if (t.produits === 0) {
    messageLivraison.className = "attention";
    messageLivraison.textContent = "Indique d'abord ce que tu as reçu (boutons + ou « Remplir avec la commande prévue »).";
    return;
  }
  if (!attenteLivraison) {
    attenteLivraison = true;
    boutonValiderLivraison.textContent = "Sûr ? " + t.bouteilles + " bouteille(s). Appuie encore pour valider";
    boutonValiderLivraison.classList.add("a-confirmer");
    minuteurLivraison = setTimeout(remettreBoutonLivraison, 5000);
    return;
  }
  remettreBoutonLivraison();

  const nomFournisseur = champLivraisonFournisseur.value;
  produits.forEach(function (produit) {
    const n = recus[produit.nom] || 0;
    if (n > 0 && produit.fournisseur === nomFournisseur) {
      const avant = produit.quantite;
      produit.quantite = produit.quantite + n * tailleUnite(produit);
      noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
    }
  });
  delete commandesEnvoyees[nomFournisseur];   // la commande est arrivée : elle n'est plus "en attente"
  enregistrerCommandesEnvoyees();
  recus = {};
  afficherProduits();
  afficherLivraison();
  messageLivraison.className = "";
  messageLivraison.textContent = "Livraison " + nomFournisseur + " enregistrée : " + t.produits +
    " produit(s), " + t.bouteilles + " bouteille(s) ajoutée(s).";
});

// 6 QUINDECIES. LES PERTES ET LA CASSE (version 3.0)
// Bouteille cassée, produit périmé, verre offert, consommation du personnel :
// on le note pour garder un stock juste et voir ce que ça coûte (Espace responsable et récapitulatifs).
let indexPerte = null;   // la position du produit choisi (ou null)

function afficherPerte() {
  champPerteRecherche.value = "";
  champPerteQuantite.value = "1";
  indexPerte = null;
  afficherResultatsPerte();
  afficherProduitPerte();
  // Les 10 dernières pertes
  const pertes = mouvements.filter(function (m) { return m.type === "Perte"; }).slice(0, 10);
  listePertes.innerHTML = pertes.length > 0
    ? pertes.map(ligneMouvement).join("")
    : `<p class="aide">Aucune perte enregistrée.</p>`;
}

// Les produits qui correspondent à ce qu'on tape (8 au maximum)
function afficherResultatsPerte() {
  const texte = sansAccents(champPerteRecherche.value);
  if (texte === "") {
    resultatsPerte.innerHTML = "";
    return;
  }
  const trouves = [];
  produits.forEach(function (produit, index) {
    if (trouves.length < 8 && sansAccents(produit.nom).includes(texte)) {
      trouves.push(`<button type="button" class="resultat-perte" data-perte-index="${index}">
        ${produit.nom} <span class="aide">(${produit.quantite} en stock)</span></button>`);
    }
  });
  resultatsPerte.innerHTML = trouves.join("") || `<p class="aide">Aucun produit ne correspond.</p>`;
}

function afficherProduitPerte() {
  if (indexPerte === null) {
    produitPerteChoisi.textContent = "Aucun produit choisi.";
    produitPerteChoisi.className = "aide";
  } else {
    const produit = produits[indexPerte];
    produitPerteChoisi.textContent = "Produit choisi : " + produit.nom + " (" + produit.quantite + " bouteille(s) en stock)";
    produitPerteChoisi.className = "info-sauvegarde";
  }
}

champPerteRecherche.addEventListener("input", afficherResultatsPerte);

resultatsPerte.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-perte-index]");
  if (!bouton) {
    return;
  }
  indexPerte = Number(bouton.dataset.perteIndex);
  champPerteRecherche.value = produits[indexPerte].nom;
  resultatsPerte.innerHTML = "";
  afficherProduitPerte();
});

document.getElementById("bouton-valider-perte").addEventListener("click", function () {
  messagePerte.className = "erreur";
  if (indexPerte === null) {
    messagePerte.textContent = "Choisis d'abord le produit (tape son nom puis touche-le dans la liste).";
    return;
  }
  const n = Math.floor(Number(champPerteQuantite.value));
  if (!n || n < 1) {
    messagePerte.textContent = "La quantité doit être d'au moins 1 bouteille.";
    return;
  }
  const produit = produits[indexPerte];
  const avant = produit.quantite;
  if (avant === 0) {
    messagePerte.textContent = "Le stock de " + produit.nom + " est déjà à 0 : corrige d'abord le stock (inventaire).";
    return;
  }
  produit.quantite = Math.max(0, avant - n);   // jamais en dessous de 0
  noterMouvement(produit.nom, "Perte", avant, produit.quantite, champPerteMotif.value);
  afficherProduits();
  const perdu = avant - produit.quantite;
  afficherPerte();
  messagePerte.className = "";
  messagePerte.textContent = "Perte enregistrée : " + perdu + " " + produit.nom + " (" + champPerteMotif.value.toLowerCase() + ")." +
    (perdu < n ? " Le stock ne pouvait pas descendre sous 0." : "");
});

// La valeur de pertes : { "Aperol": 2 } => 2 x prix d'achat d'une bouteille d'Aperol
function valeurDesPertes(pertesParProduit) {
  let total = 0;
  Object.entries(pertesParProduit).forEach(function (element) {
    const produit = produits.find(function (p) { return p.nom === element[0]; });
    if (produit && produit.prixAchat) {
      total = total + element[1] * produit.prixAchat;
    }
  });
  return Math.round(total * 100) / 100;
}

// La carte "Pertes (30 derniers jours)" de l'Espace responsable
function afficherResumePertes() {
  const depuis = new Date(new Date() - 30 * 24 * 60 * 60 * 1000);
  const parProduit = {};
  const parMotif = {};
  let total = 0;
  mouvements.forEach(function (m) {
    if (m.type !== "Perte" || new Date(m.date) < depuis) {
      return;
    }
    const n = Math.abs(m.ecart);
    total = total + n;
    parProduit[m.produit] = (parProduit[m.produit] || 0) + n;
    const motif = m.motif || "Autre";
    parMotif[motif] = (parMotif[motif] || 0) + n;
  });
  if (total === 0) {
    pertesResume.innerHTML = `<p class="aide">Aucune perte sur les 30 derniers jours.</p>`;
    return;
  }
  const valeur = valeurDesPertes(parProduit);
  let html = `<div class="ligne-accueil"><span>Bouteilles perdues</span><span>${total}</span></div>`;
  if (valeur > 0) {
    html += `<div class="ligne-accueil"><span>Valeur (prix d'achat HTVA)</span><span>${enEuros(valeur)}</span></div>`;
  }
  Object.entries(parMotif).sort(function (a, b) { return b[1] - a[1]; }).forEach(function (element) {
    html += `<div class="ligne-accueil"><span class="aide">${element[0]}</span><span>${element[1]}</span></div>`;
  });
  pertesResume.innerHTML = html;
}

// 6 SEDECIES. ANNULER LE DERNIER MOUVEMENT (version 3.0)
// Un "+" ou un "−" de trop, une livraison saisie deux fois : on annule la dernière ligne de l'historique,
// et le stock revient comme avant. En deux clics, pour ne pas annuler par erreur.
let attenteAnnulation = false;
let minuteurAnnulation = null;

function remettreBoutonAnnulation() {
  attenteAnnulation = false;
  clearTimeout(minuteurAnnulation);
  boutonAnnulerMouvement.textContent = "Annuler le dernier mouvement";
  boutonAnnulerMouvement.classList.remove("a-confirmer");
}

function texteMouvementCourt(m) {
  const signe = m.ecart > 0 ? "+" + m.ecart : "−" + Math.abs(m.ecart);
  return m.type + " " + signe + " " + m.produit;
}

boutonAnnulerMouvement.addEventListener("click", function () {
  const dernier = mouvements[0];
  messageHistorique.className = "erreur";
  if (!dernier) {
    messageHistorique.textContent = "Il n'y a aucun mouvement à annuler.";
    return;
  }
  if (dernier.apres === null) {
    messageHistorique.textContent = "La remise à zéro générale ne peut pas être annulée.";
    return;
  }
  const produit = produits.find(function (p) { return p.nom === dernier.produit; });
  if (!produit) {
    messageHistorique.textContent = "Le produit « " + dernier.produit + " » n'existe plus : impossible d'annuler.";
    return;
  }
  if (!attenteAnnulation) {
    attenteAnnulation = true;
    boutonAnnulerMouvement.textContent = "Annuler « " + texteMouvementCourt(dernier) + " » ? Appuie encore";
    boutonAnnulerMouvement.classList.add("a-confirmer");
    minuteurAnnulation = setTimeout(remettreBoutonAnnulation, 5000);
    messageHistorique.textContent = "";
    return;
  }
  remettreBoutonAnnulation();
  produit.quantite = Math.max(0, produit.quantite - dernier.ecart);   // on défait l'écart
  mouvements.shift();
  afficherProduits();
  messageHistorique.className = "";
  messageHistorique.textContent = "Annulé : " + texteMouvementCourt(dernier) + ". Stock de " + produit.nom +
    " : " + produit.quantite + ".";
});

// 6 SEPTENDECIES. EXPORTER L'ÉTAT DU STOCK EN EXCEL (version 3.0, Espace responsable)
// Pratique pour le comptable, une assurance, ou pour garder une trace à une date précise.
document.getElementById("bouton-export-stock").addEventListener("click", async function () {
  messageExport.textContent = "";
  messageExport.className = "";
  if (typeof XLSX === "undefined") {
    messageExport.className = "erreur";
    messageExport.textContent = "Impossible de créer le fichier Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }
  const lignes = [];
  fournisseurs.forEach(function (fournisseur) {
    produits.filter(function (p) { return p.fournisseur === fournisseur.nom; })
      .sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr"); })
      .forEach(function (p) {
        lignes.push({
          "Produit": p.nom,
          "Catégorie": p.categorie,
          "Fournisseur": fournisseur.titre,
          "Contenance (cl)": p.contenance || "",
          "Stock (bouteilles)": p.quantite,
          "Stock (lots)": estParLot(p) ? texteEnLots(p) : "",
          "Seuil": p.seuil ? texteSeuil(p) : "",
          "À commander": estACommander(p) ? "Oui (" + texteSuggestion(p) + ")" : "",
          "Prix d'achat HTVA (€)": p.prixAchat || "",
          "Valeur HTVA (€)": p.prixAchat ? Math.round(valeurDuProduit(p) * 100) / 100 : ""
        });
      });
  });
  const classeur = XLSX.utils.book_new();
  const feuille = XLSX.utils.json_to_sheet(lignes);
  feuille["!cols"] = [{ wch: 40 }, { wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 12 },
    { wch: 24 }, { wch: 14 }, { wch: 12 }];   // la largeur des colonnes
  XLSX.utils.book_append_sheet(classeur, feuille, "Stock");
  const octets = XLSX.write(classeur, { bookType: "xlsx", type: "array" });
  const nomFichier = "Etat-du-stock-" + new Date().toLocaleDateString("fr-CA") + ".xlsx";
  try {
    await proposerFichier(nomFichier, octets, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    messageExport.textContent = "Fichier « " + nomFichier + " » créé (" + lignes.length + " produits).";
  } catch (erreur) {
    console.log(erreur);
    messageExport.className = "erreur";
    messageExport.textContent = "Le fichier n'a pas été téléchargé.";
  }
});

