// =====================================================================
// RECAPS.JS - LES RÉCAPITULATIFS MENSUELS (affichage et Excel)
// =====================================================================
// La "clé" d'un mois : "2026-11" pour novembre 2026 (padStart ajoute le 0 devant 1 à 9)
function cleDuMois(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

// Le début et la fin d'un mois : "2026-11" => le 1er novembre à 0 h, et le 1er décembre à 0 h
function limitesDuMois(cle) {
  const morceaux = cle.split("-").map(Number);   // [2026, 11]
  return {
    debut: new Date(morceaux[0], morceaux[1] - 1, 1),
    fin: new Date(morceaux[0], morceaux[1], 1)
  };
}

// Le titre d'un mois : "2026-11" => "Novembre 2026"
function titreDuMois(cle) {
  return majuscule(limitesDuMois(cle).debut.toLocaleDateString("fr-BE", { month: "long", year: "numeric" }));
}

function estLeMoisEnCours(cle) {
  return cle === cleDuMois(new Date());
}

// Le récapitulatif d'un mois : calculé en direct pour le mois en cours, sinon celui qui est rangé
function recapDuMois(cle) {
  return estLeMoisEnCours(cle)
    ? construireRecap(cle, true)
    : recaps.find(function (r) { return r.mois === cle; });
}

// Le lundi de la semaine d'une date (pour regrouper les ventes par semaine)
function lundiDe(date) {
  const lundi = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const jour = (lundi.getDay() + 6) % 7;   // lundi = 0, mardi = 1, ..., dimanche = 6
  lundi.setDate(lundi.getDate() - jour);
  return lundi;
}

// Fabriquer le récapitulatif d'un mois à partir de l'historique.
// "enCours" = true pour le mois actuel (calculé en direct, pas rangé).
function construireRecap(cle, enCours) {
  const limites = limitesDuMois(cle);
  const debut = limites.debut;
  const fin = limites.fin;

  // Les compteurs, préparés jour par jour (du 1er jusqu'à la fin du mois, ou jusqu'à aujourd'hui)
  const ventesParJour = {};       // ex. : { "2026-11-06": 12 }
  const ventesParSemaine = {};    // ex. : { "2026-11-03": 45 } (clé = le lundi)
  const ventesParProduit = {};    // ex. : { "Aperol": 5 }
  const livraisonsParProduit = {};
  const dernierJour = enCours ? new Date() : new Date(fin - 1);
  for (let jour = new Date(debut); jour <= dernierJour; jour.setDate(jour.getDate() + 1)) {
    ventesParJour[cleDuJour(jour)] = 0;
    ventesParSemaine[cleDuJour(lundiDe(jour))] = 0;
  }

  let totalVentes = 0;
  let totalLivraisons = 0;
  let totalPertes = 0;                // version 3.0
  const pertesParProduit = {};

  mouvements.forEach(function (mouvement) {
    const date = new Date(mouvement.date);
    if (date < debut || date >= fin) {
      return;   // ce mouvement n'est pas dans ce mois
    }
    if (mouvement.type === "Vente") {
      const nombre = Math.abs(mouvement.ecart);
      totalVentes = totalVentes + nombre;
      const cleJour = cleDuJour(date);
      const cleSemaine = cleDuJour(lundiDe(date));
      ventesParJour[cleJour] = (ventesParJour[cleJour] || 0) + nombre;
      ventesParSemaine[cleSemaine] = (ventesParSemaine[cleSemaine] || 0) + nombre;
      ventesParProduit[mouvement.produit] = (ventesParProduit[mouvement.produit] || 0) + nombre;
    }
    if (mouvement.type === "Perte") {
      const perdu = Math.abs(mouvement.ecart);
      totalPertes = totalPertes + perdu;
      pertesParProduit[mouvement.produit] = (pertesParProduit[mouvement.produit] || 0) + perdu;
    }
    if (mouvement.type === "Livraison") {
      totalLivraisons = totalLivraisons + mouvement.ecart;
      livraisonsParProduit[mouvement.produit] = (livraisonsParProduit[mouvement.produit] || 0) + mouvement.ecart;
    }
  });

  // Le stock à la fin du mois. Si le récapitulatif est fait quelques jours plus tard,
  // on "remonte le temps" : stock actuel MOINS ce qui a bougé depuis la fin du mois.
  const stockFin = produits.map(function (produit) {
    let quantite = produit.quantite;
    mouvements.forEach(function (mouvement) {
      if (mouvement.produit === produit.nom && new Date(mouvement.date) >= fin) {
        quantite = quantite - mouvement.ecart;
      }
    });
    quantite = Math.max(0, quantite);   // jamais négatif
    const prix = produit.prixAchat || 0;
    return {
      produit: produit.nom,
      fournisseur: produit.fournisseur,
      quantite: quantite,
      prixAchat: prix,
      valeur: arrondirCentimes(quantite * prix)
    };
  });
  const valeurFin = stockFin.reduce(function (total, ligne) {
    return total + ligne.valeur;   // reduce additionne toutes les valeurs
  }, 0);

  // On transforme les compteurs en listes triées (plus faciles à afficher et à mettre dans Excel)
  function enListe(objet, nomCle, nomValeur) {
    return Object.entries(objet).map(function (element) {
      const ligne = {};
      ligne[nomCle] = element[0];
      ligne[nomValeur] = element[1];
      return ligne;
    });
  }
  function duPlusGrandAuPlusPetit(a, b) {
    return b.quantite - a.quantite;
  }

  return {
    mois: cle,
    titre: titreDuMois(cle),
    creeLe: new Date().toISOString(),
    totalVentes: totalVentes,
    totalLivraisons: totalLivraisons,
    valeurFin: arrondirCentimes(valeurFin),
    ventesParJour: enListe(ventesParJour, "jour", "quantite"),
    ventesParSemaine: enListe(ventesParSemaine, "lundi", "quantite"),
    ventesParProduit: enListe(ventesParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    livraisons: enListe(livraisonsParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    totalPertes: totalPertes,
    valeurPertes: valeurDesPertes(pertesParProduit),
    pertes: enListe(pertesParProduit, "produit", "quantite").sort(duPlusGrandAuPlusPetit),
    stockFin: stockFin
  };
}

// Au démarrage : créer les récapitulatifs des mois terminés qui n'en ont pas encore
function verifierRecaps() {
  const moisActuel = cleDuMois(new Date());

  // Les mois présents dans l'historique (un "Set" garde chaque valeur une seule fois)
  const moisVus = new Set();
  mouvements.forEach(function (mouvement) {
    moisVus.add(cleDuMois(new Date(mouvement.date)));
  });

  let nouveaux = 0;
  moisVus.forEach(function (cle) {
    const dejaFait = recaps.some(function (recap) {
      return recap.mois === cle;
    });
    // Seulement les mois TERMINÉS (avant le mois actuel) ; les clés "2026-10" se comparent comme du texte
    if (!dejaFait && cle < moisActuel) {
      recaps.push(construireRecap(cle, false));
      nouveaux = nouveaux + 1;
    }
  });

  if (nouveaux > 0) {
    // Le plus récent en premier, et pas plus de MAX_RECAPS
    recaps.sort(function (a, b) {
      return b.mois.localeCompare(a.mois);
    });
    recaps.length = Math.min(recaps.length, MAX_RECAPS);
    enregistrerTout();
  }
}

// Le HTML d'un récapitulatif sur la page
function carteRecap(recap, enCours) {
  const badge = enCours ? `<span class="badge-en-cours">En cours</span>` : "";

  const semaines = recap.ventesParSemaine.map(function (ligne) {
    const lundi = new Date(ligne.lundi + "T00:00:00");
    return `<div class="ligne-accueil"><span>Semaine du ${texteJourMois(lundi)}</span><span>${ligne.quantite} vendu(s)</span></div>`;
  }).join("");

  let plusVendus = recap.ventesParProduit.slice(0, 5).map(function (ligne) {
    return `<div class="ligne-accueil"><span>${proteger(ligne.produit)}</span><span>${ligne.quantite}</span></div>`;
  }).join("");
  if (plusVendus === "") {
    plusVendus = `<p class="aide">Aucune vente enregistrée.</p>`;
  }

  return `
    <section class="carte">
      <h2>${proteger(recap.titre)}${badge}</h2>
      <div class="mini-chiffres">
        <div><strong>${recap.totalVentes}</strong><span>bouteilles vendues</span></div>
        <div><strong>${recap.totalLivraisons}</strong><span>bouteilles livrées</span></div>
        <div><strong>${enEuros(recap.valeurFin)}</strong><span>stock ${enCours ? "actuel" : "fin de mois"}</span></div>
      </div>
      ${recap.totalPertes ? `<p class="aide">Pertes et casse : ${recap.totalPertes} bouteille(s)${recap.valeurPertes ? " (" + enEuros(recap.valeurPertes) + ")" : ""}</p>` : ""}
      <p class="titre-partie">Ventes par semaine</p>
      ${semaines}
      <p class="titre-partie">Les plus vendus</p>
      ${plusVendus}
      <button type="button" data-recap-pdf="${recap.mois}">PDF pour le patron</button>
      <button type="button" class="bouton-secondaire" data-recap="${recap.mois}">Télécharger en Excel</button>
    </section>
  `;
}

// La page Récapitulatifs : le mois en cours (calculé en direct), puis les mois rangés
function afficherRecaps() {
  const moisActuel = cleDuMois(new Date());
  let html = carteRecap(construireRecap(moisActuel, true), true);
  recaps.forEach(function (recap) {
    html += carteRecap(recap, false);
  });
  listeRecaps.innerHTML = html;
}

// Fabriquer le fichier Excel d'un récapitulatif (avec la bibliothèque SheetJS) et le proposer
async function telechargerRecapExcel(cle) {
  messageRecaps.textContent = "";
  messageRecaps.className = "";

  if (!excelDisponible()) {
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Impossible de créer le fichier Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }

  const recap = recapDuMois(cle);
  if (!recap) {
    return;
  }

  // Chaque onglet = une liste de lignes ; les noms des propriétés deviennent les titres de colonnes
  const classeur = XLSX.utils.book_new();
  const onglets = {
    "Résumé": [
      { "Information": "Mois", "Valeur": recap.titre },
      { "Information": "Bouteilles vendues", "Valeur": recap.totalVentes },
      { "Information": "Bouteilles livrées", "Valeur": recap.totalLivraisons },
      { "Information": "Valeur du stock HTVA (€)", "Valeur": recap.valeurFin }
    ],
    // Version 4.7 : une grille par semaine (produits × jours) et les sorties par catégorie (voir rapport.js)
    "Détail par semaine": feuilleExcelSemaines(cle),
    "Par catégorie": feuilleExcelCategories(recap),
    "Par jour": recap.ventesParJour.map(function (l) {
      return { "Jour": new Date(l.jour + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    "Par semaine": recap.ventesParSemaine.map(function (l) {
      return { "Semaine du lundi": new Date(l.lundi + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    // Version 4.8 : avec la catégorie, rangé par catégorie (voir rapport.js)
    "Par produit": feuilleExcelParProduit(recap),

    "Livraisons": recap.livraisons.map(function (l) {
      return { "Produit": l.produit, "Bouteilles reçues": l.quantite };
    }),
    "Pertes": (recap.pertes || []).map(function (l) {
      return { "Produit": l.produit, "Bouteilles perdues": l.quantite };
    }),
    "Stock fin de mois": recap.stockFin.map(function (l) {
      return {
        "Produit": l.produit,
        "Fournisseur": l.fournisseur,
        "Quantité": l.quantite,
        "Prix d'achat HTVA (€)": l.prixAchat,
        "Valeur HTVA (€)": l.valeur
      };
    })
  };
  Object.entries(onglets).forEach(function (element) {
    // Un onglet déjà mis en forme (tableau de lignes) : on le prend tel quel, avec ses largeurs de colonnes
    if (element[1] && element[1].aoa) {
      const feuille = XLSX.utils.aoa_to_sheet(element[1].aoa.length ? element[1].aoa : [["Rien pour ce mois"]]);
      feuille["!cols"] = element[1].cols;
      XLSX.utils.book_append_sheet(classeur, feuille, element[0]);
      return;
    }
    const lignes = element[1].length > 0 ? element[1] : [{ "Info": "Rien pour ce mois" }];
    XLSX.utils.book_append_sheet(classeur, XLSX.utils.json_to_sheet(lignes), element[0]);
  });

  // XLSX.write fabrique les octets du fichier Excel
  const octets = XLSX.write(classeur, { bookType: "xlsx", type: "array" });
  // Nom du fichier sans accents : "Stock-decembre-2026.xlsx"
  const nomMois = sansAccents(recap.titre).replace(" ", "-");
  try {
    await proposerFichier("Stock-" + nomMois + ".xlsx", octets, TYPE_EXCEL);

  } catch (erreur) {
    console.log(erreur);
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Le fichier n'a pas été téléchargé.";
  }
}

// Un seul écouteur pour tous les boutons "PDF pour le patron" et "Télécharger en Excel"
listeRecaps.addEventListener("click", function (evenement) {
  const boutonPDF = evenement.target.closest("[data-recap-pdf]");
  const boutonExcel = evenement.target.closest("[data-recap]");
  if (boutonPDF) {
    telechargerRecapPDF(boutonPDF.dataset.recapPdf);   // voir rapport.js
  } else if (boutonExcel) {
    telechargerRecapExcel(boutonExcel.dataset.recap);
  }
});
