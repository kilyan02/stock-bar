// =====================================================================
// LIVRAISON.JS - LA LIVRAISON REÇUE
// =====================================================================
// On choisit le fournisseur, on indique ce qu'on a reçu (en cartons, casiers ou bouteilles),
// et on valide : toutes les quantités sont ajoutées d'un coup, et la commande en attente est effacée.

// Ce qui a été saisi, par nom de produit, dans l'unité du produit (cartons, casiers ou bouteilles).
// Ex. : { "Bardolino - Aldo Adami": 1, "Sambuca": 2 }
let recus = {};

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
  const stock = texteStock(produit);
  const conseil = estACommander(produit) ? ` · commande prévue : ${texteSuggestion(produit)}` : "";
  return `
    <div class="ligne-livraison ${n > 0 ? "recu" : ""}" id="ligne-livraison-${index}">
      <div class="infos-inventaire">
        <span class="nom">${proteger(produit.nom)}</span>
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
    return `<option value="${proteger(f.nom)}">${proteger(f.titre)}</option>`;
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
  const prevus = produitsDuFournisseur(nomFournisseur, estACommander);
  const autres = produitsDuFournisseur(nomFournisseur, function (produit) { return !estACommander(produit); });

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
  confirmationLivraison.annuler();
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
  confirmationLivraison.annuler();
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
  confirmationLivraison.annuler();
  afficherLivraison();
});

// Valider (en deux clics, avec le résumé)
const confirmationLivraison = creerConfirmation(boutonValiderLivraison);

boutonValiderLivraison.addEventListener("click", function () {
  const t = totauxLivraison();
  if (t.produits === 0) {
    messageLivraison.className = "attention";
    messageLivraison.textContent = "Indique d'abord ce que tu as reçu (boutons + ou « Remplir avec la commande prévue »).";
    return;
  }
  if (!confirmationLivraison.confirmer("Sûr ? " + t.bouteilles + " bouteille(s). Appuie encore pour valider")) {
    return;
  }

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
