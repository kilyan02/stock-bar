// =====================================================================
// REGLAGE-RAPIDE.JS - LE RÉGLAGE RAPIDE
// =====================================================================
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
  const unite = nomUnite(produit);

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
        <span class="nom">${proteger(produit.nom)}</span>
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
  remplirFiltreFournisseurs(filtreReglage);

  // Le texte cherché (sans accents) : "sucre" trouve "Sucre de canne liquide"
  const cherche = sansAccents(rechercheReglage.value);
  let html = groupesParFournisseur(filtreReglage.value, function (produit) {
    return contientTexte(produit, cherche);
  }, ligneReglage);
  if (html === "" && cherche !== "") {
    html = `<p class="page-vide">Aucun produit ne correspond à « ${proteger(rechercheReglage.value.trim())} ».</p>`;
  }
  listeReglage.innerHTML = html;
  afficherEtatReglage();
}

filtreReglage.addEventListener("change", afficherReglage);
// La liste se met à jour à chaque lettre tapée. Les changements pas encore enregistrés
// sont gardés : on peut chercher "sucre", régler son seuil, puis chercher "rhum", etc.
rechercheReglage.addEventListener("input", afficherReglage);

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
const confirmationReglage = creerConfirmation(boutonEnregistrerReglage);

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
  if (aSupprimer.length > 0 && !confirmationReglage.confirmer("Sûr ? " + aSupprimer.length +
      " produit(s) seront supprimés. Cliquer encore pour enregistrer")) {
    return;
  }

  // On applique les modifications
  let modifies = 0;
  noms.forEach(function (nom) {
    const valeurs = changementsReglage[nom];
    const produit = produitParNom(nom);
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
  confirmationReglage.annuler();
  changementsReglage = {};
  afficherReglage();
  messageReglage.className = "";
  messageReglage.textContent = "Changements annulés : rien n'a été modifié.";
});
