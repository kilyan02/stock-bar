// =====================================================================
// PERTES.JS - LES PERTES ET LA CASSE
// =====================================================================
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
        ${proteger(produit.nom)} <span class="aide">(${produit.quantite} en stock)</span></button>`);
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
    const produit = produitParNom(element[0]);
    if (produit && produit.prixAchat) {
      total = total + element[1] * produit.prixAchat;
    }
  });
  return arrondirCentimes(total);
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
    html += `<div class="ligne-accueil"><span class="aide">${proteger(element[0])}</span><span>${element[1]}</span></div>`;
  });
  pertesResume.innerHTML = html;
}
