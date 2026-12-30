// =====================================================================
// HISTORIQUE.JS - L'HISTORIQUE DES MOUVEMENTS
// =====================================================================
// NOTER UN MOUVEMENT DANS L'HISTORIQUE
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
  // (version 4.11 : seulement avec une ligne faite sur CET appareil ; une vente de la tablette ne se
  //  mélange jamais avec une vente du téléphone, pour que la synchronisation garde les deux)
  // - 5 clics sur − = une seule ligne "Vente −5" ;
  // - un + par erreur corrigé tout de suite par un − = rien (ce n'était ni une livraison, ni une vente).
  // (version 3.0 : seules les ventes et livraisons se regroupent ; une perte reste toujours sur sa ligne)
  const typesRegroupables = ["Livraison", "Vente"];
  const regroupable = dernier && typesRegroupables.includes(type) && typesRegroupables.includes(dernier.type) &&
    dernier.produit === nomProduit && dernier.appareil === APPAREIL;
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
    id: nouvelIdentifiant(),   // version 4.11 : pour que la synchronisation reconnaisse chaque ligne
    appareil: APPAREIL,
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

// Le HTML d'une ligne de mouvement (utilisé dans l'historique ET sur l'accueil)
function ligneMouvement(mouvement) {
  const date = new Date(mouvement.date);
  const texteReste = mouvement.apres === null ? "" : "reste " + mouvement.apres;   // null = remise à zéro générale

  // La classe sert à colorer l'étiquette du type (voir style.css)
  return `
    <div class="ligne-historique">
      <span class="hist-date">${texteJourMois(date)} ${texteHeure(date)}</span>
      <span class="hist-produit">${proteger(mouvement.produit)}</span>
      <span class="type-mouvement type-${proteger(mouvement.type.toLowerCase())}">${proteger(mouvement.type)}</span>
      ${mouvement.motif ? `<span class="hist-motif">${proteger(mouvement.motif)}</span>` : ""}
      <span class="hist-ecart">${avecSigne(mouvement.ecart)}</span>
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

// ANNULER LE DERNIER MOUVEMENT (version 3.0)
// Un "+" ou un "−" de trop, une livraison saisie deux fois : on annule la dernière ligne de l'historique,
// et le stock revient comme avant. En deux clics, pour ne pas annuler par erreur.
const confirmationAnnulation = creerConfirmation(boutonAnnulerMouvement);

function texteMouvementCourt(m) {
  return m.type + " " + avecSigne(m.ecart) + " " + m.produit;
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
  const produit = produitParNom(dernier.produit);
  if (!produit) {
    messageHistorique.textContent = "Le produit « " + dernier.produit + " » n'existe plus : impossible d'annuler.";
    return;
  }
  if (!confirmationAnnulation.confirmer("Annuler « " + texteMouvementCourt(dernier) + " » ? Appuie encore")) {
    messageHistorique.textContent = "";
    return;
  }

  produit.quantite = Math.max(0, produit.quantite - dernier.ecart);   // on défait l'écart
  mouvements.shift();
  afficherProduits();
  messageHistorique.className = "";
  messageHistorique.textContent = "Annulé : " + texteMouvementCourt(dernier) + ". Stock de " + produit.nom +
    " : " + produit.quantite + ".";
});

// EFFACER L'HISTORIQUE
const confirmationEffacerHistorique = creerConfirmation(boutonEffacerHistorique);

boutonEffacerHistorique.addEventListener("click", function () {
  if (!confirmationEffacerHistorique.confirmer("Sûr ? Cliquer encore pour tout effacer")) {
    return;
  }
  mouvements = [];
  afficherProduits();   // enregistre et redessine (l'historique compris)
});
