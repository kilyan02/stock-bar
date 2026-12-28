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
  const sujet = encodeURIComponent("Commande " + apparence.nom);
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
        href="mailto:${fournisseur.email}?subject=${sujet}&body=${texte}">E-mail</a>`;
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

  const lignes = aCommander.map(function (produit) {
    return "- " + texteSuggestion(produit) + " " + produit.nom;
  });
  return "Commande " + nomFournisseur + " :\n" + lignes.join("\n");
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

  // Les produits, groupés par fournisseur et triés A → Z
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    if (filtreReglage.value !== "" && fournisseur.nom !== filtreReglage.value) {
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
      html += ligneReglage(element.produit, element.index);
    });
    html += `</section>`;
  });
  listeReglage.innerHTML = html;
  afficherEtatReglage();
}

filtreReglage.addEventListener("change", afficherReglage);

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
    nom: NOM_PAR_DEFAUT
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
});

// Revenir au style d'origine (le nom affiché est gardé)
document.getElementById("bouton-apparence-defaut").addEventListener("click", function () {
  const nom = apparence.nom;
  apparence = nettoyerApparence({ nom: nom });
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

  // 3. SANS JOUR FIXE : seulement les fournisseurs qui ont quelque chose à commander
  let htmlSansJour = "";
  fournisseurs.forEach(function (fournisseur, position) {
    if (fournisseur.jours.length === 0 && produitsACommander(fournisseur.nom).length > 0) {
      htmlSansJour += ligneFournisseurDuJour(fournisseur, position, false);
    }
  });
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

// 6 DUODEVICIES. LES FOURNISSEURS DANS LES RÉGLAGES (version 3.0)
// Le nom affiché, les jours de commande, le téléphone et l'e-mail de chaque fournisseur ;
// on peut aussi en ajouter un, ou supprimer un fournisseur qui n'a plus aucun produit.

// La liste des fournisseurs dans le formulaire "Ajouter un produit"
function remplirSelectFournisseurs() {
  const choix = champFournisseur.value;
  champFournisseur.innerHTML = `<option value="">-- Choisir --</option>` + fournisseurs.map(function (f) {
    return `<option value="${f.nom}">${f.titre}</option>`;
  }).join("");
  champFournisseur.value = choix;
}

// Pour mettre un texte tapé par l'utilisateur dans du HTML sans risque (ex. : un guillemet dans un nom)
function proteger(texte) {
  return String(texte).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function afficherReglageFournisseurs() {
  const ordreJours = [1, 2, 3, 4, 5, 6, 0];   // du lundi au dimanche
  const lettres = { 1: "Lu", 2: "Ma", 3: "Me", 4: "Je", 5: "Ve", 6: "Sa", 0: "Di" };
  let html = "";
  fournisseurs.forEach(function (f, index) {
    if (f.nom === NOM_A_DEFINIR) {
      return;   // "À définir" n'est pas un vrai fournisseur : rien à régler
    }
    const nbProduits = produits.filter(function (p) { return p.fournisseur === f.nom; }).length;
    const jours = ordreJours.map(function (j) {
      return `<label class="case-jour"><input type="checkbox" class="champ-fournisseur-reglage" data-index="${index}"
        data-jour="${j}" ${f.jours.includes(j) ? "checked" : ""}>${lettres[j]}</label>`;
    }).join("");
    const suppression = nbProduits === 0
      ? `<button type="button" class="bouton-supprimer" data-supprimer-fournisseur="${index}">Supprimer ce fournisseur</button>`
      : "";
    html += `
      <div class="fiche-fournisseur">
        <div class="entete-reglage">
          <span class="nom">${proteger(f.nom)}</span>
          <span class="aide">${nbProduits} produit(s)</span>
        </div>
        <label for="titre-fournisseur-${index}">Nom affiché</label>
        <input type="text" id="titre-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
          data-champ="titre" value="${proteger(f.titre)}" maxlength="50">
        <label>Jours de commande</label>
        <div class="jours-commande">${jours}</div>
        <div class="grille-couleurs">
          <div>
            <label for="tel-fournisseur-${index}">Téléphone</label>
            <input type="tel" id="tel-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
              data-champ="telephone" value="${proteger(f.telephone)}" placeholder="0470 12 34 56">
          </div>
          <div>
            <label for="email-fournisseur-${index}">E-mail</label>
            <input type="email" id="email-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
              data-champ="email" value="${proteger(f.email)}" placeholder="commandes@...">
          </div>
        </div>
        ${suppression}
      </div>
    `;
  });
  listeFournisseursReglage.innerHTML = html;
}

// Chaque changement est enregistré tout de suite (comme l'apparence)
function changementFournisseur(evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("champ-fournisseur-reglage")) {
    return;
  }
  const f = fournisseurs[Number(champ.dataset.index)];
  if (champ.dataset.jour !== undefined) {
    const jour = Number(champ.dataset.jour);
    f.jours = f.jours.filter(function (j) { return j !== jour; });
    if (champ.checked) {
      f.jours.push(jour);
    }
  } else {
    const valeur = champ.value.trim();
    f[champ.dataset.champ] = champ.dataset.champ === "titre" ? (valeur || f.nom) : valeur;
  }
  enregistrerFournisseurs();
  afficherProduits();   // l'accueil, le menu et les listes suivent tout de suite
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Enregistré.";
}

listeFournisseursReglage.addEventListener("input", changementFournisseur);
listeFournisseursReglage.addEventListener("change", changementFournisseur);

// Supprimer un fournisseur sans produit (en deux clics)
let indexFournisseurASupprimer = null;
listeFournisseursReglage.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-supprimer-fournisseur]");
  if (!bouton) {
    return;
  }
  const index = Number(bouton.dataset.supprimerFournisseur);
  if (indexFournisseurASupprimer !== index) {
    indexFournisseurASupprimer = index;
    bouton.textContent = "Confirmer la suppression ?";
    bouton.classList.add("a-confirmer");
    setTimeout(function () {
      indexFournisseurASupprimer = null;
      afficherReglageFournisseurs();
    }, 5000);
    return;
  }
  const nom = fournisseurs[index].nom;
  fournisseurs.splice(index, 1);
  indexFournisseurASupprimer = null;
  delete commandesEnvoyees[nom];
  enregistrerCommandesEnvoyees();
  enregistrerFournisseurs();
  remplirSelectFournisseurs();
  afficherReglageFournisseurs();
  afficherProduits();
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Fournisseur « " + nom + " » supprimé.";
});

// Ajouter un fournisseur
document.getElementById("bouton-ajouter-fournisseur").addEventListener("click", function () {
  const nom = champNouveauFournisseur.value.trim();
  messageFournisseurs.className = "erreur";
  if (nom === "") {
    messageFournisseurs.textContent = "Tape d'abord le nom du fournisseur.";
    return;
  }
  if (/["<>]/.test(nom)) {
    messageFournisseurs.textContent = "Le nom ne peut pas contenir de guillemets ni les signes < et >.";
    return;
  }
  const existe = fournisseurs.some(function (f) { return normaliser(f.nom) === normaliser(nom); });
  if (existe) {
    messageFournisseurs.textContent = "Ce fournisseur existe déjà.";
    return;
  }
  // On l'ajoute juste avant "À définir" (qui reste toujours en dernier)
  fournisseurs.splice(fournisseurs.length - 1, 0, { nom: nom, titre: nom, jours: [], telephone: "", email: "" });
  champNouveauFournisseur.value = "";
  enregistrerFournisseurs();
  remplirSelectFournisseurs();
  afficherReglageFournisseurs();
  afficherProduits();
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Fournisseur « " + nom + " » ajouté : règle ses jours de commande et ses coordonnées ci-dessus.";
});

// 6 TER. L'HISTORIQUE
// Le HTML d'une ligne de mouvement (utilisé dans l'historique ET sur l'accueil)
function ligneMouvement(mouvement) {
  const date = new Date(mouvement.date);
  const jour = date.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" });
  const heure = date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });

  // Le signe : "+3" ou "−2" (on met un vrai signe moins, plus lisible)
  let texteEcart = "";
  if (mouvement.ecart > 0) {
    texteEcart = "+" + mouvement.ecart;
  } else if (mouvement.ecart < 0) {
    texteEcart = "−" + Math.abs(mouvement.ecart);
  }

  let texteReste = "reste " + mouvement.apres;
  if (mouvement.apres === null) {
    texteReste = "";   // cas de la remise à zéro générale
  }

  // La classe sert à colorer l'étiquette du type (voir style.css)
  return `
    <div class="ligne-historique">
      <span class="hist-date">${jour} ${heure}</span>
      <span class="hist-produit">${mouvement.produit}</span>
      <span class="type-mouvement type-${mouvement.type.toLowerCase()}">${mouvement.type}</span>
      ${mouvement.motif ? `<span class="hist-motif">${mouvement.motif}</span>` : ""}
      <span class="hist-ecart">${texteEcart}</span>
      <span class="hist-reste">${texteReste}</span>
    </div>
  `;
}

// La page Historique : les 50 derniers mouvements, filtrés par type
function afficherHistorique() {
  const typeChoisi = filtreHistorique.value;   // "Tous", "Livraison", "Vente", "Perte" ou "Inventaire"

  // filter garde seulement les mouvements qui correspondent au filtre
  const aAfficher = mouvements.filter(function (mouvement) {
    return typeChoisi === "Tous" || mouvement.type === typeChoisi;
  });

  if (aAfficher.length === 0) {
    listeHistorique.innerHTML = `<p class="aide">Aucun mouvement pour l'instant.</p>`;
    infoHistorique.textContent = "";
    return;
  }

  // slice(0, 50) = les 50 premiers (donc les 50 plus récents) ; map transforme chacun en HTML
  listeHistorique.innerHTML = aAfficher.slice(0, 50).map(ligneMouvement).join("");
  infoHistorique.textContent = aAfficher.length > 50
    ? "50 derniers affichés sur " + aAfficher.length + "."
    : aAfficher.length + " mouvement(s).";
}

filtreHistorique.addEventListener("change", afficherHistorique);

// 6 QUATER. L'ESPACE RESPONSABLE (valeur du stock, ventes, derniers mouvements)
// (jusqu'à la version 2.7, tout ça était sur l'accueil ; le rappel de sauvegarde, lui, reste sur l'accueil)
function afficherAccueil() {
  // Le rappel et l'info de sauvegarde
  afficherInfoSauvegarde();

  // LA VALEUR DU STOCK : on additionne la valeur de chaque produit
  let total = 0;
  let sansPrix = 0;   // les produits en stock dont on ne connaît pas le prix
  produits.forEach(function (produit) {
    total = total + valeurDuProduit(produit);
    if (produit.quantite > 0 && !produit.prixAchat) {
      sansPrix = sansPrix + 1;
    }
  });
  valeurTotale.textContent = enEuros(total);
  infoValeur.textContent = sansPrix > 0
    ? sansPrix + " produit(s) en stock sans prix d'achat : la valeur réelle est plus élevée."
    : "Tous les produits en stock ont un prix d'achat.";

  // La valeur par fournisseur (seulement ceux qui ont une valeur)
  let htmlValeurs = "";
  fournisseurs.forEach(function (fournisseur) {
    let valeur = 0;
    produits.forEach(function (produit) {
      if (produit.fournisseur === fournisseur.nom) {
        valeur = valeur + valeurDuProduit(produit);
      }
    });
    if (valeur > 0) {
      htmlValeurs += `<div class="ligne-accueil"><span>${fournisseur.nom}</span><span>${enEuros(valeur)}</span></div>`;
    }
  });
  valeurParFournisseur.innerHTML = htmlValeurs;

  // Chiffre 1 : nombre de produits
  chiffreProduits.textContent = produits.length;

  // Les ventes : on ne garde que les mouvements de type "Vente"
  const maintenant = new Date();
  const debutAujourdhui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const ilYa7Jours = new Date(maintenant - 7 * 24 * 60 * 60 * 1000);

  let ventesAujourdhui = 0;
  let ventes7Jours = 0;
  const ventesParProduit = {};   // ex. : { "Aperol": 5, "Jupiler": 30 }

  mouvements.forEach(function (mouvement) {
    if (mouvement.type !== "Vente") {
      return;
    }
    const date = new Date(mouvement.date);
    const nombre = Math.abs(mouvement.ecart);   // une vente a un écart négatif : on prend le nombre positif

    if (date >= debutAujourdhui) {
      ventesAujourdhui = ventesAujourdhui + nombre;
    }
    if (date >= ilYa7Jours) {
      ventes7Jours = ventes7Jours + nombre;
      ventesParProduit[mouvement.produit] = (ventesParProduit[mouvement.produit] || 0) + nombre;
    }
  });

  // Chiffres 2 et 3
  chiffreVentesJour.textContent = ventesAujourdhui;
  // toFixed(1) = un chiffre après la virgule ; replace met une virgule à la belge
  chiffreMoyenne.textContent = (ventes7Jours / 7).toFixed(1).replace(".", ",");

  // Les 5 plus vendus sur 7 jours
  // Object.entries transforme { "Aperol": 5 } en [ ["Aperol", 5] ], plus facile à trier
  const classement = Object.entries(ventesParProduit).sort(function (a, b) {
    return b[1] - a[1];   // du plus vendu au moins vendu
  });
  if (classement.length === 0) {
    topVentes.innerHTML = `<p class="aide">Pas encore de ventes sur les 7 derniers jours.</p>`;
  } else {
    topVentes.innerHTML = classement.slice(0, 5).map(function (element) {
      return `<div class="ligne-accueil"><span>${element[0]}</span><span>${element[1]} vendu(s)</span></div>`;
    }).join("");
  }

  // Les pertes des 30 derniers jours (version 3.0)
  afficherResumePertes();

  // Les 5 derniers mouvements
  if (mouvements.length === 0) {
    derniersMouvements.innerHTML = `<p class="aide">Aucun mouvement pour l'instant.</p>`;
  } else {
    derniersMouvements.innerHTML = mouvements.slice(0, 5).map(ligneMouvement).join("");
  }
}

// 6 QUINQUIES. LA NAVIGATION : MENU ET PAGES
// Un bouton par fournisseur dans le menu, avec son nombre de produits
function construireMenuFournisseurs() {
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    const nombre = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom;
    }).length;
    if (nombre === 0 && fournisseur.nom === "À définir") {
      return;   // "À définir" n'apparaît que s'il contient des produits
    }
    const estActif = pageActuelle === "stock" && fournisseurAffiche === fournisseur.nom;
    html += `
      <button type="button" class="lien-menu ${estActif ? "actif" : ""}" data-page="stock" data-fournisseur="${fournisseur.nom}">
        <span>${fournisseur.nom}</span><span class="nombre-menu">${nombre}</span>
      </button>
    `;
  });
  menuFournisseurs.innerHTML = html;
}

function ouvrirMenu() {
  menu.classList.add("ouvert");
  fondMenu.classList.remove("cache");
}

function fermerMenu() {
  menu.classList.remove("ouvert");
  fondMenu.classList.add("cache");
}

document.getElementById("bouton-menu").addEventListener("click", ouvrirMenu);
document.getElementById("bouton-fermer-menu").addEventListener("click", fermerMenu);
fondMenu.addEventListener("click", fermerMenu);

// Afficher une page. "fournisseur" ne sert que pour la page stock (null = tout le stock).
function allerA(page, fournisseur) {
  // Si on quitte une modification en cours sans l'enregistrer, on l'annule
  if (indexEnModification !== null) {
    arreterModification();
  }

  // Page réservée au responsable et appli verrouillée : on demande d'abord le code
  if (PAGES_RESERVEES.includes(page) && estVerrouille()) {
    pageApresCode = page;   // après le code, on ira sur la page demandée
    page = "code";
    fournisseur = null;
  }

  pageActuelle = page;
  fournisseurAffiche = fournisseur || null;

  // On cache toutes les pages, puis on montre la bonne
  document.querySelectorAll(".page").forEach(function (section) {
    section.classList.add("cache");
  });
  document.getElementById("page-" + page).classList.remove("cache");

  // Le titre en haut
  const titres = {
    accueil: "Accueil",
    commander: "À commander",
    ajouter: "Ajouter un produit",
    inventaire: "Inventaire",
    reglage: "Réglage rapide",
    code: "Mode responsable",
    recaps: "Récapitulatifs",
    historique: "Historique",
    reglages: "Réglages",
    responsable: "Espace responsable",
    livraison: "Livraison reçue",
    perte: "Perte ou casse"
  };
  if (page === "stock") {
    titrePage.textContent = fournisseurAffiche ? "Stock - " + fournisseurAffiche : "Tout le stock";
  } else if (page === "accueil") {
    titrePage.textContent = titreDuJour();   // ex. : "Lundi 30 novembre"
  } else {
    titrePage.textContent = titres[page];
  }

  // On allume le bon lien dans le menu (les liens fixes ; ceux des fournisseurs sont refaits par afficherProduits)
  document.querySelectorAll("#menu > .lien-menu").forEach(function (lien) {
    const memePage = lien.dataset.page === page;
    const memeFournisseur = (lien.dataset.fournisseur || null) === fournisseurAffiche;
    lien.classList.toggle("actif", memePage && (page !== "stock" || memeFournisseur));
  });

  messageAjout.textContent = "";
  messageCommande.textContent = "";
  messageInventaire.textContent = "";
  messageLivraison.textContent = "";
  messagePerte.textContent = "";
  messageHistorique.textContent = "";
  fermerMenu();
  afficherProduits();
  // La page inventaire n'est dessinée qu'en y arrivant (pas à chaque changement, sinon on perdrait la case en cours)
  if (page === "inventaire") {
    afficherInventaire();
  }
  // Même chose pour le réglage rapide
  if (page === "reglage") {
    afficherReglage();
  }
  // Sur la page Réglages : on remplit les cartes "Apparence" et "Fournisseurs"
  if (page === "reglages") {
    afficherApparence();
    afficherReglageFournisseurs();
  }
  // Livraison et perte : dessinées en arrivant (pas à chaque changement, pour ne pas perdre la saisie)
  if (page === "livraison") {
    afficherLivraison();
  }
  if (page === "perte") {
    afficherPerte();
  }
  if (page === "ajouter") {
    remplirSelectFournisseurs();
  }
  // Sur la page du code : on vide les cases et on place le curseur dans la case du code
  if (page === "code") {
    champCode.value = "";
    champSecours.value = "";
    champNouveauCodeSecours.value = "";
    messageCode.textContent = "";
    messageSecours.textContent = "";
  }
  window.scrollTo(0, 0);   // on remonte en haut de la nouvelle page
}

// Un seul écouteur pour TOUS les boutons qui ont un "data-page" (menu, accueil...)
document.addEventListener("click", function (evenement) {
  // closest trouve le bouton même si on a cliqué sur le texte à l'intérieur
  const bouton = evenement.target.closest("[data-page]");
  if (!bouton) {
    return;
  }
  // Quand on choisit une page de stock dans le menu, on repart d'une recherche vide
  if (bouton.dataset.page === "stock") {
    viderRecherche();
  }
  allerA(bouton.dataset.page, bouton.dataset.fournisseur);
});

// 6 SEPTIES. LA BARRE DE RECHERCHE (page Stock)
function viderRecherche() {
  champRecherche.value = "";
  texteRecherche = "";
}

// "input" se déclenche à chaque lettre tapée (ou effacée) : la liste se met à jour en direct
champRecherche.addEventListener("input", function () {
  texteRecherche = sansAccents(champRecherche.value);
  afficherProduits();
});

// 6 BIS. LE MODE MODIFICATION DU FORMULAIRE
// Le même formulaire sert à ajouter ET à modifier. En mode modification, il est pré-rempli.
function commencerModification(index) {
  // On retient d'où on vient, pour y revenir après
  retourApresModification = { page: pageActuelle, fournisseur: fournisseurAffiche };
  allerA("ajouter");

  const produit = produits[index];
  indexEnModification = index;
  remplirSelectFournisseurs();

  // On remplit les cases avec les infos actuelles du produit
  champNom.value = produit.nom;
  champCategorie.value = produit.categorie;
  champFournisseur.value = produit.fournisseur;
  champContenance.value = produit.contenance;
  champQuantite.value = produit.quantite;
  champParCasier.value = produit.parCasier ? produit.parCasier : "";
  champSeuil.value = produit.seuil ? produit.seuil : "";
  champTypeLot.value = typeDuLot(produit);
  champPrix.value = produit.prixAchat ? produit.prixAchat : "";
  champStockIdeal.value = produit.stockIdeal ? produit.stockIdeal : "";

  // On change l'apparence du formulaire
  titrePage.textContent = "Modifier un produit";
  titreFormulaire.textContent = "Modifier : " + produit.nom;
  boutonValider.textContent = "Enregistrer les modifications";
  boutonAnnuler.classList.remove("cache");
  champNom.focus();
}

function arreterModification() {
  indexEnModification = null;
  formulaire.reset();
  titreFormulaire.textContent = "Ajouter un produit ou du stock";
  boutonValider.textContent = "Ajouter";
  boutonAnnuler.classList.add("cache");
}

// Annuler : on revient sur la page d'où on venait
boutonAnnuler.addEventListener("click", function () {
  allerA(retourApresModification.page, retourApresModification.fournisseur);
});

// 7. QUAND ON VALIDE LE FORMULAIRE
formulaire.addEventListener("submit", function (evenement) {
  evenement.preventDefault();

  const nom = champNom.value.trim();
  const quantite = Number(champQuantite.value);

  // CAS 1 : ON EST EN TRAIN DE MODIFIER UN PRODUIT
  if (indexEnModification !== null) {
    // On vérifie qu'un AUTRE produit ne porte pas déjà ce nom
    const doublon = produits.find(function (produit, index) {
      return index !== indexEnModification && normaliser(produit.nom) === normaliser(nom);
    });
    if (doublon) {
      messageAjout.textContent = "Un autre produit s'appelle déjà « " + doublon.nom + " ».";
      return;
    }

    const produit = produits[indexEnModification];
    const avant = produit.quantite;
    // Si le nom change, l'historique suit (sinon les ventes de l'ancien nom seraient perdues pour les récapitulatifs)
    if (produit.nom !== nom) {
      const ancienNom = produit.nom;
      mouvements.forEach(function (mouvement) {
        if (mouvement.produit === ancienNom) {
          mouvement.produit = nom;
        }
      });
    }
    produit.nom = nom;
    produit.categorie = champCategorie.value;
    produit.fournisseur = champFournisseur.value;
    produit.contenance = Number(champContenance.value);
    produit.quantite = quantite;
    produit.parCasier = Number(champParCasier.value);   // 0 si vide = pas de bouton vert
    produit.seuil = Number(champSeuil.value);           // 0 si vide = à commander seulement à zéro
    produit.typeLot = champTypeLot.value;               // "bouteille", "casier" ou "carton"
    produit.prixAchat = enPrix(champPrix.value);        // 0 si vide = prix inconnu
    produit.stockIdeal = Number(champStockIdeal.value); // 0 si vide = pas de stock idéal

    // Si la quantité a changé, c'est une correction d'inventaire
    noterMouvement(nom, "Inventaire", avant, quantite);

    // On revient sur la page d'où on venait (allerA annule le mode modification)
    allerA(retourApresModification.page, retourApresModification.fournisseur);
    return;
  }

  // CAS 2 : ON AJOUTE

  // On cherche si un produit avec ce nom existe déjà
  const produitExistant = produits.find(function (produit) {
    return normaliser(produit.nom) === normaliser(nom);
  });

  if (produitExistant && quantite < 1) {
    // Un produit qui existe déjà : il faut une quantité livrée d'au moins 1
    messageAjout.textContent = "« " + produitExistant.nom +
      " » existe déjà : indique la quantité reçue (au moins 1), ou utilise « Modifier » sur sa fiche.";
    return;
  }

  if (produitExistant) {
    // IL EXISTE DÉJÀ : on ajoute seulement la quantité (c'est une livraison)
    const avant = produitExistant.quantite;
    produitExistant.quantite = produitExistant.quantite + quantite;
    noterMouvement(produitExistant.nom, "Livraison", avant, produitExistant.quantite);
    // Si on a indiqué un nombre par casier et que le produit n'en avait pas, on l'ajoute
    if (champParCasier.value && !produitExistant.parCasier) {
      produitExistant.parCasier = Number(champParCasier.value);
      produitExistant.typeLot = champTypeLot.value;
    }
    // Si on a indiqué un seuil ou un prix, on les met à jour
    if (champSeuil.value) {
      produitExistant.seuil = Number(champSeuil.value);
    }
    if (champPrix.value) {
      produitExistant.prixAchat = enPrix(champPrix.value);
    }
    if (champStockIdeal.value) {
      produitExistant.stockIdeal = Number(champStockIdeal.value);
    }
    messageAjout.textContent =
      "« " + produitExistant.nom + " » existait déjà : +" + quantite +
      " (total : " + produitExistant.quantite + ")";
  } else {
    // NOUVEAU PRODUIT : on le crée (son stock de départ compte comme un inventaire)
    const nouveauProduit = {
      nom: nom,
      categorie: champCategorie.value,
      fournisseur: champFournisseur.value,
      contenance: Number(champContenance.value),
      quantite: quantite,
      parCasier: Number(champParCasier.value),   // 0 si la case est vide = pas de casier
      seuil: Number(champSeuil.value),           // 0 si la case est vide
      typeLot: champTypeLot.value,               // "bouteille", "casier" ou "carton"
      prixAchat: enPrix(champPrix.value),        // 0 si la case est vide
      stockIdeal: Number(champStockIdeal.value)  // 0 si la case est vide
    };
    produits.push(nouveauProduit);
    noterMouvement(nom, "Inventaire", 0, quantite);
    messageAjout.textContent =
      "« " + nom + " » a été ajouté chez " + nouveauProduit.fournisseur +
      " avec " + quantite + " bouteille(s) !";
  }

  afficherProduits();
  formulaire.reset();
  champNom.focus();
});

// 8. QUAND ON CLIQUE SUR UN BOUTON DE LA LISTE : + , − , BOUTON VERT, "MODIFIER" OU "SUPPRIMER"
zoneListe.addEventListener("click", function (evenement) {
  const bouton = evenement.target;
  const action = bouton.dataset.action;   // "plus", "moins", "casier", "modifier", "supprimer", ou rien
  if (!action) {
    return; // on a cliqué ailleurs que sur un bouton : on ne fait rien
  }

  const index = Number(bouton.dataset.index);
  const produit = produits[index];

  // Sécurité : modifier et supprimer sont réservés au responsable
  if ((action === "modifier" || action === "supprimer") && estVerrouille()) {
    return;
  }

  // MODIFIER : on ouvre la page du formulaire, pré-remplie
  if (action === "modifier") {
    indexASupprimer = null;
    commencerModification(index);
    return;
  }

  // SUPPRIMER : il faut cliquer deux fois sur le même produit
  if (action === "supprimer") {
    if (indexASupprimer !== index) {
      // 1er clic : on demande confirmation (pendant 5 secondes)
      indexASupprimer = index;
      clearTimeout(minuteurSuppression);
      minuteurSuppression = setTimeout(function () {
        indexASupprimer = null;
        afficherProduits();
      }, 5000);
    } else {
      // 2e clic : on retire le produit de la liste
      // splice(position, 1) = "enlève 1 élément à cette position"
      produits.splice(index, 1);
      indexASupprimer = null;
      clearTimeout(minuteurSuppression);
    }
    afficherProduits();
    return;
  }

  // Toute autre action annule une suppression en attente
  indexASupprimer = null;

  const avant = produit.quantite;

  if (action === "plus") {
    produit.quantite = produit.quantite + 1;
    noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
  }
  if (action === "moins" && produit.quantite > 0) {
    produit.quantite = produit.quantite - 1;   // jamais en dessous de 0
    noterMouvement(produit.nom, "Vente", avant, produit.quantite);
  }
  if (action === "casier") {
    produit.quantite = produit.quantite + produit.parCasier;  // ex. : +24 (casier), +6 (carton ou bouteilles)
    noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
  }

  afficherProduits();
});

// 8 BIS. QUAND ON TAPE UN NOMBRE EXACT DANS LA CASE QUANTITÉ
// "change" se déclenche quand on a fini de taper (touche Entrée ou clic ailleurs).
zoneListe.addEventListener("change", function (evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("quantite-champ")) {
    return;
  }

  const index = Number(champ.dataset.index);
  let nouvelleQuantite = Number(champ.value);

  // Sécurité : pas de nombre négatif, pas de virgule, pas de case vide
  if (isNaN(nouvelleQuantite) || nouvelleQuantite < 0) {
    nouvelleQuantite = 0;
  }
  const avant = produits[index].quantite;
  produits[index].quantite = Math.floor(nouvelleQuantite);
  noterMouvement(produits[index].nom, "Inventaire", avant, produits[index].quantite);

  afficherProduits();
});

// 9. LE BOUTON "REMETTRE TOUT LE STOCK À ZÉRO" (page Réglages)
// Les produits restent dans la liste : seules les quantités passent à 0 (pour recommencer un inventaire).
// Pour éviter un clic par erreur, il faut cliquer DEUX fois : la première fois, il demande confirmation.
const boutonReinitialiser = document.getElementById("bouton-reinitialiser");
const texteBoutonNormal = "Remettre tout le stock à zéro";
let attenteConfirmation = false;
let minuteur = null;   // pour pouvoir annuler le compte à rebours de 5 secondes

boutonReinitialiser.addEventListener("click", function () {
  if (!attenteConfirmation) {
    // 1er clic : on demande confirmation
    attenteConfirmation = true;
    boutonReinitialiser.textContent = "Sûr ? Toutes les quantités passeront à 0. Cliquer encore pour confirmer";
    boutonReinitialiser.classList.add("a-confirmer");

    // Si on ne reclique pas dans les 5 secondes, on annule
    minuteur = setTimeout(function () {
      attenteConfirmation = false;
      boutonReinitialiser.textContent = texteBoutonNormal;
      boutonReinitialiser.classList.remove("a-confirmer");
    }, 5000);
    return;
  }

  // 2e clic : on met la quantité de CHAQUE produit à 0
  clearTimeout(minuteur);   // on arrête le compte à rebours
  produits.forEach(function (produit) {
    produit.quantite = 0;
  });

  // Une seule ligne dans l'historique pour toute la remise à zéro
  mouvements.unshift({
    date: new Date().toISOString(),
    produit: "Tout le stock remis à zéro",
    type: "Inventaire",
    ecart: 0,
    apres: null
  });

  afficherProduits();
  attenteConfirmation = false;
  boutonReinitialiser.textContent = "Fait : tout le stock est à zéro";
  boutonReinitialiser.classList.remove("a-confirmer");
  setTimeout(function () {
    boutonReinitialiser.textContent = texteBoutonNormal;
  }, 3000);
});

// 9 BIS. LE BOUTON "EFFACER L'HISTORIQUE" (lui aussi en deux clics)
const texteEffacerNormal = "Effacer l'historique";
let attenteEffacer = false;
let minuteurEffacer = null;

boutonEffacerHistorique.addEventListener("click", function () {
  if (!attenteEffacer) {
    attenteEffacer = true;
    boutonEffacerHistorique.textContent = "Sûr ? Cliquer encore pour tout effacer";
    boutonEffacerHistorique.classList.add("a-confirmer");
    minuteurEffacer = setTimeout(function () {
      attenteEffacer = false;
      boutonEffacerHistorique.textContent = texteEffacerNormal;
      boutonEffacerHistorique.classList.remove("a-confirmer");
    }, 5000);
    return;
  }

  clearTimeout(minuteurEffacer);
  mouvements = [];
  afficherProduits();   // enregistre et redessine (l'historique compris)
  attenteEffacer = false;
  boutonEffacerHistorique.textContent = texteEffacerNormal;
  boutonEffacerHistorique.classList.remove("a-confirmer");
});

// 9 TER. LA SAUVEGARDE (page Réglages)

// Lire la date de la dernière sauvegarde (ou null s'il n'y en a jamais eu)
function dateDerniereSauvegarde() {
  try {
    const texte = localStorage.getItem(CLE_DERNIERE_SAUVEGARDE);
    return texte ? new Date(texte) : null;
  } catch (erreur) {
    return null;
  }
}

// Afficher la date de la dernière sauvegarde, et le rappel sur l'accueil si besoin
function afficherInfoSauvegarde() {
  const derniere = dateDerniereSauvegarde();

  if (derniere === null) {
    infoSauvegarde.textContent = "Aucune sauvegarde faite sur cet appareil.";
    texteRappelSauvegarde.textContent = "Tu n'as encore jamais fait de sauvegarde.";
    rappelSauvegarde.classList.remove("cache");
    return;
  }

  infoSauvegarde.textContent = "Dernière sauvegarde : le " +
    derniere.toLocaleDateString("fr-BE") + " à " +
    derniere.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }) + ".";

  // Nombre de jours depuis la dernière sauvegarde (Math.floor = arrondi vers le bas)
  const jours = Math.floor((new Date() - derniere) / (24 * 60 * 60 * 1000));
  if (jours > 7) {
    texteRappelSauvegarde.textContent = "Dernière sauvegarde il y a " + jours + " jours.";
    rappelSauvegarde.classList.remove("cache");
  } else {
    rappelSauvegarde.classList.add("cache");
  }
}

// Proposer un fichier au téléchargement.
// Dans la version téléphone (ouverte dans Claude), un simple lien de téléchargement est bloqué :
// on passe alors par l'outil de téléchargement de Claude ("downloads"), qui demande ta confirmation.
// Sur le PC (Live Server), cet outil n'existe pas : on utilise le lien classique.
// "donnees" : le contenu (un texte, ou les octets d'un fichier Excel) ; "typeFichier" : sa nature.
async function proposerFichier(nomFichier, donnees, typeFichier) {
  if (window.claude && typeof window.claude.use === "function") {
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

// Le bouton "Télécharger une sauvegarde"
// "async" permet d'attendre (await) la réponse de l'outil de téléchargement.
document.getElementById("bouton-sauvegarder").addEventListener("click", async function () {
  const maintenant = new Date();
  const messageSauvegarde = document.getElementById("message-sauvegarde");
  messageSauvegarde.textContent = "";
  messageSauvegarde.className = "";

  // Le contenu du fichier : une étiquette pour reconnaître nos sauvegardes, la date, et toutes les données
  const contenu = {
    appli: "stock-bar",
    format: 1,
    date: maintenant.toISOString(),
    produits: produits,
    mouvements: mouvements,
    recaps: recaps,
    apparence: apparence,          // les couleurs et le nom : utile pour installer l'appli chez un client
    fournisseurs: fournisseurs     // la liste des fournisseurs, leurs jours et leurs coordonnées (version 3.0)
  };
  // "fr-CA" écrit la date sous la forme 2026-11-06 : pratique pour trier les fichiers
  const nomFichier = "sauvegarde-stock-bar-" + maintenant.toLocaleDateString("fr-CA") + ".json";

  try {
    await proposerFichier(nomFichier, JSON.stringify(contenu, null, 2));
  } catch (erreur) {
    // Téléchargement refusé ou impossible : on ne note PAS de date de sauvegarde
    console.log(erreur);
    messageSauvegarde.className = "erreur";
    messageSauvegarde.textContent = "La sauvegarde n'a pas été enregistrée.";
    return;
  }

  // On retient la date de cette sauvegarde
  try {
    localStorage.setItem(CLE_DERNIERE_SAUVEGARDE, maintenant.toISOString());
  } catch (erreur) {
    console.log(erreur);
  }
  afficherInfoSauvegarde();
});

// 9 QUATER. LA RESTAURATION (page Réglages)
// La sauvegarde lue dans le fichier, en attente de confirmation (ou null)
let sauvegardeEnAttente = null;

function annulerRestauration() {
  sauvegardeEnAttente = null;
  zoneConfirmationRestauration.classList.add("cache");
  champRestauration.value = "";
}

champRestauration.addEventListener("change", function () {
  const fichier = champRestauration.files[0];
  if (!fichier) {
    return;
  }
  messageRestauration.textContent = "";
  messageRestauration.className = "";

  const lecteur = new FileReader();
  lecteur.onload = function (evenement) {
    try {
      const donnees = JSON.parse(evenement.target.result);

      // On vérifie que c'est bien une de NOS sauvegardes, avec des listes dedans
      if (donnees.appli !== "stock-bar" || !Array.isArray(donnees.produits) || !Array.isArray(donnees.mouvements)) {
        throw new Error("Ce n'est pas une sauvegarde de l'appli");
      }

      // Tout est bon : on montre un résumé et on attend la confirmation
      sauvegardeEnAttente = donnees;
      const date = new Date(donnees.date);
      resumeRestauration.textContent = "Sauvegarde du " + date.toLocaleDateString("fr-BE") + " à " +
        date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }) + " : " +
        donnees.produits.length + " produit(s), " + donnees.mouvements.length + " mouvement(s). " +
        "Tes données actuelles (" + produits.length + " produits) seront remplacées.";
      zoneConfirmationRestauration.classList.remove("cache");
    } catch (erreur) {
      console.log(erreur);
      annulerRestauration();
      messageRestauration.className = "erreur";
      messageRestauration.textContent = "Ce fichier n'est pas une sauvegarde valable de l'appli.";
    }
  };
  lecteur.readAsText(fichier);
});

document.getElementById("bouton-confirmer-restauration").addEventListener("click", function () {
  if (sauvegardeEnAttente === null) {
    return;
  }
  produits = sauvegardeEnAttente.produits;
  mouvements = sauvegardeEnAttente.mouvements;
  // Les anciennes sauvegardes n'ont pas de récapitulatifs : on garde alors une liste vide
  recaps = Array.isArray(sauvegardeEnAttente.recaps) ? sauvegardeEnAttente.recaps : [];
  // Les sauvegardes d'avant la version 2.7 n'ont pas d'apparence : on garde alors celle de l'appareil
  if (sauvegardeEnAttente.apparence) {
    apparence = nettoyerApparence(sauvegardeEnAttente.apparence);
    enregistrerApparence();
    appliquerApparence();
  }
  // Les sauvegardes d'avant la version 3.0 n'ont pas de liste de fournisseurs : on garde celle de l'appareil
  if (Array.isArray(sauvegardeEnAttente.fournisseurs)) {
    fournisseurs = nettoyerFournisseurs(sauvegardeEnAttente.fournisseurs);
    enregistrerFournisseurs();
  }
  verifierFournisseursDesProduits();
  annulerRestauration();
  afficherProduits();   // enregistre les nouvelles données et redessine tout
  messageRestauration.className = "";
  messageRestauration.textContent = "Sauvegarde restaurée : " + produits.length + " produit(s).";
});

document.getElementById("bouton-annuler-restauration").addEventListener("click", function () {
  annulerRestauration();
  messageRestauration.className = "";
  messageRestauration.textContent = "Restauration annulée : rien n'a changé.";
});

// 9 QUINQUIES. LES RÉCAPITULATIFS MENSUELS

// La "clé" d'un mois : "2026-11" pour novembre 2026 (padStart ajoute le 0 devant 1 à 9)
function cleDuMois(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

// Le titre d'un mois : "2026-11" => "Novembre 2026"
function titreDuMois(cle) {
  const morceaux = cle.split("-");   // ["2026", "11"]
  const date = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);
  const texte = date.toLocaleDateString("fr-BE", { month: "long", year: "numeric" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);   // majuscule au début
}

// Le lundi de la semaine d'une date (pour regrouper les ventes par semaine)
function lundiDe(date) {
  const lundi = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const jour = (lundi.getDay() + 6) % 7;   // lundi = 0, mardi = 1, ..., dimanche = 6
  lundi.setDate(lundi.getDate() - jour);
  return lundi;
}

// Fabriquer le récapitulatif d'un mois à partir de l'historique.
// "enCours" = true pour le mois actuel (calculé en direct, pas rangé).
function construireRecap(cle, enCours) {
  const morceaux = cle.split("-");
  const debut = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);   // le 1er du mois à 0 h
  const fin = new Date(Number(morceaux[0]), Number(morceaux[1]), 1);         // le 1er du mois suivant

  // Les compteurs, préparés jour par jour (du 1er jusqu'à la fin du mois, ou jusqu'à aujourd'hui)
  const ventesParJour = {};       // ex. : { "2026-11-06": 12 }
  const ventesParSemaine = {};    // ex. : { "2026-11-03": 45 } (clé = le lundi)
  const ventesParProduit = {};    // ex. : { "Aperol": 5 }
  const livraisonsParProduit = {};
  const dernierJour = enCours ? new Date() : new Date(fin - 1);
  for (let jour = new Date(debut); jour <= dernierJour; jour.setDate(jour.getDate() + 1)) {
    ventesParJour[jour.toLocaleDateString("fr-CA")] = 0;
    ventesParSemaine[lundiDe(jour).toLocaleDateString("fr-CA")] = 0;
  }

  let totalVentes = 0;
  let totalLivraisons = 0;
  let totalPertes = 0;                // version 3.0
  const pertesParProduit = {};

  mouvements.forEach(function (mouvement) {
    const date = new Date(mouvement.date);
    if (date < debut || date >= fin) {
      return;   // ce mouvement n'est pas dans ce mois
    }
    if (mouvement.type === "Vente") {
      const nombre = Math.abs(mouvement.ecart);
      totalVentes = totalVentes + nombre;
      const cleJour = date.toLocaleDateString("fr-CA");
      const cleSemaine = lundiDe(date).toLocaleDateString("fr-CA");
      ventesParJour[cleJour] = (ventesParJour[cleJour] || 0) + nombre;
      ventesParSemaine[cleSemaine] = (ventesParSemaine[cleSemaine] || 0) + nombre;
      ventesParProduit[mouvement.produit] = (ventesParProduit[mouvement.produit] || 0) + nombre;
    }
    if (mouvement.type === "Perte") {
      const perdu = Math.abs(mouvement.ecart);
      totalPertes = totalPertes + perdu;
      pertesParProduit[mouvement.produit] = (pertesParProduit[mouvement.produit] || 0) + perdu;
    }
    if (mouvement.type === "Livraison") {
      totalLivraisons = totalLivraisons + mouvement.ecart;
      livraisonsParProduit[mouvement.produit] = (livraisonsParProduit[mouvement.produit] || 0) + mouvement.ecart;
    }
  });

  // Le stock à la fin du mois. Si le récapitulatif est fait quelques jours plus tard,
  // on "remonte le temps" : stock actuel MOINS ce qui a bougé depuis la fin du mois.
  const stockFin = produits.map(function (produit) {
    let quantite = produit.quantite;
    mouvements.forEach(function (mouvement) {
      if (mouvement.produit === produit.nom && new Date(mouvement.date) >= fin) {
        quantite = quantite - mouvement.ecart;
      }
    });
    quantite = Math.max(0, quantite);   // jamais négatif
    const prix = produit.prixAchat || 0;
    return {
      produit: produit.nom,
      fournisseur: produit.fournisseur,
      quantite: quantite,
      prixAchat: prix,
      valeur: Math.round(quantite * prix * 100) / 100
    };
  });
  const valeurFin = stockFin.reduce(function (total, ligne) {
    return total + ligne.valeur;   // reduce additionne toutes les valeurs
  }, 0);

  // On transforme les compteurs en listes triées (plus faciles à afficher et à mettre dans Excel)
  function enListe(objet, nomCle, nomValeur) {
    return Object.entries(objet).map(function (element) {
      const ligne = {};
      ligne[nomCle] = element[0];
      ligne[nomValeur] = element[1];
      return ligne;
    });
  }
  function duPlusGrandAuPlusPetit(a, b) {
    return b.quantite - a.quantite;
  }

  return {
    mois: cle,
    titre: titreDuMois(cle),
    creeLe: new Date().toISOString(),
    totalVentes: totalVentes,
    totalLivraisons: totalLivraisons,
    valeurFin: Math.round(valeurFin * 100) / 100,
    ventesParJour: enListe(ventesParJour, "jour", "quantite"),
    ventesParSemaine: enListe(ventesParSemaine, "lundi", "quantite"),
    ventesParProduit: enListe(ventesParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    livraisons: enListe(livraisonsParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    totalPertes: totalPertes,
    valeurPertes: valeurDesPertes(pertesParProduit),
    pertes: enListe(pertesParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    stockFin: stockFin
  };
}

// Au démarrage : créer les récapitulatifs des mois terminés qui n'en ont pas encore
function verifierRecaps() {
  const moisActuel = cleDuMois(new Date());

  // Les mois présents dans l'historique (un "Set" garde chaque valeur une seule fois)
  const moisVus = new Set();
  mouvements.forEach(function (mouvement) {
    moisVus.add(cleDuMois(new Date(mouvement.date)));
  });

  let nouveaux = 0;
  moisVus.forEach(function (cle) {
    const dejaFait = recaps.some(function (recap) {
      return recap.mois === cle;
    });
    // Seulement les mois TERMINÉS (avant le mois actuel) ; les clés "2026-10" se comparent comme du texte
    if (!dejaFait && cle < moisActuel) {
      recaps.push(construireRecap(cle, false));
      nouveaux = nouveaux + 1;
    }
  });

  if (nouveaux > 0) {
    // Le plus récent en premier, et pas plus de MAX_RECAPS
    recaps.sort(function (a, b) {
      return b.mois.localeCompare(a.mois);
    });
    recaps.length = Math.min(recaps.length, MAX_RECAPS);
    enregistrerTout();
  }
}

// Le HTML d'un récapitulatif sur la page
function carteRecap(recap, enCours) {
  const badge = enCours ? `<span class="badge-en-cours">En cours</span>` : "";

  const semaines = recap.ventesParSemaine.map(function (ligne) {
    const lundi = new Date(ligne.lundi + "T00:00:00");
    return `<div class="ligne-accueil"><span>Semaine du ${lundi.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" })}</span><span>${ligne.quantite} vendu(s)</span></div>`;
  }).join("");

  let plusVendus = recap.ventesParProduit.slice(0, 5).map(function (ligne) {
    return `<div class="ligne-accueil"><span>${ligne.produit}</span><span>${ligne.quantite}</span></div>`;
  }).join("");
  if (plusVendus === "") {
    plusVendus = `<p class="aide">Aucune vente enregistrée.</p>`;
  }

  return `
    <section class="carte">
      <h2>${recap.titre}${badge}</h2>
      <div class="mini-chiffres">
        <div><strong>${recap.totalVentes}</strong><span>bouteilles vendues</span></div>
        <div><strong>${recap.totalLivraisons}</strong><span>bouteilles livrées</span></div>
        <div><strong>${enEuros(recap.valeurFin)}</strong><span>stock ${enCours ? "actuel" : "fin de mois"}</span></div>
      </div>
      ${recap.totalPertes ? `<p class="aide">Pertes et casse : ${recap.totalPertes} bouteille(s)${recap.valeurPertes ? " (" + enEuros(recap.valeurPertes) + ")" : ""}</p>` : ""}
      <p class="titre-partie">Ventes par semaine</p>
      ${semaines}
      <p class="titre-partie">Les plus vendus</p>
      ${plusVendus}
      <button type="button" data-recap="${recap.mois}">Télécharger en Excel</button>
    </section>
  `;
}

// La page Récapitulatifs : le mois en cours (calculé en direct), puis les mois rangés
function afficherRecaps() {
  const moisActuel = cleDuMois(new Date());
  let html = carteRecap(construireRecap(moisActuel, true), true);
  recaps.forEach(function (recap) {
    html += carteRecap(recap, false);
  });
  listeRecaps.innerHTML = html;
}

// Fabriquer le fichier Excel d'un récapitulatif (avec la bibliothèque SheetJS) et le proposer
async function telechargerRecapExcel(cle) {
  messageRecaps.textContent = "";
  messageRecaps.className = "";

  if (typeof XLSX === "undefined") {
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Impossible de créer le fichier Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }

  const moisActuel = cleDuMois(new Date());
  const recap = cle === moisActuel
    ? construireRecap(cle, true)
    : recaps.find(function (r) { return r.mois === cle; });
  if (!recap) {
    return;
  }

  // Chaque onglet = une liste de lignes ; les noms des propriétés deviennent les titres de colonnes
  const classeur = XLSX.utils.book_new();
  const onglets = {
    "Résumé": [
      { "Information": "Mois", "Valeur": recap.titre },
      { "Information": "Bouteilles vendues", "Valeur": recap.totalVentes },
      { "Information": "Bouteilles livrées", "Valeur": recap.totalLivraisons },
      { "Information": "Valeur du stock HTVA (€)", "Valeur": recap.valeurFin }
    ],
    "Par jour": recap.ventesParJour.map(function (l) {
      return { "Jour": new Date(l.jour + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    "Par semaine": recap.ventesParSemaine.map(function (l) {
      return { "Semaine du lundi": new Date(l.lundi + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    "Par produit": recap.ventesParProduit.map(function (l) {
      return { "Produit": l.produit, "Bouteilles vendues": l.quantite };
    }),
    "Livraisons": recap.livraisons.map(function (l) {
      return { "Produit": l.produit, "Bouteilles reçues": l.quantite };
    }),
    "Pertes": (recap.pertes || []).map(function (l) {
      return { "Produit": l.produit, "Bouteilles perdues": l.quantite };
    }),
    "Stock fin de mois": recap.stockFin.map(function (l) {
      return {
        "Produit": l.produit,
        "Fournisseur": l.fournisseur,
        "Quantité": l.quantite,
        "Prix d'achat HTVA (€)": l.prixAchat,
        "Valeur HTVA (€)": l.valeur
      };
    })
  };
  Object.entries(onglets).forEach(function (element) {
    const lignes = element[1].length > 0 ? element[1] : [{ "Info": "Rien pour ce mois" }];
    XLSX.utils.book_append_sheet(classeur, XLSX.utils.json_to_sheet(lignes), element[0]);
  });

  // XLSX.write fabrique les octets du fichier Excel
  const octets = XLSX.write(classeur, { bookType: "xlsx", type: "array" });
  // Nom du fichier sans accents : "Stock-decembre-2026.xlsx"
  const nomMois = recap.titre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(" ", "-");
  try {
    await proposerFichier("Stock-" + nomMois + ".xlsx", octets,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  } catch (erreur) {
    console.log(erreur);
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Le fichier n'a pas été téléchargé.";
  }
}

// Un seul écouteur pour tous les boutons "Télécharger en Excel"
listeRecaps.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-recap]");
  if (bouton) {
    telechargerRecapExcel(bouton.dataset.recap);
  }
});

// 10. L'IMPORT DU FICHIER EXCEL (page Réglages)
// Les noms de fournisseurs de l'Excel sont un peu plus longs que ceux de l'appli : on les traduit.
function traduireFournisseur(texte) {
  // Version 3.0 : on compare avec la liste des fournisseurs de l'appli.
  // "Magasin (Delhaize, Carrefour...)" commence par "Magasin" => "Magasin".
  const t = normaliser(String(texte || ""));
  if (t === "") {
    return NOM_A_DEFINIR;   // case vide
  }
  const exact = fournisseurs.find(function (f) { return normaliser(f.nom) === t; });
  if (exact) {
    return exact.nom;
  }
  const debut = fournisseurs.find(function (f) {
    return f.nom !== NOM_A_DEFINIR && t.startsWith(normaliser(f.nom));
  });
  return debut ? debut.nom : NOM_A_DEFINIR;   // fournisseur inconnu
}

// Transforme une case en prix : nombre à virgule, arrondi au centime (vide ou texte = 0)
// Math.round(x * 100) / 100 arrondit à 2 chiffres après la virgule : 16.0247 => 16.02
function enPrix(valeur) {
  const nombre = Number(String(valeur).replace(",", "."));   // accepte "15,12" comme "15.12"
  if (isNaN(nombre) || nombre < 0) {
    return 0;
  }
  return Math.round(nombre * 100) / 100;
}

// Transforme une case Excel en nombre entier (case vide ou texte = 0)
function enNombre(valeur) {
  const nombre = Number(valeur);
  if (isNaN(nombre) || nombre < 0) {
    return 0;
  }
  return Math.floor(nombre);
}

champFichier.addEventListener("change", function () {
  const fichier = champFichier.files[0];
  if (!fichier) {
    return;
  }

  // Sécurité : la bibliothèque SheetJS doit être chargée (il faut internet)
  if (typeof XLSX === "undefined") {
    messageImport.className = "erreur";
    messageImport.textContent = "Impossible de lire l'Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }

  // Un FileReader lit le fichier choisi sur l'ordinateur ou le téléphone
  const lecteur = new FileReader();

  lecteur.onload = function (evenement) {
    try {
      const classeur = XLSX.read(evenement.target.result, { type: "array" });
      let nouveaux = 0;
      let misAJour = 0;

      // On lit les deux onglets, l'un après l'autre
      ["Produits", "Brasserie"].forEach(function (nomOnglet) {
        const onglet = classeur.Sheets[nomOnglet];
        if (!onglet) {
          return; // l'onglet n'existe pas dans ce fichier
        }

        // Chaque ligne devient un objet dont les clés sont les titres des colonnes
        const lignes = XLSX.utils.sheet_to_json(onglet, { defval: "" });

        lignes.forEach(function (ligne) {
          const nom = String(ligne["Nom du produit"] || "").trim();
          if (nom === "") {
            return; // ligne vide : on passe
          }

          const infos = {
            nom: nom,
            categorie: String(ligne["Catégorie"] || "").trim(),
            fournisseur: traduireFournisseur(ligne["Fournisseur"]),
            contenance: enNombre(ligne["Contenance (cl)"]),
            parCasier: enNombre(ligne["Bouteilles par casier"]),
            seuil: enNombre(ligne["Seuil minimum"]),
            prixAchat: enPrix(ligne["Prix d'achat HTVA (€)"])
          };

          const existant = produits.find(function (produit) {
            return normaliser(produit.nom) === normaliser(nom);
          });

          if (existant) {
            // Déjà dans l'appli : on met à jour les infos, MAIS on garde la quantité de l'appli
            existant.categorie = infos.categorie;
            // On ne remplace jamais un fournisseur connu par "À définir"
            if (infos.fournisseur !== NOM_A_DEFINIR) {
              existant.fournisseur = infos.fournisseur;
            }
            existant.contenance = infos.contenance;
            // Le nombre par casier de l'Excel remplace celui de l'appli seulement s'il est rempli
            // (sinon un réimport effacerait les cartons de 6 réglés dans l'appli)
            if (infos.parCasier > 0) {
              existant.parCasier = infos.parCasier;
            }
            // Le seuil et le prix de l'Excel remplacent ceux de l'appli seulement s'ils sont remplis
            if (infos.seuil > 0) {
              existant.seuil = infos.seuil;
            }
            if (infos.prixAchat > 0) {
              existant.prixAchat = infos.prixAchat;
            }
            misAJour = misAJour + 1;
          } else {
            // Nouveau : on l'ajoute avec la quantité de l'Excel (0 si la case est vide)
            infos.quantite = enNombre(ligne["Quantité en stock"]);
            infos.typeLot = infos.parCasier > 0 ? "casier" : "bouteille";
            produits.push(infos);
            noterMouvement(nom, "Inventaire", 0, infos.quantite);
            nouveaux = nouveaux + 1;
          }
        });
      });

      afficherProduits();
      messageImport.className = "";
      messageImport.textContent =
        "Import terminé : " + nouveaux + " nouveau(x) produit(s), " + misAJour + " mis à jour.";
    } catch (erreur) {
      console.log(erreur);
      messageImport.className = "erreur";
      messageImport.textContent = "Ce fichier n'a pas pu être lu. Vérifie que c'est bien Stock_bar.xlsx.";
    }

    // On vide le champ, pour pouvoir réimporter le même fichier plus tard
    champFichier.value = "";
  };

  lecteur.readAsArrayBuffer(fichier);
});

// 11. AU CHARGEMENT DE LA PAGE : on crée les récapitulatifs manquants,
// on applique l'apparence choisie, on verrouille si un code existe, puis on affiche l'accueil
appliquerApparence();
verifierFournisseursDesProduits();
remplirSelectFournisseurs();
verifierRecaps();
appliquerVerrouillage();
allerA("accueil");
