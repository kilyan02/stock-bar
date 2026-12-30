// =====================================================================
// SAUVEGARDE.JS - SAUVEGARDER, RESTAURER ET REMETTRE À ZÉRO
// =====================================================================
// Les données rangées à part (photos, corrections de factures, historique des prix) : elles sont aussi
// dans le fichier de sauvegarde, sous "autresDonnees". Les anciennes sauvegardes ne les ont pas.
const CLES_AUTRES_DONNEES = [CLE_PHOTOS, CLE_CORRESPONDANCES, CLE_HISTORIQUE_PRIX];

// Lire la date de la dernière sauvegarde (ou null s'il n'y en a jamais eu)
function dateDerniereSauvegarde() {
  const texte = lireCle(CLE_DERNIERE_SAUVEGARDE);
  return texte ? new Date(texte) : null;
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
    texteDateComplete(derniere) + ".";

  // Nombre de jours depuis la dernière sauvegarde (Math.floor = arrondi vers le bas)
  const jours = Math.floor((new Date() - derniere) / (24 * 60 * 60 * 1000));
  if (jours > 7) {
    texteRappelSauvegarde.textContent = "Dernière sauvegarde il y a " + jours + " jours.";
    rappelSauvegarde.classList.remove("cache");
  } else {
    rappelSauvegarde.classList.add("cache");
  }
}

// Le bouton "Télécharger une sauvegarde"
// "async" permet d'attendre (await) la réponse de l'outil de téléchargement.
document.getElementById("bouton-sauvegarder").addEventListener("click", async function () {
  const maintenant = new Date();
  const messageSauvegarde = document.getElementById("message-sauvegarde");
  messageSauvegarde.textContent = "";
  messageSauvegarde.className = "";

  // Le contenu du fichier : une étiquette pour reconnaître nos sauvegardes, la date, et toutes les données
  const autresDonnees = {};
  CLES_AUTRES_DONNEES.forEach(function (cle) {
    autresDonnees[cle] = charger(cle, null);
  });
  const contenu = {
    appli: "stock-bar",
    format: 1,
    date: maintenant.toISOString(),
    produits: produits,
    mouvements: mouvements,
    recaps: recaps,
    apparence: apparence,          // les couleurs et le nom : utile pour installer l'appli chez un client
    fournisseurs: fournisseurs,    // la liste des fournisseurs, leurs jours et leurs coordonnées (version 3.0)
    autresDonnees: autresDonnees   // photos, corrections de factures, historique des prix (version 4.10)
  };
  const nomFichier = "sauvegarde-stock-bar-" + cleDuJour(maintenant) + ".json";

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
  ecrireCle(CLE_DERNIERE_SAUVEGARDE, maintenant.toISOString());
  afficherInfoSauvegarde();
});

// LA RESTAURATION (page Réglages)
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
      resumeRestauration.textContent = "Sauvegarde du " + texteDateComplete(new Date(donnees.date)) + " : " +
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
  // Les sauvegardes d'avant la version 4.10 n'ont pas ces données : on garde celles de l'appareil
  const autresDonnees = sauvegardeEnAttente.autresDonnees || {};
  CLES_AUTRES_DONNEES.forEach(function (cle) {
    if (autresDonnees[cle] && typeof autresDonnees[cle] === "object") {
      ecrireDonnee(cle, autresDonnees[cle]);
    }
  });
  memoriserPrix();          // sinon chaque prix restauré serait noté comme un changement de prix
  changementsReglage = {};  // les saisies en cours concernaient les anciens produits
  recus = {};
  indexASupprimer = null;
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

// REMETTRE TOUT LE STOCK À ZÉRO
// Les produits restent dans la liste : seules les quantités passent à 0 (pour recommencer un inventaire).
const boutonReinitialiser = document.getElementById("bouton-reinitialiser");
const texteReinitialiser = boutonReinitialiser.textContent;
const confirmationReinitialiser = creerConfirmation(boutonReinitialiser);

boutonReinitialiser.addEventListener("click", function () {
  if (!confirmationReinitialiser.confirmer("Sûr ? Toutes les quantités passeront à 0. Cliquer encore pour confirmer")) {
    return;
  }
  produits.forEach(function (produit) {
    produit.quantite = 0;
  });

  // Une seule ligne dans l'historique pour toute la remise à zéro
  mouvements.unshift({
    id: nouvelIdentifiant(),
    appareil: APPAREIL,
    date: new Date().toISOString(),
    produit: NOM_REMISE_A_ZERO,
    type: "Inventaire",
    ecart: 0,
    apres: null
  });

  afficherProduits();

  boutonReinitialiser.textContent = "Fait : tout le stock est à zéro";
  setTimeout(function () {
    boutonReinitialiser.textContent = texteReinitialiser;
  }, 3000);
});
