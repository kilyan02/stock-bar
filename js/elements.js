// =====================================================================
// ELEMENTS.JS - LES ÉLÉMENTS DE LA PAGE ET CE QUI EST AFFICHÉ
// =====================================================================
// LES ÉLÉMENTS DE LA PAGE DONT ON A BESOIN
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
