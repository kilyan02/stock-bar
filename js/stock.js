// =====================================================================
// STOCK.JS - LA PAGE STOCK ET LE FORMULAIRE D'UN PRODUIT
// =====================================================================
// LA BARRE DE RECHERCHE
// Le produit correspond-il à un texte cherché (déjà passé par sansAccents) ?
// On cherche dans le nom ET dans la catégorie ("sirop" montre tous les sirops).
function contientTexte(produit, cherche) {
  return cherche === "" || sansAccents(produit.nom).includes(cherche) || sansAccents(produit.categorie).includes(cherche);
}

function viderRecherche() {
  champRecherche.value = "";
  texteRecherche = "";
}

// "input" se déclenche à chaque lettre tapée (ou effacée) : la liste se met à jour en direct
champRecherche.addEventListener("input", function () {
  texteRecherche = sansAccents(champRecherche.value);
  afficherProduits();
});

// FONCTION QUI FABRIQUE LE HTML D'UNE FICHE
// "index" = la position du produit dans la liste "produits" (utile pour les boutons)
function creerFiche(produit, index) {
  const classeQuantite = "quantite-champ" + (produit.quantite === 0 ? " quantite-vide" : "");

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
        <span class="categorie">${proteger(produit.categorie)}</span>${badge}
        <p class="fiche-nom">${proteger(produit.nom)}</p>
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

// (RE)DESSINER LA LISTE DU STOCK, GROUPÉE PAR FOURNISSEUR
// Si "fournisseurAffiche" contient un nom, on n'affiche que ce fournisseur.
// C'est aussi LA fonction appelée après chaque changement : elle enregistre et met tout à jour.
function afficherProduits() {
  enregistrerTout();

  let html = "";
  let nombreAffiches = 0;
  fournisseurs.forEach(function (fournisseur) {
    if (fournisseurAffiche !== null && fournisseur.nom !== fournisseurAffiche) {
      return;   // page d'un seul fournisseur : on saute les autres
    }
    const duGroupe = produitsDuFournisseur(fournisseur.nom, function (produit) {
      return contientTexte(produit, texteRecherche);
    });
    if (duGroupe.length === 0) {
      return;
    }
    nombreAffiches = nombreAffiches + duGroupe.length;
    html += `
      <section class="groupe">
        <div class="groupe-titre">
          <h3>${proteger(fournisseur.titre)}</h3>
          <p>${texteJours(fournisseur)}</p>
        </div>
        ${duGroupe.map(function (e) { return creerFiche(e.produit, e.index); }).join("")}
      </section>`;
  });

  zoneCompteur.textContent = nombreAffiches + " produit(s)";
  if (nombreAffiches === 0) {
    html = texteRecherche !== ""
      ? `<p class="page-vide">Aucun produit ne correspond à « ${proteger(champRecherche.value.trim())} ».</p>`
      : `<p class="page-vide">Aucun produit chez ce fournisseur pour l'instant.</p>`;
  }
  zoneListe.innerHTML = html;

  // Tout le reste dépend aussi des produits et des mouvements : on le met à jour
  afficherHistorique();
  afficherEspaceResponsable();
  afficherCommandesDuJour();
  afficherACommander();
  afficherRecaps();
  construireMenuFournisseurs();
}

// LE MODE MODIFICATION DU FORMULAIRE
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

// QUAND ON VALIDE LE FORMULAIRE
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
    renommerProduit(produit, nom);   // l'historique, la photo, les prix... suivent le nouveau nom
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

// QUAND ON CLIQUE SUR UN BOUTON DE LA LISTE : + , − , BOUTON VERT, "MODIFIER" OU "SUPPRIMER"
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

// QUAND ON TAPE UN NOMBRE EXACT DANS LA CASE QUANTITÉ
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
