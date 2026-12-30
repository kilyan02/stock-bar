// =====================================================================
// INVENTAIRE.JS - LE MODE INVENTAIRE
// =====================================================================
// On compte tout, puis on valide d'un coup : chaque écart devient une ligne "Inventaire" dans l'historique.

// Garder les comptages dans l'appareil (pour ne rien perdre si le téléphone se verrouille)
function enregistrerComptages() {
  ecrireDonnee(CLE_INVENTAIRE, comptages);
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
  return { texte: avecSigne(ecart), classe: ecart > 0 ? "ecart-plus" : "ecart-moins" };
}

// Le HTML d'une ligne d'inventaire
function ligneInventaire(produit, index) {
  const comptage = comptages[produit.nom] || { lots: "", bouteilles: "" };
  const ecart = ecartInventaire(produit);
  const stockAppli = texteStock(produit);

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
        <span class="nom">${proteger(produit.nom)}</span>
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
  remplirFiltreFournisseurs(filtreInventaire);
  listeInventaire.innerHTML = groupesParFournisseur(filtreInventaire.value, null, ligneInventaire);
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

// Valider l'inventaire
const confirmationInventaire = creerConfirmation(boutonValiderInventaire);

boutonValiderInventaire.addEventListener("click", function () {
  const aValider = produits.filter(function (produit) {
    return totalCompte(produit) !== null;
  });
  if (aValider.length === 0) {
    messageInventaire.textContent = "Aucun produit compté pour l'instant.";
    return;
  }
  if (!confirmationInventaire.confirmer("Sûr ? " + aValider.length + " produit(s) mis à jour. Cliquer encore pour valider")) {
    return;
  }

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

// Effacer tous les comptages sans rien valider
const confirmationEffacerInventaire = creerConfirmation(boutonEffacerInventaire);

boutonEffacerInventaire.addEventListener("click", function () {
  if (!confirmationEffacerInventaire.confirmer("Sûr ? Cliquer encore pour tout effacer")) {
    return;
  }

  comptages = {};
  enregistrerComptages();
  afficherInventaire();
  messageInventaire.textContent = "Comptages effacés : le stock n'a pas changé.";
});
