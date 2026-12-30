// =====================================================================
// PRODUITS.JS - LES CALCULS SUR LES PRODUITS (lots, seuils, quantité à commander)
// =====================================================================
// RETROUVER ET TRIER LES PRODUITS
function produitParNom(nom) {
  return produits.find(function (p) { return p.nom === nom; });
}

// Pour trier de A à Z
function parNom(a, b) {
  return a.nom.localeCompare(b.nom, "fr");
}

// Les produits d'un fournisseur, de A à Z, avec leur position dans la liste (utile pour les boutons) :
// [{ produit, index }]. "garder" (facultatif) : une fonction qui choisit les produits à garder.
function produitsDuFournisseur(nomFournisseur, garder) {
  return produits.map(function (produit, index) {
    return { produit: produit, index: index };
  }).filter(function (element) {
    return element.produit.fournisseur === nomFournisseur && (!garder || garder(element.produit));
  }).sort(function (a, b) {
    return parNom(a.produit, b.produit);
  });
}

function nombreDeProduits(nomFournisseur) {
  return produits.filter(function (p) { return p.fournisseur === nomFournisseur; }).length;
}

// Les produits à commander chez un fournisseur, de A à Z
function produitsACommander(nomFournisseur) {
  return produits.filter(function (produit) {
    return produit.fournisseur === nomFournisseur && estACommander(produit);
  }).sort(parNom);
}

// Remplir une liste déroulante "Tous les fournisseurs / Avina (12) / ..." en gardant le choix en cours
function remplirFiltreFournisseurs(liste) {
  const choix = liste.value;
  liste.innerHTML = `<option value="">Tous les fournisseurs</option>` + fournisseurs.map(function (f) {
    const nombre = nombreDeProduits(f.nom);
    return nombre > 0 ? `<option value="${proteger(f.nom)}">${proteger(f.nom)} (${nombre})</option>` : "";
  }).join("");
  liste.value = choix;
}

// Le HTML des produits regroupés par fournisseur (inventaire et réglage rapide).
// "nomChoisi" : un seul fournisseur, ou "" pour tous. "dessinerLigne" : la fonction qui fabrique une ligne.
function groupesParFournisseur(nomChoisi, garder, dessinerLigne) {
  return fournisseurs.map(function (fournisseur) {
    if (nomChoisi !== "" && fournisseur.nom !== nomChoisi) {
      return "";
    }
    const duGroupe = produitsDuFournisseur(fournisseur.nom, garder);
    if (duGroupe.length === 0) {
      return "";
    }
    return `<section class="groupe"><div class="groupe-titre"><h3>${proteger(fournisseur.titre)}</h3></div>` +
      duGroupe.map(function (e) { return dessinerLigne(e.produit, e.index); }).join("") + `</section>`;
  }).join("");
}

// RENOMMER UN PRODUIT
// Le nom est ce qui relie un produit à tout le reste (historique, récapitulatifs, photo, prix...) :
// quand il change, tout doit suivre.
function renommerProduit(produit, nouveauNom) {
  const ancienNom = produit.nom;
  if (ancienNom === nouveauNom) {
    return;
  }
  // Une liste de lignes : [{ produit: "Aperol", ... }]
  function renommerLignes(lignes) {
    (lignes || []).forEach(function (ligne) {
      if (ligne.produit === ancienNom) {
        ligne.produit = nouveauNom;
      }
    });
  }
  // Un objet rangé par nom : { "Aperol": ... }
  function renommerCle(objet) {
    if (ancienNom in objet) {
      objet[nouveauNom] = objet[ancienNom];
      delete objet[ancienNom];
    }
  }

  produit.nom = nouveauNom;
  renommerLignes(mouvements);
  recaps.forEach(function (recap) {
    [recap.ventesParProduit, recap.livraisons, recap.pertes, recap.stockFin].forEach(renommerLignes);
  });
  [comptages, recus, changementsReglage, prixConnus].forEach(renommerCle);
  enregistrerComptages();

  const photos = charger(CLE_PHOTOS, {});
  renommerCle(photos);
  ecrireDonnee(CLE_PHOTOS, photos);

  const historiquePrix = lireHistoriquePrix();
  renommerLignes(historiquePrix);
  ecrireDonnee(CLE_HISTORIQUE_PRIX, historiquePrix);

  const correspondances = charger(CLE_CORRESPONDANCES, {});
  Object.keys(correspondances).forEach(function (cle) {
    if (correspondances[cle] === ancienNom) {
      correspondances[cle] = nouveauNom;
    }
  });
  ecrireDonnee(CLE_CORRESPONDANCES, correspondances);
}

// LE TYPE DE COMMANDE D'UN PRODUIT : "bouteille", "casier" ou "carton"
// Les anciens produits n'ont pas de typeLot : avec un nombre par casier => "casier", sinon => "bouteille".
function typeDuLot(produit) {
  if (produit.typeLot) {
    return produit.typeLot;
  }
  return produit.parCasier ? "casier" : "bouteille";
}

// Le produit est-il commandé en casiers ou cartons (avec un nombre de bouteilles dedans) ?
function estParLot(produit) {
  return Boolean(produit.parCasier) && typeDuLot(produit) !== "bouteille";
}

// LE SEUIL EN BOUTEILLES
// Pour un produit commandé par casier ou carton, le seuil est en lots : on le convertit en bouteilles.
// Ex. : Jupiler, seuil 2, 24 par casier => 48 bouteilles.
function seuilEnBouteilles(produit) {
  const seuil = produit.seuil || 0;   // "|| 0" : si le produit n'a pas de seuil, on prend 0
  if (estParLot(produit)) {
    return seuil * produit.parCasier;
  }
  return seuil;
}

// UN PRODUIT EST-IL À COMMANDER ?
// Oui si son stock est SOUS son seuil (seuil 2 : à commander à 1 ou 0, pas à 2),
// et toujours quand il est à zéro, même sans seuil.
function estACommander(produit) {
  return produit.quantite === 0 || produit.quantite < seuilEnBouteilles(produit);
}

// Le nom du lot : "casier", "carton" ou "bouteille", avec un "s" si besoin
function nomDuLot(produit, nombre) {
  return typeDuLot(produit) + (nombre > 1 ? "s" : "");
}

// Une quantité dans l'unité du produit : "2 casiers", "1 carton" ou "3" (bouteilles).
// Sert pour le seuil et le stock idéal.
function texteDansLUnite(produit, nombre) {
  return estParLot(produit) ? nombre + " " + nomDuLot(produit, nombre) : String(nombre);
}

function texteSeuil(produit) {
  return texteDansLUnite(produit, produit.seuil);
}

function texteIdeal(produit) {
  return texteDansLUnite(produit, produit.stockIdeal);
}

// La taille d'une unité : 24 pour un casier de 24, 6 pour un carton de 6, 1 pour une bouteille
function tailleUnite(produit) {
  return estParLot(produit) ? produit.parCasier : 1;
}

// Le nom de l'unité, au pluriel : "cartons", "casiers" ou "bout."
function nomUnite(produit) {
  return estParLot(produit) ? nomDuLot(produit, 2) : "bout.";
}

// Le stock en texte court : "2 casiers + 5 bouteilles" ou "3 bout."
function texteStock(produit) {
  return estParLot(produit) ? texteEnLots(produit) : produit.quantite + " bout.";
}

// Le stock écrit en lots : "2 casiers + 5 bouteilles", "1 carton", "3 bouteilles" ou "Vide"
function texteEnLots(produit) {
  const morceaux = [];
  // Math.floor arrondit vers le bas : 50 bouteilles / 24 = 2 casiers complets
  const lotsComplets = Math.floor(produit.quantite / produit.parCasier);
  // % donne le reste de la division : 50 - (2 x 24) = 2 bouteilles
  const bouteillesEnPlus = produit.quantite % produit.parCasier;
  if (lotsComplets > 0) {
    morceaux.push(lotsComplets + " " + nomDuLot(produit, lotsComplets));
  }
  if (bouteillesEnPlus > 0) {
    morceaux.push(bouteillesEnPlus + (bouteillesEnPlus === 1 ? " bouteille" : " bouteilles"));
  }
  if (morceaux.length === 0) {
    return "Vide";
  }
  return morceaux.join(" + ");
}

// LA QUANTITÉ SUGGÉRÉE À COMMANDER
// Renvoie le nombre de LOTS à commander (casiers ou cartons), ou de bouteilles pour un produit à la bouteille.
function quantiteSuggeree(produit) {
  const taille = tailleUnite(produit);

  // L'objectif, en bouteilles :
  // - avec un stock idéal : remonter jusqu'au stock idéal ;
  // - sans stock idéal : juste de quoi ne plus être "à commander" (au moins le seuil, et au moins 1).
  let objectif;
  if (produit.stockIdeal) {
    objectif = produit.stockIdeal * taille;
  } else {
    objectif = Math.max(seuilEnBouteilles(produit), 1);
  }

  const manque = objectif - produit.quantite;
  // Math.ceil arrondit vers le HAUT : il manque 30 bouteilles, casier de 24 => 2 casiers
  // Sécurité : au moins 1 (ex. : stock idéal mal réglé, plus petit que le seuil)
  return Math.max(1, Math.ceil(manque / taille));
}

// Le texte de la suggestion : "2 cartons", "1 casier" ou "3 bouteilles"
function texteSuggestion(produit) {
  const lots = quantiteSuggeree(produit);
  if (estParLot(produit)) {
    return lots + " " + nomDuLot(produit, lots);
  }
  return lots + (lots === 1 ? " bouteille" : " bouteilles");
}

// La valeur d'un produit en stock : quantité x prix d'une bouteille (0 si pas de prix)
function valeurDuProduit(produit) {
  return produit.quantite * (produit.prixAchat || 0);
}
