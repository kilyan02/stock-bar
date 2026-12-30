// =====================================================================
// DONNEES.JS - LES DONNÉES DE L'APPLI ET LEUR ENREGISTREMENT
// =====================================================================
// LES PRODUITS D'EXEMPLE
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

// LES NOMS ("CLÉS") SOUS LESQUELS TOUT EST RANGÉ DANS L'APPAREIL
// Le navigateur a une petite mémoire, le "localStorage", qui garde du texte même après fermeture.
const CLE_ENREGISTREMENT = "stock-bar-produits";
const CLE_MOUVEMENTS = "stock-bar-mouvements";
const CLE_RECAPS = "stock-bar-recaps";                                  // les récapitulatifs mensuels
const CLE_INVENTAIRE = "stock-bar-inventaire-en-cours";                 // l'inventaire pas encore validé
const CLE_CODE = "stock-bar-code-responsable";                          // le code responsable (4 chiffres)
const CLE_SECOURS = "stock-bar-code-secours";                           // le code de secours (8 chiffres)
const CLE_APPARENCE = "stock-bar-apparence";                            // les couleurs, le nom, les coordonnées
const CLE_FOURNISSEURS = "stock-bar-fournisseurs";
const CLE_COMMANDES_ENVOYEES = "stock-bar-commandes-envoyees";
const CLE_CORRESPONDANCES = "stock-bar-correspondances-factures";       // { "bardolino doc": "Bardolino - Aldo Adami" }
const CLE_PHOTOS = "stock-bar-photos";                                  // { "Aperol": "https://.../photo.jpg" }
const CLE_CLOTURE = "stock-bar-cloture-soiree";                         // la date de la dernière clôture de soirée
const CLE_HISTORIQUE_PRIX = "stock-bar-historique-prix";
const CLE_DERNIERE_SAUVEGARDE = "stock-bar-derniere-sauvegarde";        // propre à chaque appareil

const MAX_MOUVEMENTS = 3000;   // au-delà, on oublie les plus anciens (la mémoire du navigateur est limitée)
const MAX_RECAPS = 36;         // on garde 3 ans de récapitulatifs

// Enregistrer les produits, l'historique et les récapitulatifs
function enregistrerTout() {
  noterChangementsDePrix();   // si un prix d'achat a changé, on le note (voir prix.js)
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

// LES FOURNISSEURS (version 3.0 : modifiables dans Réglages > Fournisseurs)
// Pour chacun : "nom" (la clé, ne change jamais : c'est elle qui relie les produits au fournisseur),
// "titre" (le nom affiché), "jours" (les jours de commande : 0 = dimanche, 1 = lundi... 6 = samedi ;
// une liste vide = pas de jour fixe), et ses coordonnées pour envoyer la commande en un clic.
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
  ecrireDonnee(CLE_FOURNISSEURS, fournisseurs);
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
function texteJours(fournisseur) {
  if (!fournisseur.jours || fournisseur.jours.length === 0) {
    return "";
  }
  // On trie en commençant par le lundi : (jour + 6) % 7 donne lundi = 0 ... dimanche = 6
  const tries = fournisseur.jours.slice().sort(function (a, b) {
    return (a + 6) % 7 - (b + 6) % 7;
  });
  return "Commande le " + tries.map(function (j) { return NOMS_JOURS[j]; }).join(" et le ");
}

// Les commandes envoyées et pas encore reçues : { "Avina": "2026-12-28T09:12:00.000Z" }
let commandesEnvoyees = charger(CLE_COMMANDES_ENVOYEES, {});
const DUREE_ATTENTE = 10 * 24 * 60 * 60 * 1000;   // après 10 jours, on considère qu'elle n'est plus "en attente"

function enregistrerCommandesEnvoyees() {
  ecrireDonnee(CLE_COMMANDES_ENVOYEES, commandesEnvoyees);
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
