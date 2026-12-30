// =====================================================================
// RESPONSABLE.JS - LE MODE RESPONSABLE (code à 4 chiffres et verrouillage)
// =====================================================================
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

// Supprimer le code : l'appli n'est plus protégée
const confirmationSupprimerCode = creerConfirmation(boutonSupprimerCode);

boutonSupprimerCode.addEventListener("click", function () {
  if (!confirmationSupprimerCode.confirmer("Sûr ? Cliquer encore pour supprimer le code")) {
    return;
  }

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
