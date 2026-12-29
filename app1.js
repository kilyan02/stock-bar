// Le comportement de la page

// 1. LES PRODUITS D'EXEMPLE
// Ils ne servent que la toute première fois, quand rien n'est encore enregistré.
// Ensuite, l'appli utilise les produits enregistrés dans l'appareil.
// Chaque produit a une "quantite" : le nombre de bouteilles en stock.
// "typeLot" (facultatif) : "bouteille", "casier" ou "carton" : comment le produit est commandé.
// "parCasier" (facultatif) : casier ou carton = le nombre de bouteilles dedans ;
//   bouteille = le nombre ajouté d'un coup par le bouton vert (ex. 6 => "+6 bouteilles").
// "seuil" (facultatif) : à commander quand le stock passe SOUS ce nombre (ou tombe à zéro).
//   Pour un produit commandé par casier ou carton, le seuil se compte en LOTS, pas en bouteilles.
// "prixAchat" (facultatif) : le prix d'achat HTVA d'UNE bouteille, en euros (ex. 15.12).
// "stockIdeal" (facultatif) : la quantité à avoir après une livraison (en lots ou en bouteilles, comme le seuil).
const produitsDExemple = [
  { nom: "Campari", categorie: "Apéritifs", fournisseur: "Magasin", contenance: 70, quantite: 2 },
  { nom: "Martini Blanc", categorie: "Apéritifs", fournisseur: "Magasin", contenance: 150, quantite: 1 },
  { nom: "Aperol", categorie: "Apéritifs", fournisseur: "Magasin", contenance: 100, quantite: 3 },
  { nom: "Gin Bombay Sapphire", categorie: "Spiritueux", fournisseur: "Magasin", contenance: 70, quantite: 1 },
  { nom: "Rhum Kraken", categorie: "Spiritueux", fournisseur: "Magasin", contenance: 70, quantite: 0 },
  { nom: "Grappa Miele - Mazzetti", categorie: "Spiritueux", fournisseur: "Avina", contenance: 70, quantite: 1 },
  { nom: "Amaro Nepeta", categorie: "Liqueurs", fournisseur: "Avina", contenance: 70, quantite: 2 },
  { nom: "Limoncello", categorie: "Liqueurs", fournisseur: "Vendeur indépendant", contenance: 70, quantite: 1 },
  { nom: "Vin du patron rouge", categorie: "Vins", fournisseur: "Avina", contenance: 150, quantite: 6 },
  { nom: "Prosecco", categorie: "Vins", fournisseur: "Vendeur indépendant", contenance: 75, quantite: 4 },
  { nom: "Jupiler", categorie: "Bières", fournisseur: "Eurodrink", contenance: 25, quantite: 48, parCasier: 24 },
  { nom: "Duvel", categorie: "Bières", fournisseur: "Eurodrink", contenance: 33, quantite: 24, parCasier: 24 }
];

// 1 BIS. L'ENREGISTREMENT DANS L'APPAREIL
// Le navigateur a une petite mémoire, le "localStorage", qui garde du texte même après fermeture.
// On y range nos données sous des noms (des "clés").
const CLE_ENREGISTREMENT = "stock-bar-produits";
const CLE_MOUVEMENTS = "stock-bar-mouvements";
const CLE_DERNIERE_SAUVEGARDE = "stock-bar-derniere-sauvegarde";   // la date de la dernière sauvegarde
const CLE_RECAPS = "stock-bar-recaps";   // les récapitulatifs mensuels
const MAX_RECAPS = 36;                   // on garde 3 ans de récapitulatifs
const CLE_INVENTAIRE = "stock-bar-inventaire-en-cours";   // les comptages de l'inventaire pas encore validé
const CLE_CODE = "stock-bar-code-responsable";            // le code responsable (4 chiffres)
const CLE_SECOURS = "stock-bar-code-secours";             // le code de secours (8 chiffres)
const CLE_APPARENCE = "stock-bar-apparence";              // les couleurs et le nom choisis dans Réglages

// Les coordonnées de l'établissement (Réglages > Coordonnées) : la clé enregistrée,
// la case de la page Réglages et la longueur maximale
const CHAMPS_COORDONNEES = [
  { cle: "adresse", id: "champ-adresse", max: 120 },
  { cle: "telephone", id: "champ-telephone-etablissement", max: 30 },
  { cle: "tva", id: "champ-tva", max: 30 },
  { cle: "emailEtablissement", id: "champ-email-etablissement", max: 80 }
];

const MAX_MOUVEMENTS = 3000;   // au-delà, on oublie les plus anciens (la mémoire du navigateur est limitée)

// Lire une donnée enregistrée. S'il n'y a rien, on renvoie la valeur "parDefaut".
function charger(cle, parDefaut) {
  try {
    const texte = localStorage.getItem(cle);
    if (texte) {
      // JSON.parse transforme le texte enregistré en vraie liste
      return JSON.parse(texte);
    }
  } catch (erreur) {
    console.log("Impossible de lire l'enregistrement :", erreur);
  }
  return parDefaut;
}

// Enregistrer les produits ET l'historique.
function enregistrerTout() {
  try {
    // JSON.stringify transforme la liste en texte, pour pouvoir la ranger
    localStorage.setItem(CLE_ENREGISTREMENT, JSON.stringify(produits));
    localStorage.setItem(CLE_MOUVEMENTS, JSON.stringify(mouvements));
    localStorage.setItem(CLE_RECAPS, JSON.stringify(recaps));
  } catch (erreur) {
    console.log("Impossible d'enregistrer :", erreur);
    document.getElementById("info-enregistrement").textContent =
      "Attention : l'enregistrement ne fonctionne pas sur ce navigateur.";
  }
}

// La liste de travail des produits (structuredClone fait une copie de la liste d'exemple)
let produits = charger(CLE_ENREGISTREMENT, structuredClone(produitsDExemple));

// L'historique des mouvements. Chaque mouvement ressemble à :
// { date: "2026-11-06T05:12:00.000Z", produit: "Aperol", type: "Vente", ecart: -1, apres: 2 }
let mouvements = charger(CLE_MOUVEMENTS, []);

// Les récapitulatifs mensuels déjà créés (le plus récent en premier)
let recaps = charger(CLE_RECAPS, []);

// L'inventaire en cours : ce qui a été compté, par nom de produit.
// Ex. : { "Jupiler": { lots: "2", bouteilles: "5" }, "Aperol": { lots: "", bouteilles: "3" } }
let comptages = charger(CLE_INVENTAIRE, {});

// 2. LES FOURNISSEURS (version 3.0 : modifiables dans Réglages > Fournisseurs)
// Pour chacun : "nom" (la clé, ne change jamais : c'est elle qui relie les produits au fournisseur),
// "titre" (le nom affiché), "jours" (les jours de commande : 0 = dimanche, 1 = lundi... 6 = samedi ;
// une liste vide = pas de jour fixe), et ses coordonnées pour envoyer la commande en un clic.
const CLE_FOURNISSEURS = "stock-bar-fournisseurs";
const CLE_COMMANDES_ENVOYEES = "stock-bar-commandes-envoyees";
const NOM_A_DEFINIR = "À définir";
const FOURNISSEURS_PAR_DEFAUT = [
  { nom: "Avina", titre: "Avina", jours: [1], telephone: "", email: "" },
  { nom: "Eurodrink", titre: "Eurodrink (brasserie)", jours: [2], telephone: "", email: "" },
  { nom: "Magasin", titre: "Magasin (Delhaize, Carrefour...)", jours: [2], telephone: "", email: "" },
  { nom: "Sita", titre: "Sita", jours: [1], telephone: "", email: "" },
  { nom: "Vendeur indépendant", titre: "Vendeur indépendant", jours: [], telephone: "", email: "" },
  { nom: "Metro", titre: "Metro", jours: [2], telephone: "", email: "" },
  { nom: NOM_A_DEFINIR, titre: "Fournisseur à définir", jours: [], telephone: "", email: "" }
];

// Vérifier une liste de fournisseurs (venant de l'appareil ou d'une sauvegarde).
// "À définir" est toujours présent, et toujours en dernier.
function nettoyerFournisseurs(liste) {
  if (!Array.isArray(liste) || liste.length === 0) {
    return structuredClone(FOURNISSEURS_PAR_DEFAUT);
  }
  const propre = [];
  liste.forEach(function (f) {
    if (!f || typeof f.nom !== "string" || f.nom.trim() === "") {
      return;
    }
    const nom = f.nom.trim();
    if (propre.some(function (p) { return p.nom === nom; })) {
      return;   // un doublon : on le saute
    }
    propre.push({
      nom: nom,
      titre: (typeof f.titre === "string" && f.titre.trim()) ? f.titre.trim() : nom,
      jours: Array.isArray(f.jours) ? f.jours.filter(function (j) {
        return Number.isInteger(j) && j >= 0 && j <= 6;
      }) : [],
      telephone: typeof f.telephone === "string" ? f.telephone.trim() : "",
      email: typeof f.email === "string" ? f.email.trim() : ""
    });
  });
  const position = propre.findIndex(function (f) { return f.nom === NOM_A_DEFINIR; });
  const aDefinir = position >= 0
    ? propre.splice(position, 1)[0]
    : { nom: NOM_A_DEFINIR, titre: "Fournisseur à définir", jours: [], telephone: "", email: "" };
  propre.push(aDefinir);
  return propre;
}

let fournisseurs = nettoyerFournisseurs(charger(CLE_FOURNISSEURS, null));

function enregistrerFournisseurs() {
  try {
    localStorage.setItem(CLE_FOURNISSEURS, JSON.stringify(fournisseurs));
  } catch (erreur) {
    console.log("Impossible d'enregistrer les fournisseurs :", erreur);
  }
}

// Sécurité : un produit dont le fournisseur n'est pas dans la liste (vieille sauvegarde, import...)
// disparaîtrait de l'écran. On ajoute donc ce fournisseur à la liste.
function verifierFournisseursDesProduits() {
  let ajoutes = 0;
  produits.forEach(function (produit) {
    if (!produit.fournisseur) {
      produit.fournisseur = NOM_A_DEFINIR;
    }
    const connu = fournisseurs.some(function (f) { return f.nom === produit.fournisseur; });
    if (!connu) {
      fournisseurs.splice(fournisseurs.length - 1, 0, {
        nom: produit.fournisseur, titre: produit.fournisseur, jours: [], telephone: "", email: ""
      });
      ajoutes = ajoutes + 1;
    }
  });
  if (ajoutes > 0) {
    enregistrerFournisseurs();
  }
}

// Le texte du jour de commande : "Commande le lundi", "Commande le lundi et le jeudi", ou "" (pas de jour fixe)
const NOMS_JOURS_COURTS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
function texteJours(fournisseur) {
  if (!fournisseur.jours || fournisseur.jours.length === 0) {
    return "";
  }
  // On trie en commençant par le lundi : (jour + 6) % 7 donne lundi = 0 ... dimanche = 6
  const tries = fournisseur.jours.slice().sort(function (a, b) {
    return (a + 6) % 7 - (b + 6) % 7;
  });
  return "Commande le " + tries.map(function (j) { return NOMS_JOURS_COURTS[j]; }).join(" et le ");
}

// Les commandes envoyées et pas encore reçues : { "Avina": "2026-12-28T09:12:00.000Z" }
let commandesEnvoyees = charger(CLE_COMMANDES_ENVOYEES, {});
const DUREE_ATTENTE = 10 * 24 * 60 * 60 * 1000;   // après 10 jours, on considère qu'elle n'est plus "en attente"

function enregistrerCommandesEnvoyees() {
  try {
    localStorage.setItem(CLE_COMMANDES_ENVOYEES, JSON.stringify(commandesEnvoyees));
  } catch (erreur) {
    console.log(erreur);
  }
}

// La date d'envoi de la commande en attente chez ce fournisseur (ou null)
function commandeEnAttente(nomFournisseur) {
  const texte = commandesEnvoyees[nomFournisseur];
  if (!texte) {
    return null;
  }
  const date = new Date(texte);
  if (isNaN(date) || new Date() - date > DUREE_ATTENTE) {
    return null;
  }
  return date;
}

function noterCommandeEnvoyee(nomFournisseur) {
  commandesEnvoyees[nomFournisseur] = new Date().toISOString();
  enregistrerCommandesEnvoyees();
}

// "lundi 28/12 à 10:12"
function texteDateCourte(date) {
  return NOMS_JOURS_COURTS[date.getDay()] + " " +
    date.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" }) + " à " +
    date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
}

// 3. LES ÉLÉMENTS DE LA PAGE DONT ON A BESOIN
const zoneListe = document.getElementById("liste-produits");
const zoneCompteur = document.getElementById("compteur");
const formulaire = document.getElementById("formulaire-produit");
const champNom = document.getElementById("champ-nom");
const champCategorie = document.getElementById("champ-categorie");
const champFournisseur = document.getElementById("champ-fournisseur");
const champContenance = document.getElementById("champ-contenance");
const champQuantite = document.getElementById("champ-quantite");
const champParCasier = document.getElementById("champ-par-casier");
const champSeuil = document.getElementById("champ-seuil");
const champTypeLot = document.getElementById("champ-type-lot");
const champPrix = document.getElementById("champ-prix");
const champStockIdeal = document.getElementById("champ-stock-ideal");
const messageAjout = document.getElementById("message-ajout");
const titreFormulaire = document.getElementById("titre-formulaire");
const boutonValider = document.getElementById("bouton-valider");
const boutonAnnuler = document.getElementById("bouton-annuler");
const champFichier = document.getElementById("champ-fichier");
const messageImport = document.getElementById("message-import");
const listeHistorique = document.getElementById("liste-historique");
const filtreHistorique = document.getElementById("filtre-historique");
const infoHistorique = document.getElementById("info-historique");
const boutonEffacerHistorique = document.getElementById("bouton-effacer-historique");
// Navigation
const titrePage = document.getElementById("titre-page");
const menu = document.getElementById("menu");
const fondMenu = document.getElementById("fond-menu");
const menuFournisseurs = document.getElementById("menu-fournisseurs");
// Accueil
const chiffreProduits = document.getElementById("chiffre-produits");
const chiffreVentesJour = document.getElementById("chiffre-ventes-jour");
const chiffreMoyenne = document.getElementById("chiffre-moyenne");
const topVentes = document.getElementById("top-ventes");
const derniersMouvements = document.getElementById("derniers-mouvements");
const valeurTotale = document.getElementById("valeur-totale");
const infoValeur = document.getElementById("info-valeur");
const valeurParFournisseur = document.getElementById("valeur-par-fournisseur");
const pastilleJour = document.getElementById("pastille-jour");
const commandesAujourdhui = document.getElementById("commandes-aujourdhui");
const titreProchaine = document.getElementById("titre-prochaine");
const commandesProchaines = document.getElementById("commandes-prochaines");
const carteSansJour = document.getElementById("carte-sans-jour");
const commandesSansJour = document.getElementById("commandes-sans-jour");
// Sauvegarde
const rappelSauvegarde = document.getElementById("rappel-sauvegarde");
const texteRappelSauvegarde = document.getElementById("texte-rappel-sauvegarde");
const infoSauvegarde = document.getElementById("info-sauvegarde");
const champRestauration = document.getElementById("champ-restauration");
const zoneConfirmationRestauration = document.getElementById("zone-confirmation-restauration");
const resumeRestauration = document.getElementById("resume-restauration");
const messageRestauration = document.getElementById("message-restauration");
// Récapitulatifs
const listeRecaps = document.getElementById("liste-recaps");
const messageRecaps = document.getElementById("message-recaps");
// Recherche
const champRecherche = document.getElementById("champ-recherche");
// À commander
const listeCommander = document.getElementById("liste-commander");
const messageCommande = document.getElementById("message-commande");
const nombreCommander = document.getElementById("nombre-commander");
// Inventaire
const listeInventaire = document.getElementById("liste-inventaire");
const filtreInventaire = document.getElementById("filtre-inventaire");
const avancementInventaire = document.getElementById("avancement-inventaire");
const messageInventaire = document.getElementById("message-inventaire");
const boutonValiderInventaire = document.getElementById("bouton-valider-inventaire");
const boutonEffacerInventaire = document.getElementById("bouton-effacer-inventaire");
// Réglage rapide
const listeReglage = document.getElementById("liste-reglage");
const filtreReglage = document.getElementById("filtre-reglage");
// Version 4.2 : la recherche de la page Réglage rapide (seuils, stock idéal, prix)
const rechercheReglage = document.getElementById("recherche-reglage");
const messageReglage = document.getElementById("message-reglage");
const boutonEnregistrerReglage = document.getElementById("bouton-enregistrer-reglage");
const boutonAnnulerReglage = document.getElementById("bouton-annuler-reglage");
// Mode responsable
const boutonCadenas = document.getElementById("bouton-cadenas");
const champCode = document.getElementById("champ-code");
const messageCode = document.getElementById("message-code");
const champSecours = document.getElementById("champ-secours");
const champNouveauCodeSecours = document.getElementById("champ-nouveau-code-secours");
const messageSecours = document.getElementById("message-secours");
const etatCode = document.getElementById("etat-code");
const labelCodeCreation = document.getElementById("label-code-creation");
const champCodeCreation = document.getElementById("champ-code-creation");
const champCodeConfirmation = document.getElementById("champ-code-confirmation");
const boutonCreerCode = document.getElementById("bouton-creer-code");
const boutonSupprimerCode = document.getElementById("bouton-supprimer-code");
const messageCreationCode = document.getElementById("message-creation-code");
const zoneSecours = document.getElementById("zone-secours");
const texteSecours = document.getElementById("texte-secours");
// Apparence
const champNomEtablissement = document.getElementById("champ-nom-etablissement");
const champStyle = document.getElementById("champ-style");
const couleurAccent = document.getElementById("couleur-accent");
const couleurEntete = document.getElementById("couleur-entete");
const couleurFond = document.getElementById("couleur-fond");
const couleurAlerte = document.getElementById("couleur-alerte");
const champArrondi = document.getElementById("champ-arrondi");
const messageApparence = document.getElementById("message-apparence");
// Livraison, pertes, fournisseurs, historique, export (version 3.0)
const champLivraisonFournisseur = document.getElementById("champ-livraison-fournisseur");
const infoLivraison = document.getElementById("info-livraison");
const listeLivraison = document.getElementById("liste-livraison");
const messageLivraison = document.getElementById("message-livraison");
const boutonValiderLivraison = document.getElementById("bouton-valider-livraison");
const champPerteRecherche = document.getElementById("champ-perte-recherche");
const resultatsPerte = document.getElementById("resultats-perte");
const produitPerteChoisi = document.getElementById("produit-perte-choisi");
const champPerteQuantite = document.getElementById("champ-perte-quantite");
const champPerteMotif = document.getElementById("champ-perte-motif");
const messagePerte = document.getElementById("message-perte");
const listePertes = document.getElementById("liste-pertes");
const pertesResume = document.getElementById("pertes-resume");
const listeFournisseursReglage = document.getElementById("liste-fournisseurs-reglage");
const champNouveauFournisseur = document.getElementById("champ-nouveau-fournisseur");
const messageFournisseurs = document.getElementById("message-fournisseurs");
const boutonAnnulerMouvement = document.getElementById("bouton-annuler-mouvement");
const messageHistorique = document.getElementById("message-historique");
const messageExport = document.getElementById("message-export");

// Pour la modification : la position du produit en cours de modification (ou null)
let indexEnModification = null;

// Pour la suppression en deux clics : la position du produit qui attend une confirmation (ou null)
let indexASupprimer = null;
let minuteurSuppression = null;

// La page affichée ("accueil", "commander", "stock", "ajouter", "inventaire", "reglage", "code", "recaps",
// "historique", "reglages" ou "responsable")
let pageActuelle = "accueil";
// Sur la page stock : le fournisseur affiché (null = tout le stock)
let fournisseurAffiche = null;
// Où revenir après une modification (la page stock d'où on venait)
let retourApresModification = { page: "stock", fournisseur: null };
// Le texte tapé dans la barre de recherche, sans accents et en minuscules ("" = pas de recherche)
let texteRecherche = "";

// 4. PETITE FONCTION POUR COMPARER LES NOMS
// "Ricard", "ricard" et " RICARD " doivent être considérés comme le même produit.
function normaliser(texte) {
  return texte.trim().toLowerCase();
}

// Pour la recherche : enlève aussi les accents, pour que "peche" trouve "Pêche"
// normalize("NFD") sépare la lettre de son accent, puis on supprime les accents
function sansAccents(texte) {
  return texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Le produit correspond-il à la recherche ? On cherche dans le nom ET dans la catégorie
function correspondRecherche(produit) {
  if (texteRecherche === "") {
    return true;   // pas de recherche : tout s'affiche
  }
  return sansAccents(produit.nom).includes(texteRecherche) ||
    sansAccents(produit.categorie).includes(texteRecherche);
}

// 4 TER. LE TYPE DE COMMANDE D'UN PRODUIT : "bouteille", "casier" ou "carton"
// Les anciens produits n'ont pas de typeLot : avec un nombre par casier => "casier", sinon => "bouteille".
function typeDuLot(produit) {
  if (produit.typeLot) {
    return produit.typeLot;
  }
  return produit.parCasier ? "casier" : "bouteille";
}

// Le produit est-il commandé en casiers ou cartons (avec un nombre de bouteilles dedans) ?
function estParLot(produit) {
  return Boolean(produit.parCasier) && typeDuLot(produit) !== "bouteille";
}

// LE SEUIL EN BOUTEILLES
// Pour un produit commandé par casier ou carton, le seuil est en lots : on le convertit en bouteilles.
// Ex. : Jupiler, seuil 2, 24 par casier => 48 bouteilles.
function seuilEnBouteilles(produit) {
  const seuil = produit.seuil || 0;   // "|| 0" : si le produit n'a pas de seuil, on prend 0
  if (estParLot(produit)) {
    return seuil * produit.parCasier;
  }
  return seuil;
}

// UN PRODUIT EST-IL À COMMANDER ?
// Oui si son stock est SOUS son seuil (seuil 2 : à commander à 1 ou 0, pas à 2),
// et toujours quand il est à zéro, même sans seuil.
function estACommander(produit) {
  return produit.quantite === 0 || produit.quantite < seuilEnBouteilles(produit);
}

// Le nom du lot : "casier", "carton" ou "bouteille", avec un "s" si besoin
function nomDuLot(produit, nombre) {
  return typeDuLot(produit) + (nombre > 1 ? "s" : "");
}

// Le texte du seuil : "2 casiers", "1 carton" ou "3" (bouteilles)
function texteSeuil(produit) {
  if (estParLot(produit)) {
    return produit.seuil + " " + nomDuLot(produit, produit.seuil);
  }
  return String(produit.seuil);
}

// Le texte du stock idéal : "4 casiers", "2 cartons" ou "3" (bouteilles)
function texteIdeal(produit) {
  if (estParLot(produit)) {
    return produit.stockIdeal + " " + nomDuLot(produit, produit.stockIdeal);
  }
  return String(produit.stockIdeal);
}

// Le stock écrit en lots : "2 casiers + 5 bouteilles", "1 carton", "3 bouteilles" ou "Vide"
function texteEnLots(produit) {
  const morceaux = [];
  // Math.floor arrondit vers le bas : 50 bouteilles / 24 = 2 casiers complets
  const lotsComplets = Math.floor(produit.quantite / produit.parCasier);
  // % donne le reste de la division : 50 - (2 x 24) = 2 bouteilles
  const bouteillesEnPlus = produit.quantite % produit.parCasier;
  if (lotsComplets > 0) {
    morceaux.push(lotsComplets + " " + nomDuLot(produit, lotsComplets));
  }
  if (bouteillesEnPlus > 0) {
    morceaux.push(bouteillesEnPlus + (bouteillesEnPlus === 1 ? " bouteille" : " bouteilles"));
  }
  if (morceaux.length === 0) {
    return "Vide";
  }
  return morceaux.join(" + ");
}

// 4 QUINQUIES. LA QUANTITÉ SUGGÉRÉE À COMMANDER
// Renvoie le nombre de LOTS à commander (casiers ou cartons), ou de bouteilles pour un produit à la bouteille.
function quantiteSuggeree(produit) {
  // La taille d'un lot : 24 pour un casier de 24, 6 pour un carton de 6, 1 pour une bouteille
  const taille = estParLot(produit) ? produit.parCasier : 1;

  // L'objectif, en bouteilles :
  // - avec un stock idéal : remonter jusqu'au stock idéal ;
  // - sans stock idéal : juste de quoi ne plus être "à commander" (au moins le seuil, et au moins 1).
  let objectif;
  if (produit.stockIdeal) {
    objectif = produit.stockIdeal * taille;
  } else {
    objectif = Math.max(seuilEnBouteilles(produit), 1);
  }

  const manque = objectif - produit.quantite;
  // Math.ceil arrondit vers le HAUT : il manque 30 bouteilles, casier de 24 => 2 casiers
  let lots = Math.ceil(manque / taille);

  // Sécurité : un produit à commander a toujours au moins 1 à commander
  // (ex. : stock idéal mal réglé, plus petit que le seuil)
  if (lots < 1) {
    lots = 1;
  }
  return lots;
}

// Le texte de la suggestion : "2 cartons", "1 casier" ou "3 bouteilles"
function texteSuggestion(produit) {
  const lots = quantiteSuggeree(produit);
  if (estParLot(produit)) {
    return lots + " " + nomDuLot(produit, lots);
  }
  return lots + (lots === 1 ? " bouteille" : " bouteilles");
}

// 4 QUATER. LES PRIX
// Écrire un montant à la belge : 1234.5 => "1 234,50 €"
function enEuros(montant) {
  return montant.toLocaleString("fr-BE", { style: "currency", currency: "EUR" });
}

// La valeur d'un produit en stock : quantité x prix d'une bouteille (0 si pas de prix)
function valeurDuProduit(produit) {
  return produit.quantite * (produit.prixAchat || 0);
}

// 4 BIS. NOTER UN MOUVEMENT DANS L'HISTORIQUE
// On donne : le nom du produit, le type, la quantité AVANT et la quantité APRÈS.
// "motif" (facultatif) : la raison d'une perte ("Casse", "Périmé ou abîmé"...)
function noterMouvement(nomProduit, type, avant, apres, motif) {
  const ecart = apres - avant;
  if (ecart === 0) {
    return; // rien n'a bougé : on ne note rien
  }

  const maintenant = new Date();
  const dernier = mouvements[0];   // le plus récent est toujours en première position

  // Regroupement : même produit, il y a moins de 2 minutes, et ni l'un ni l'autre n'est un inventaire
  // => on additionne sur la même ligne.
  // - 5 clics sur − = une seule ligne "Vente −5" ;
  // - un + par erreur corrigé tout de suite par un − = rien (ce n'était ni une livraison, ni une vente).
  // (version 3.0 : seules les ventes et livraisons se regroupent ; une perte reste toujours sur sa ligne)
  const typesRegroupables = ["Livraison", "Vente"];
  const regroupable = dernier && typesRegroupables.includes(type) && typesRegroupables.includes(dernier.type) &&
    dernier.produit === nomProduit;
  if (regroupable) {
    const ecoule = maintenant - new Date(dernier.date);   // en millisecondes
    if (ecoule < 2 * 60 * 1000) {
      dernier.ecart = dernier.ecart + ecart;
      dernier.apres = apres;
      dernier.date = maintenant.toISOString();
      if (dernier.ecart === 0) {
        mouvements.shift();   // + puis − = rien ne s'est passé : on retire la ligne
      } else {
        // Le total décide du type : positif = livraison, négatif = vente
        dernier.type = dernier.ecart > 0 ? "Livraison" : "Vente";
      }
      return;
    }
  }

  // Sinon : nouvelle ligne, ajoutée AU DÉBUT de la liste (unshift)
  const ligne = {
    date: maintenant.toISOString(),
    produit: nomProduit,
    type: type,
    ecart: ecart,
    apres: apres
  };
  if (motif) {
    ligne.motif = motif;
  }
  mouvements.unshift(ligne);

  // On garde au maximum MAX_MOUVEMENTS lignes
  if (mouvements.length > MAX_MOUVEMENTS) {
    mouvements.length = MAX_MOUVEMENTS;
  }
}

// 5. FONCTION QUI FABRIQUE LE HTML D'UNE FICHE
// "index" = la position du produit dans la liste "produits" (utile pour les boutons)
function creerFiche(produit, index) {
  let classeQuantite = "quantite-champ";
  if (produit.quantite === 0) {
    classeQuantite = "quantite-champ quantite-vide";
  }

  // À commander : bande orange sur la fiche et petite étiquette à côté de la catégorie
  let classeFiche = "fiche";
  let badge = "";
  if (estACommander(produit)) {
    classeFiche = "fiche a-commander";
    badge = `<span class="badge-commander">À commander</span>`;
  }

  // Sous le nom : la contenance, le seuil s'il y en a un, et le prix s'il est connu
  // (contenance à 0 = pas encore renseignée)
  let details = produit.contenance ? produit.contenance + " cl" : "contenance ?";
  if (produit.seuil) {
    details = details + " · seuil : " + texteSeuil(produit);
  }
  if (produit.stockIdeal) {
    details = details + " · idéal : " + texteIdeal(produit);
  }
  if (produit.prixAchat) {
    // "reserve" : le prix n'est visible qu'en mode responsable
    details = details + `<span class="prix-fiche reserve"> · ${enEuros(produit.prixAchat)}</span>`;
  }

  // Le bouton vert : seulement si le produit a un nombre de bouteilles
  let partieCasier = "";
  if (estParLot(produit)) {
    // Casier ou carton : "+1 casier" et l'étiquette "2 casiers + 5 bouteilles"
    partieCasier = `
      <button class="bouton-casier" data-action="casier" data-index="${index}">+1 ${nomDuLot(produit, 1)}</button>
      <span class="detail-casiers">${texteEnLots(produit)}</span>
    `;
  } else if (produit.parCasier) {
    // À la bouteille, avec un nombre habituel : "+6 bouteilles"
    partieCasier = `
      <button class="bouton-casier" data-action="casier" data-index="${index}">+${produit.parCasier} ${nomDuLot(produit, produit.parCasier)}</button>
    `;
  }

  // Les liens "Modifier" et "Supprimer"
  // Le bouton "Supprimer" : s'il attend une confirmation, il change de texte et devient rouge
  let boutonSupprimer = `<button class="bouton-supprimer" data-action="supprimer" data-index="${index}">Supprimer</button>`;
  if (index === indexASupprimer) {
    boutonSupprimer = `<button class="bouton-supprimer a-confirmer" data-action="supprimer" data-index="${index}">Confirmer la suppression ?</button>`;
  }

  return `
    <div class="${classeFiche}">
      <div>
        <span class="categorie">${produit.categorie}</span>${badge}
        <p class="fiche-nom">${produit.nom}</p>
        <p class="fiche-details">${details}</p>
        <div class="liens-fiche reserve">
          <button class="bouton-modifier" data-action="modifier" data-index="${index}">Modifier</button>
          ${boutonSupprimer}
        </div>
      </div>
      <div class="colonne-quantite">
        <div class="zone-quantite">
          <button class="bouton-rond bouton-moins" data-action="moins" data-index="${index}">−</button>
          <input type="number" class="${classeQuantite}" min="0" value="${produit.quantite}" data-index="${index}">
          <button class="bouton-rond" data-action="plus" data-index="${index}">+</button>
        </div>
        ${partieCasier}
      </div>
    </div>
  `;
}

// 6. LA FONCTION QUI (RE)DESSINE LA LISTE DU STOCK, GROUPÉE PAR FOURNISSEUR
// Si "fournisseurAffiche" contient un nom, on n'affiche que ce fournisseur.
// C'est aussi LA fonction appelée après chaque changement : elle enregistre et met tout à jour.
function afficherProduits() {
  enregistrerTout();

  zoneListe.innerHTML = "";
  let nombreAffiches = 0;

  // Pour chaque fournisseur, dans l'ordre...
  fournisseurs.forEach(function (fournisseur) {

    // Page d'un seul fournisseur : on saute les autres
    if (fournisseurAffiche !== null && fournisseur.nom !== fournisseurAffiche) {
      return;
    }

    // ... on rassemble SES produits (en gardant leur position dans la liste)
    const produitsDuGroupe = [];
    // (et seulement ceux qui correspondent à la recherche, s'il y en a une)
    produits.forEach(function (produit, index) {
      if (produit.fournisseur === fournisseur.nom && correspondRecherche(produit)) {
        produitsDuGroupe.push({ produit: produit, index: index });
      }
    });

    // Aucun produit chez ce fournisseur : on ne l'affiche pas
    if (produitsDuGroupe.length === 0) {
      return;
    }
    nombreAffiches = nombreAffiches + produitsDuGroupe.length;

    // On trie le groupe par ordre alphabétique (A → Z)
    produitsDuGroupe.sort(function (a, b) {
      return a.produit.nom.localeCompare(b.produit.nom, "fr");
    });

    // Le titre du groupe
    let html = `
      <section class="groupe">
        <div class="groupe-titre">
          <h3>${fournisseur.titre}</h3>
          <p>${texteJours(fournisseur)}</p>
        </div>
    `;

    // Les fiches du groupe
    produitsDuGroupe.forEach(function (element) {
      html += creerFiche(element.produit, element.index);
    });

    html += `</section>`;
    zoneListe.innerHTML += html;
  });

  zoneCompteur.textContent = nombreAffiches + " produit(s)";
  if (nombreAffiches === 0) {
    if (texteRecherche !== "") {
      zoneListe.innerHTML = `<p class="page-vide">Aucun produit ne correspond à « ${champRecherche.value.trim()} ».</p>`;
    } else {
      zoneListe.innerHTML = `<p class="page-vide">Aucun produit chez ce fournisseur pour l'instant.</p>`;
    }
  }

  // Tout le reste dépend aussi des produits et des mouvements : on le met à jour
  afficherHistorique();
  afficherAccueil();
  afficherCommandesDuJour();
  afficherACommander();
  afficherRecaps();
  construireMenuFournisseurs();
}

// 6 SEXIES. LA PAGE "À COMMANDER", REGROUPÉE PAR FOURNISSEUR
function afficherACommander() {
  let html = "";
  let total = 0;

  fournisseurs.forEach(function (fournisseur, position) {
    // Les produits de ce fournisseur qui sont à commander, triés A → Z
    const aCommander = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom && estACommander(produit);
    });
    if (aCommander.length === 0) {
      return;
    }
    aCommander.sort(function (a, b) {
      return a.nom.localeCompare(b.nom, "fr");
    });
    total = total + aCommander.length;

    // L'"id" permet au bouton "Préparer" de l'accueil de faire défiler la page jusqu'ici
    html += `
      <section class="groupe" id="commande-fournisseur-${position}">
        <div class="groupe-titre">
          <h3>${fournisseur.titre}</h3>
          <p>${texteJours(fournisseur)}</p>
        </div>
    `;
    aCommander.forEach(function (produit) {
      // Le stock restant : en lots pour les casiers et cartons, sinon en bouteilles
      const reste = estParLot(produit) ? texteEnLots(produit) : produit.quantite;
      const partieSeuil = produit.seuil ? " / seuil " + texteSeuil(produit) : "";
      html += `
        <div class="ligne-commande">
          <span class="nom">${produit.nom}</span>
          <span class="droite">
            <span class="etat">reste ${reste}${partieSeuil}</span>
            <span class="suggestion">Commander ${texteSuggestion(produit)}</span>
          </span>
        </div>
      `;
    });
    // Les boutons pour copier ou envoyer la commande de CE fournisseur (version 3.0)
    html += boutonsEnvoi(fournisseur);
    html += `</section>`;
  });

  if (total === 0) {
    html = `<p class="page-vide">Rien à commander pour l'instant.</p>`;
  }
  listeCommander.innerHTML = html;

  // La pastille orange dans le menu (vide = cachée)
  nombreCommander.textContent = total > 0 ? total : "";
}

// 6 OCTIES BIS. ENVOYER LA COMMANDE (version 3.0)
// Avec le téléphone ou l'e-mail du fournisseur (Réglages > Fournisseurs), la commande part en un clic
// par WhatsApp, SMS ou e-mail. L'appli retient qu'elle est partie : l'accueil affiche alors
// "Commandé, en attente de livraison", jusqu'à ce que la livraison soit enregistrée.

// Un numéro pour WhatsApp : seulement des chiffres, avec l'indicatif du pays.
// "0470 12 34 56" (Belgique) => "32470123456" ; "+32 470..." => "32470..." ; "0032 470..." => "32470..."
function numeroWhatsApp(telephone) {
  let chiffres = telephone.replace(/[^0-9+]/g, "");
  if (chiffres.startsWith("+")) {
    return chiffres.slice(1);
  }
  if (chiffres.startsWith("00")) {
    return chiffres.slice(2);
  }
  if (chiffres.startsWith("0")) {
    return "32" + chiffres.slice(1);   // 32 = l'indicatif de la Belgique
  }
  return chiffres;
}

// L'appli est-elle ouverte dans Claude (la version téléphone) ? Là, les liens "mailto:" et "sms:"
// sont bloqués ("impossible d'ouvrir ce lien ici") : seuls les liens internet (https) s'ouvrent.
// (version 3.0.1)
function estDansClaude() {
  return Boolean(window.claude && typeof window.claude.use === "function");
}

function boutonsEnvoi(fournisseur) {
  const texte = encodeURIComponent(texteCommande(fournisseur.nom));   // encodeURIComponent : le texte devient utilisable dans un lien
  const sujet = encodeURIComponent(sujetCommande());
  const texteEmail = texteEncodePourEmail(texteCommande(fournisseur.nom));
  const dansClaude = estDansClaude();
  let html = `<div class="boutons-envoi">`;
  html += `<button type="button" class="bouton-copier" data-copier="${fournisseur.nom}">Copier</button>`;
  if (fournisseur.telephone) {
    // WhatsApp passe par un lien internet (https) : il s'ouvre partout
    html += `<a class="bouton-lien" target="_blank" rel="noopener" data-envoi="${fournisseur.nom}"
      href="https://wa.me/${numeroWhatsApp(fournisseur.telephone)}?text=${texte}">WhatsApp</a>`;
    if (dansClaude) {
      // Dans Claude, "sms:" est bloqué : on copie la commande et on explique quoi faire
      html += `<button type="button" class="bouton-lien" data-copie-sms="${fournisseur.nom}">SMS</button>`;
    } else {
      html += `<a class="bouton-lien" data-envoi="${fournisseur.nom}"
        href="sms:${fournisseur.telephone.replace(/[^0-9+]/g, "")}?&body=${texte}">SMS</a>`;
    }
  }
  if (fournisseur.email) {
    if (dansClaude) {
      // Dans Claude, "mailto:" (et le lien de l'appli Gmail) sont bloqués : on copie la commande,
      // et le message rappelle l'adresse (version 3.0.2 : le bouton "Gmail" est retiré, le site Gmail
      // sur téléphone ignorait le texte de la commande)
      html += `<button type="button" class="bouton-lien" data-copie-email="${fournisseur.nom}">E-mail</button>`;
    } else {
      html += `<a class="bouton-lien" data-envoi="${fournisseur.nom}"
        href="mailto:${fournisseur.email}?subject=${sujet}&body=${texteEmail}">E-mail</a>`;
    }
  }
  html += `</div>`;

  const envoi = commandeEnAttente(fournisseur.nom);
  if (envoi) {
    html += `<p class="info-envoi">Commande envoyée le ${texteDateCourte(envoi)}.
      <button type="button" class="lien-discret" data-effacer-envoi="${fournisseur.nom}">Pas encore commandé ?</button></p>`;
  } else if (!fournisseur.telephone && !fournisseur.email) {
    html += `<p class="aide reserve">Ajoute le téléphone ou l'e-mail de ${fournisseur.titre} dans Réglages > Fournisseurs
      pour envoyer la commande en un clic.</p>`;
  }
  return html;
}

// 6 OCTIES. COPIER LA COMMANDE D'UN FOURNISSEUR
// Fabrique le texte de la commande, par exemple :
// "Commande Avina :
//  - 2 cartons Vin du patron rouge
//  - 1 bouteille Grappa Miele - Mazzetti"
function texteCommande(nomFournisseur) {
  const aCommander = produits.filter(function (produit) {
    return produit.fournisseur === nomFournisseur && estACommander(produit);
  });
  aCommander.sort(function (a, b) {
    return a.nom.localeCompare(b.nom, "fr");
  });

  // Version 3.2 : un vrai message, poli et lisible, avec le nom de l'établissement
  // (réglé dans Réglages > Apparence > « Nom affiché en haut de l'écran »).
  // Une ligne par produit : "• 1 carton — Bardolino - Aldo Adami"
  const lignes = aCommander.map(function (produit) {
    return "• " + texteSuggestion(produit) + " — " + produit.nom;
  });
  const etablissement = nomEtablissementPourMessage();
  return "Bonjour,\n\n" +
    "Voici la commande " + (etablissement ? "pour " + etablissement : "de notre établissement") + " :\n\n" +
    lignes.join("\n") + "\n\n" +
    "Merci d'avance et bonne journée !" +
    signatureCommande();
}

// Version 3.3 : la signature en bas de la commande, avec les coordonnées remplies dans Réglages.
// Exemple :
//   Natalia Tella
//   Rue ..., 4130 Esneux
//   Tél. : 04 ...
//   TVA : BE ...
// Les lignes vides sont simplement oubliées. Rien de rempli = pas de signature.
function signatureCommande() {
  // Signature coupée dans Réglages : le message s'arrête à "Merci d'avance et bonne journée !"
  if (!apparence.signatureActive) {
    return "";
  }
  const lignes = [];
  const etablissement = nomEtablissementPourMessage();
  if (etablissement) {
    lignes.push(etablissement);
  }
  if (apparence.adresse) {
    lignes.push(apparence.adresse);
  }
  if (apparence.telephone) {
    lignes.push("Tél. : " + apparence.telephone);
  }
  if (apparence.emailEtablissement) {
    lignes.push("E-mail : " + apparence.emailEtablissement);
  }
  if (apparence.tva) {
    lignes.push("TVA : " + apparence.tva);
  }
  if (lignes.length === 0) {
    return "";
  }
  // Une ligne vide entre "Merci..." et le nom quand il y a des coordonnées, pour aérer
  const espace = lignes.length > 1 ? "\n\n" : "\n";
  return espace + lignes.join("\n");
}

// Le nom de l'établissement pour les messages (vide si le nom n'a pas été réglé)
function nomEtablissementPourMessage() {
  return apparence.nom && apparence.nom !== NOM_PAR_DEFAUT ? apparence.nom : "";
}

// Le sujet de l'e-mail : "Commande Natalia Tella - 28/12/2026"
function sujetCommande() {
  const etablissement = nomEtablissementPourMessage();
  return "Commande" + (etablissement ? " " + etablissement : "") + " - " + new Date().toLocaleDateString("fr-BE");
}

// Le texte prêt à mettre dans un lien e-mail : les passages à la ligne doivent s'écrire "\r\n"
// (sinon Gmail met tout sur une seule ligne)
function texteEncodePourEmail(texte) {
  return encodeURIComponent(texte.replace(/\r?\n/g, "\r\n"));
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

listeCommander.addEventListener("click", async function (evenement) {
  // Un bouton WhatsApp, SMS ou e-mail : le lien s'ouvre normalement, et on note la commande comme envoyée
  const lienEnvoi = evenement.target.closest("[data-envoi]");
  if (lienEnvoi) {
    noterCommandeEnvoyee(lienEnvoi.dataset.envoi);
    setTimeout(afficherProduits, 300);   // on redessine juste après l'ouverture du lien
    return;
  }
  // "Pas encore commandé ?" : on efface la mention "commande envoyée"
  const effacer = evenement.target.closest("[data-effacer-envoi]");
  if (effacer) {
    delete commandesEnvoyees[effacer.dataset.effacerEnvoi];
    enregistrerCommandesEnvoyees();
    afficherProduits();
    return;
  }
  // Dans Claude : "E-mail" et "SMS" copient la commande (et l'adresse), puis on explique quoi faire
  const copieEmail = evenement.target.closest("[data-copie-email]");
  const copieSms = evenement.target.closest("[data-copie-sms]");
  if (copieEmail || copieSms) {
    const nom = (copieEmail || copieSms).dataset[copieEmail ? "copieEmail" : "copieSms"];
    const f = fournisseurs.find(function (x) { return x.nom === nom; });
    const reussiCopie = await copierTexte(texteCommande(nom));
    if (reussiCopie) {
      noterCommandeEnvoyee(nom);
      messageCommande.textContent = copieEmail
        ? "Commande copiée. Ouvre l'appli Gmail, touche « Nouveau message », écris à " + f.email + " et colle la commande."
        : "Commande copiée. Ouvre Messages, écris au " + f.telephone + " et colle la commande.";
      window.scrollTo(0, 0);   // le message est en haut de la page
      setTimeout(afficherProduits, 1500);
    } else {
      messageCommande.textContent = "La copie automatique ne marche pas ici : utilise « Copier ».";
    }
    return;
  }
  const bouton = evenement.target.closest("[data-copier]");
  if (!bouton) {
    return;
  }
  const texte = texteCommande(bouton.dataset.copier);
  const reussi = await copierTexte(texte);

  // On enlève un éventuel ancien texte affiché
  document.querySelectorAll(".texte-commande").forEach(function (ancien) {
    ancien.remove();
  });

  if (reussi) {
    noterCommandeEnvoyee(bouton.dataset.copier);   // copiée = sur le point d'être envoyée
    messageCommande.textContent = "Commande " + bouton.dataset.copier +
      " copiée : colle-la dans WhatsApp, un SMS ou un e-mail.";
    // Le bouton confirme aussi pendant 2 secondes (le message du haut n'est pas visible si on a défilé)
    const texteNormal = bouton.textContent;
    bouton.textContent = "Copiée !";
    setTimeout(function () {
      bouton.textContent = texteNormal;
      afficherProduits();   // affiche "Commande envoyée le..." sous les boutons
    }, 1500);
  } else {
    // La copie est bloquée : on affiche le texte sous le bouton, pour le copier à la main
    messageCommande.textContent = "La copie automatique ne marche pas ici : sélectionne le texte ci-dessous et copie-le.";
    const zone = document.createElement("textarea");
    zone.className = "texte-commande";
    zone.value = texte;
    zone.readOnly = true;   // on peut le sélectionner, mais pas le modifier
    bouton.after(zone);
    zone.select();
  }
});

// 6 NOVIES. LE MODE INVENTAIRE
// On compte tout, puis on valide d'un coup : chaque écart devient une ligne "Inventaire" dans l'historique.

// Garder les comptages dans l'appareil (pour ne rien perdre si le téléphone se verrouille)
function enregistrerComptages() {
  try {
    localStorage.setItem(CLE_INVENTAIRE, JSON.stringify(comptages));
  } catch (erreur) {
    console.log("Impossible d'enregistrer l'inventaire :", erreur);
  }
}

// Le total compté pour un produit, en bouteilles (ou null s'il n'a pas encore été compté)
function totalCompte(produit) {
  const comptage = comptages[produit.nom];
  if (!comptage || (comptage.lots === "" && comptage.bouteilles === "")) {
    return null;
  }
  let total = Number(comptage.bouteilles) || 0;   // "|| 0" : case vide = 0
  if (estParLot(produit)) {
    total = total + (Number(comptage.lots) || 0) * produit.parCasier;   // 2 casiers de 24 + 5 = 53
  }
  return Math.max(0, Math.floor(total));
}

// L'écart entre le comptage et l'appli : { texte: "+2", classe: "ecart-plus" }
function ecartInventaire(produit) {
  const total = totalCompte(produit);
  if (total === null) {
    return { texte: "", classe: "" };
  }
  const ecart = total - produit.quantite;
  if (ecart === 0) {
    return { texte: "OK", classe: "ecart-ok" };
  }
  if (ecart > 0) {
    return { texte: "+" + ecart, classe: "ecart-plus" };
  }
  return { texte: "−" + Math.abs(ecart), classe: "ecart-moins" };
}

// Le HTML d'une ligne d'inventaire
function ligneInventaire(produit, index) {
  const comptage = comptages[produit.nom] || { lots: "", bouteilles: "" };
  const ecart = ecartInventaire(produit);
  const stockAppli = estParLot(produit) ? texteEnLots(produit) : produit.quantite + " bout.";

  // inputmode="numeric" : l'iPhone affiche directement le clavier des chiffres
  let cases = "";
  if (estParLot(produit)) {
    cases = `
      <input type="number" inputmode="numeric" min="0" class="case-inventaire" data-index="${index}" data-champ="lots"
        value="${comptage.lots}" placeholder="${nomDuLot(produit, 2)}">
    `;
  }
  cases += `
    <input type="number" inputmode="numeric" min="0" class="case-inventaire" data-index="${index}" data-champ="bouteilles"
      value="${comptage.bouteilles}" placeholder="bout.">
  `;

  return `
    <div class="ligne-inventaire ${totalCompte(produit) === null ? "" : "compte"}" id="ligne-inventaire-${index}">
      <div class="infos-inventaire">
        <span class="nom">${produit.nom}</span>
        <span class="stock-appli">appli : ${stockAppli}</span>
      </div>
      <div class="cases-inventaire">${cases}</div>
      <span class="ecart ${ecart.classe}" id="ecart-inventaire-${index}">${ecart.texte}</span>
    </div>
  `;
}

// "34 / 92 produits comptés · 5 écart(s)"
function afficherAvancement() {
  let comptes = 0;
  let ecarts = 0;
  produits.forEach(function (produit) {
    const total = totalCompte(produit);
    if (total !== null) {
      comptes = comptes + 1;
      if (total !== produit.quantite) {
        ecarts = ecarts + 1;
      }
    }
  });
  avancementInventaire.textContent = comptes + " / " + produits.length + " produits comptés · " + ecarts + " écart(s)";
}

// Dessiner toute la page inventaire
function afficherInventaire() {
  // La liste des fournisseurs dans le filtre (on garde le choix en cours)
  const choix = filtreInventaire.value;
  let options = `<option value="">Tous les fournisseurs</option>`;
  fournisseurs.forEach(function (fournisseur) {
    const nombre = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom;
    }).length;
    if (nombre > 0) {
      options += `<option value="${fournisseur.nom}">${fournisseur.nom} (${nombre})</option>`;
    }
  });
  filtreInventaire.innerHTML = options;
  filtreInventaire.value = choix;

  // Les produits, groupés par fournisseur et triés A → Z
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    if (filtreInventaire.value !== "" && fournisseur.nom !== filtreInventaire.value) {
      return;
    }
    const duGroupe = [];
    produits.forEach(function (produit, index) {
      if (produit.fournisseur === fournisseur.nom) {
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
      html += ligneInventaire(element.produit, element.index);
    });
    html += `</section>`;
  });
  listeInventaire.innerHTML = html;
  afficherAvancement();
}

filtreInventaire.addEventListener("change", afficherInventaire);

// Quand on tape dans une case : on retient le comptage, et on met à jour l'écart de CETTE ligne seulement
// (on ne redessine pas toute la page, sinon le clavier se fermerait à chaque chiffre)
listeInventaire.addEventListener("input", function (evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("case-inventaire")) {
    return;
  }
  const index = Number(champ.dataset.index);
  const produit = produits[index];

  const comptage = comptages[produit.nom] || { lots: "", bouteilles: "" };
  comptage[champ.dataset.champ] = champ.value;   // "lots" ou "bouteilles"
  if (comptage.lots === "" && comptage.bouteilles === "") {
    delete comptages[produit.nom];   // les deux cases vides : le produit n'est plus compté
  } else {
    comptages[produit.nom] = comptage;
  }
  enregistrerComptages();

  const ecart = ecartInventaire(produit);
  const zoneEcart = document.getElementById("ecart-inventaire-" + index);
  zoneEcart.textContent = ecart.texte;
  zoneEcart.className = "ecart " + ecart.classe;
  document.getElementById("ligne-inventaire-" + index).classList.toggle("compte", totalCompte(produit) !== null);
  afficherAvancement();
});

// Valider l'inventaire (en deux clics)
let attenteValidation = false;
let minuteurValidation = null;

boutonValiderInventaire.addEventListener("click", function () {
  const aValider = produits.filter(function (produit) {
    return totalCompte(produit) !== null;
  });
  if (aValider.length === 0) {
    messageInventaire.textContent = "Aucun produit compté pour l'instant.";
    return;
  }

  if (!attenteValidation) {
    // 1er clic : on demande confirmation
    attenteValidation = true;
    boutonValiderInventaire.textContent = "Sûr ? " + aValider.length + " produit(s) mis à jour. Cliquer encore pour valider";
    boutonValiderInventaire.classList.add("a-confirmer");
    minuteurValidation = setTimeout(function () {
      attenteValidation = false;
      boutonValiderInventaire.textContent = "Valider l'inventaire";
      boutonValiderInventaire.classList.remove("a-confirmer");
    }, 5000);
    return;
  }

  // 2e clic : on applique chaque comptage
  clearTimeout(minuteurValidation);
  attenteValidation = false;
  boutonValiderInventaire.textContent = "Valider l'inventaire";
  boutonValiderInventaire.classList.remove("a-confirmer");

  let ecarts = 0;
  aValider.forEach(function (produit) {
    const total = totalCompte(produit);
    if (total !== produit.quantite) {
      ecarts = ecarts + 1;
      const avant = produit.quantite;
      produit.quantite = total;
      noterMouvement(produit.nom, "Inventaire", avant, total);
    }
  });

  // L'inventaire est terminé : on vide les comptages
  comptages = {};
  enregistrerComptages();
  afficherProduits();
  afficherInventaire();
  messageInventaire.textContent = "Inventaire validé : " + aValider.length + " produit(s) compté(s), " +
    ecarts + " corrigé(s).";
});

// Effacer tous les comptages sans rien valider (en deux clics)
let attenteEffacerInventaire = false;
let minuteurEffacerInventaire = null;

boutonEffacerInventaire.addEventListener("click", function () {
  if (!attenteEffacerInventaire) {
    attenteEffacerInventaire = true;
    boutonEffacerInventaire.textContent = "Sûr ? Cliquer encore pour tout effacer";
    boutonEffacerInventaire.classList.add("a-confirmer");
    minuteurEffacerInventaire = setTimeout(function () {
      attenteEffacerInventaire = false;
      boutonEffacerInventaire.textContent = "Effacer les comptages";
      boutonEffacerInventaire.classList.remove("a-confirmer");
    }, 5000);
    return;
  }
  clearTimeout(minuteurEffacerInventaire);
  attenteEffacerInventaire = false;
  boutonEffacerInventaire.textContent = "Effacer les comptages";
  boutonEffacerInventaire.classList.remove("a-confirmer");

  comptages = {};
  enregistrerComptages();
  afficherInventaire();
  messageInventaire.textContent = "Comptages effacés : le stock n'a pas changé.";
});

