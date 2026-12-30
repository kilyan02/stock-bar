// =====================================================================
// APPARENCE.JS - L'APPARENCE ET LES COORDONNÉES
// =====================================================================
// Le responsable choisit un style de départ, puis peut changer 4 couleurs, l'arrondi des coins
// et le nom affiché en haut. Tout s'applique tout de suite et est gardé dans l'appareil (et dans les sauvegardes).
// Le principe : style.css utilise des "variables" (--accent, --fond...). On change leur valeur ici,
// et toute l'appli change d'un coup.

// Les coordonnées de l'établissement (Réglages > Coordonnées) : la clé enregistrée,
// la case de la page Réglages et la longueur maximale
const CHAMPS_COORDONNEES = [
  { cle: "adresse", id: "champ-adresse", max: 120 },
  { cle: "telephone", id: "champ-telephone-etablissement", max: 30 },
  { cle: "tva", id: "champ-tva", max: 30 },
  { cle: "emailEtablissement", id: "champ-email-etablissement", max: 80 }
];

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
  return nettoyerApparence(charger(CLE_APPARENCE, null));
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
  ecrireDonnee(CLE_APPARENCE, apparence);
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
    options += `<option value="${proteger(element[0])}">${element[1].nom}</option>`;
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
  document.getElementById("case-signature").checked = apparence.signatureActive;
  afficherApercuSignature();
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
