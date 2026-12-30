// =====================================================================
// OUTILS.JS - LES PETITES FONCTIONS UTILISÉES PARTOUT
// =====================================================================
// Ce fichier est chargé en premier : il ne dépend d'aucun autre.

// ---------------------------------------------------------------------
// LA MÉMOIRE DE L'APPAREIL (localStorage)
// ---------------------------------------------------------------------
// Lire une donnée enregistrée (liste ou objet). S'il n'y a rien, on renvoie la valeur "parDefaut".
function charger(cle, parDefaut) {
  try {
    const texte = localStorage.getItem(cle);
    if (texte) {
      return JSON.parse(texte);   // transforme le texte enregistré en vraie liste
    }
  } catch (erreur) {
    console.log("Impossible de lire l'enregistrement :", erreur);
  }
  return parDefaut;
}

// Lire et écrire un texte simple (null = effacer)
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
    console.log("Impossible d'enregistrer « " + cle + " » :", erreur);
  }
}

// Enregistrer une liste ou un objet
function ecrireDonnee(cle, donnee) {
  ecrireCle(cle, JSON.stringify(donnee));
}

// ---------------------------------------------------------------------
// LES TEXTES
// ---------------------------------------------------------------------
// "Ricard", "ricard" et " RICARD " doivent être considérés comme le même produit.
function normaliser(texte) {
  return texte.trim().toLowerCase();
}

// Pour la recherche : minuscules, sans accents, espaces uniques ("peche" trouve "Pêche").
// normalize("NFD") sépare la lettre de son accent, puis on supprime les accents.
function sansAccents(texte) {
  return String(texte || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// À utiliser pour TOUT texte tapé ou importé qu'on met dans du HTML :
// un nom avec un guillemet ou un "<" ne peut plus casser la page.
function proteger(texte) {
  return String(texte).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function majuscule(texte) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// "+3" ou "−2" (avec un vrai signe moins, plus lisible), "" pour 0
function avecSigne(nombre) {
  if (nombre === 0) {
    return "";
  }
  return (nombre > 0 ? "+" : "−") + Math.abs(nombre);
}

// ---------------------------------------------------------------------
// LES NOMBRES ET LES PRIX
// ---------------------------------------------------------------------
// Écrire un montant à la belge : 1234.5 => "1 234,50 €"
function enEuros(montant) {
  return montant.toLocaleString("fr-BE", { style: "currency", currency: "EUR" });
}

// Arrondir à 2 chiffres après la virgule : 16.0247 => 16.02
function arrondirCentimes(montant) {
  return Math.round(montant * 100) / 100;
}

// Transforme une case en prix (vide ou texte = 0). Accepte "15,12" comme "15.12".
function enPrix(valeur) {
  const nombre = Number(String(valeur).replace(",", "."));
  return isNaN(nombre) || nombre < 0 ? 0 : arrondirCentimes(nombre);
}

// Transforme une case en nombre entier (vide ou texte = 0)
function enNombre(valeur) {
  const nombre = Number(valeur);
  return isNaN(nombre) || nombre < 0 ? 0 : Math.floor(nombre);
}

// ---------------------------------------------------------------------
// LES DATES
// ---------------------------------------------------------------------
const NOMS_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

// "21:04"
function texteHeure(date) {
  return date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
}

// "28/12"
function texteJourMois(date) {
  return date.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" });
}

// "lundi 28/12 à 10:12"
function texteDateCourte(date) {
  return NOMS_JOURS[date.getDay()] + " " + texteJourMois(date) + " à " + texteHeure(date);
}

// "28/12/2026 à 10:12"
function texteDateComplete(date) {
  return date.toLocaleDateString("fr-BE") + " à " + texteHeure(date);
}

// "2026-12-28" : pratique comme clé et pour trier les fichiers ("fr-CA" écrit la date sous cette forme)
function cleDuJour(date) {
  return date.toLocaleDateString("fr-CA");
}

// ---------------------------------------------------------------------
// LES BOUTONS EN DEUX CLICS
// ---------------------------------------------------------------------
// Pour éviter une erreur : le 1er clic pose une question sur le bouton (qui devient rouge),
// le 2e clic, dans les 5 secondes, confirme. Exemple :
//   const confirmation = creerConfirmation(bouton);
//   if (!confirmation.confirmer("Sûr ?")) { return; }   // 1er clic : on s'arrête là
const DELAI_CONFIRMATION = 5000;

function creerConfirmation(bouton) {
  const texteNormal = bouton.textContent;
  let enAttente = false;
  let minuteur = null;

  function annuler() {
    enAttente = false;
    clearTimeout(minuteur);
    bouton.textContent = texteNormal;
    bouton.classList.remove("a-confirmer");
  }

  function confirmer(question) {
    if (enAttente) {
      annuler();
      return true;
    }
    enAttente = true;
    bouton.textContent = question;
    bouton.classList.add("a-confirmer");
    minuteur = setTimeout(annuler, DELAI_CONFIRMATION);
    return false;
  }

  return { confirmer: confirmer, annuler: annuler };
}

// ---------------------------------------------------------------------
// LES FICHIERS
// ---------------------------------------------------------------------
const TYPE_EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// L'appli est-elle ouverte dans Claude (la version téléphone) ? Là, les liens "mailto:" et "sms:"
// et les téléchargements classiques sont bloqués.
function estDansClaude() {
  return Boolean(window.claude && typeof window.claude.use === "function");
}

// Proposer un fichier au téléchargement.
// Dans la version téléphone (ouverte dans Claude), un simple lien de téléchargement est bloqué :
// on passe alors par l'outil de téléchargement de Claude ("downloads"), qui demande ta confirmation.
// Sur le PC (Live Server), cet outil n'existe pas : on utilise le lien classique.
// "donnees" : le contenu (un texte, ou les octets d'un fichier Excel) ; "typeFichier" : sa nature.
async function proposerFichier(nomFichier, donnees, typeFichier) {
  if (estDansClaude()) {
    const outil = await window.claude.use("downloads");
    if (outil) {
      await outil.save({ filename: nomFichier, data: donnees });   // s'arrête en erreur si tu refuses
      return;
    }
  }

  // Le lien classique : un "Blob" est un fichier fabriqué dans le navigateur, à partir des données.
  // On crée un lien invisible vers ce fichier, et on clique dessus.
  const fichier = new Blob([donnees], { type: typeFichier || "application/json" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(fichier);
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(function () {
    URL.revokeObjectURL(lien.href);   // on libère la mémoire après le téléchargement
  }, 1000);
}

// Copier un texte dans le presse-papiers (pour le coller ensuite dans WhatsApp, un SMS, un e-mail)
// "async" car la copie peut prendre un instant ; renvoie true si ça a marché.
async function copierTexte(texte) {
  // 1re méthode : la méthode moderne des navigateurs
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch (erreur) {
    console.log("Copie moderne impossible :", erreur);
  }
  // 2e méthode (plus ancienne) : un champ texte invisible, qu'on sélectionne et qu'on copie
  try {
    const champ = document.createElement("textarea");
    champ.value = texte;
    document.body.appendChild(champ);
    champ.select();
    const reussi = document.execCommand("copy");
    champ.remove();
    return reussi;
  } catch (erreur) {
    console.log("Copie ancienne impossible :", erreur);
    return false;
  }
}

// ---------------------------------------------------------------------
// LES OUTILS CHARGÉS DEPUIS INTERNET
// ---------------------------------------------------------------------
// SheetJS (la bibliothèque Excel) est-elle là ? (il faut internet au démarrage)
function excelDisponible() {
  return typeof XLSX !== "undefined";
}

// Charger un outil (un fichier JavaScript) seulement quand on en a besoin, et une seule fois
const outilsCharges = {};
function chargerOutil(adresse) {
  if (!outilsCharges[adresse]) {
    outilsCharges[adresse] = new Promise(function (resoudre, rejeter) {
      const script = document.createElement("script");
      script.src = adresse;
      script.onload = resoudre;
      script.onerror = function () {
        delete outilsCharges[adresse];
        rejeter(new Error("Impossible de charger l'outil de lecture : vérifie la connexion internet."));
      };
      document.head.appendChild(script);
    });
  }
  return outilsCharges[adresse];
}

// Ouvrir une photo pour pouvoir la redimensionner
function chargerImage(fichier) {
  return new Promise(function (resoudre, rejeter) {
    const adresse = URL.createObjectURL(fichier);
    const image = new Image();
    image.onload = function () {
      URL.revokeObjectURL(adresse);
      resoudre(image);
    };
    image.onerror = function () {
      URL.revokeObjectURL(adresse);
      rejeter(new Error("Impossible d'ouvrir cette photo (format non reconnu)."));
    };
    image.src = adresse;
  });
}
