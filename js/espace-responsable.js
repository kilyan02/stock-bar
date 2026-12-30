// =====================================================================
// ESPACE-RESPONSABLE.JS - L'ESPACE RESPONSABLE (valeur du stock, ventes, pertes)
// =====================================================================
// (Le rappel de sauvegarde, lui, reste sur l'accueil.)
function afficherEspaceResponsable() {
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
      htmlValeurs += `<div class="ligne-accueil"><span>${proteger(fournisseur.nom)}</span><span>${enEuros(valeur)}</span></div>`;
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
      return `<div class="ligne-accueil"><span>${proteger(element[0])}</span><span>${element[1]} vendu(s)</span></div>`;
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
