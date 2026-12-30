// =====================================================================
// RAPPORT.JS - LE RÉCAPITULATIF MENSUEL EN PDF (version 4.4)
// =====================================================================
// Sur la page Récapitulatifs, chaque mois a un bouton "PDF pour le patron".
// Le PDF reprend le récapitulatif et ajoute les montants en euros :
// - ce qui a été acheté (livraisons × prix d'achat), par fournisseur ;
// - ce qui est sorti (ventes), au prix d'achat ;
// - les pertes et la casse ;
// - la valeur du stock en fin de mois ;
// - les produits qui "dorment" (du stock, mais aucune vente du mois) : de l'argent immobilisé.
// Le PDF est fabriqué dans l'appareil (outil jsPDF, chargé depuis internet la première fois),
// puis proposé au partage (e-mail, WhatsApp...) ou téléchargé.

const OUTIL_PDF_JSPDF = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const OUTIL_PDF_TABLEAUX = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js";

// Les montants dans le PDF : "1 234,50 €" (on remplace l'espace spécial par un espace simple,
// que la police du PDF sait afficher)
function eurosPDF(montant) {
  return enEuros(montant).replace(/[\u202f\u00a0]/g, " ");
}

// Le prix d'achat actuel d'un produit (0 s'il n'est pas connu)
function prixDe(nom) {
  const produit = produits.find(function (p) { return p.nom === nom; });
  return produit && produit.prixAchat ? produit.prixAchat : 0;
}

function fournisseurDe(nom) {
  const produit = produits.find(function (p) { return p.nom === nom; });
  return produit ? produit.fournisseur : "Produit supprimé";
}

// Les chiffres du rapport, à partir d'un récapitulatif (celui du mois en cours ou un mois rangé)
function chiffresDuRapport(recap) {
  const sansPrix = new Set();
  function valeur(nom, quantite) {
    const prix = prixDe(nom);
    if (!prix) {
      sansPrix.add(nom);
    }
    return quantite * prix;
  }

  const ventes = recap.ventesParProduit.map(function (l) {
    return { produit: l.produit, quantite: l.quantite, valeur: valeur(l.produit, l.quantite) };
  });
  const achatsParFournisseur = {};
  recap.livraisons.forEach(function (l) {
    const nom = fournisseurDe(l.produit);
    if (!achatsParFournisseur[nom]) {
      achatsParFournisseur[nom] = { quantite: 0, valeur: 0 };
    }
    achatsParFournisseur[nom].quantite += l.quantite;
    achatsParFournisseur[nom].valeur += valeur(l.produit, l.quantite);
  });
  const pertes = (recap.pertes || []).map(function (l) {
    return { produit: l.produit, quantite: l.quantite, valeur: valeur(l.produit, l.quantite) };
  });

  // Les produits qui dorment : du stock en fin de mois, mais aucune vente pendant le mois
  const vendus = new Set(recap.ventesParProduit.map(function (l) { return l.produit; }));
  const dormants = recap.stockFin
    .filter(function (l) { return l.quantite > 0 && !vendus.has(l.produit); })
    .map(function (l) {
      return { produit: l.produit, quantite: l.quantite, valeur: l.quantite * (l.prixAchat || prixDe(l.produit)) };
    })
    .sort(function (a, b) { return b.valeur - a.valeur || b.quantite - a.quantite; });

  // La valeur du stock par fournisseur
  const stockParFournisseur = {};
  recap.stockFin.forEach(function (l) {
    const nom = l.fournisseur || fournisseurDe(l.produit);
    stockParFournisseur[nom] = (stockParFournisseur[nom] || 0) + (l.valeur || 0);
    if (l.quantite > 0 && !l.prixAchat) {
      sansPrix.add(l.produit);
    }
  });

  function somme(liste) {
    return liste.reduce(function (total, l) { return total + l.valeur; }, 0);
  }
  return {
    ventes: ventes,
    valeurVentes: somme(ventes),
    achats: Object.entries(achatsParFournisseur)
      .map(function (e) { return { fournisseur: e[0], quantite: e[1].quantite, valeur: e[1].valeur }; })
      .sort(function (a, b) { return b.valeur - a.valeur; }),
    valeurAchats: Object.values(achatsParFournisseur).reduce(function (t, a) { return t + a.valeur; }, 0),
    pertes: pertes,
    valeurPertes: somme(pertes),
    dormants: dormants,
    stockParFournisseur: Object.entries(stockParFournisseur)
      .filter(function (e) { return e[1] > 0; })
      .sort(function (a, b) { return b[1] - a[1]; }),
    sansPrix: sansPrix.size
  };
}

// Fabriquer le PDF d'un mois et le proposer
async function telechargerRecapPDF(cle) {
  messageRecaps.className = "";
  messageRecaps.textContent = "Préparation du PDF...";
  try {
    await chargerOutil(OUTIL_PDF_JSPDF);        // chargerOutil : fonction de facture.js
    await chargerOutil(OUTIL_PDF_TABLEAUX);
  } catch (erreur) {
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Impossible de créer le PDF : vérifie ta connexion internet.";
    return;
  }

  const moisActuel = cleDuMois(new Date());
  const enCours = cle === moisActuel;
  const recap = enCours ? construireRecap(cle, true) : recaps.find(function (r) { return r.mois === cle; });
  if (!recap) {
    return;
  }
  const c = chiffresDuRapport(recap);
  const etablissement = nomEtablissementPourMessage() || "Stock du bar";

  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const marge = 14;
  let y = 18;

  // L'en-tête
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Récapitulatif " + recap.titre.toLowerCase(), marge, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  y += 7;
  doc.text(etablissement + (enCours ? "  -  mois en cours, au " + new Date().toLocaleDateString("fr-BE") : ""), marge, y);
  y += 4;

  // Les tableaux : une fonction pour les mettre les uns sous les autres
  function tableau(titre, colonnes, lignes, options) {
    if (lignes.length === 0) {
      return;
    }
    y += 8;
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(titre, marge, y);
    doc.autoTable(Object.assign({
      startY: y + 2,
      head: [colonnes],
      body: lignes,
      margin: { left: marge, right: marge },
      styles: { fontSize: 9.5, cellPadding: 1.8 },
      headStyles: { fillColor: [52, 58, 64] },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } }
    }, options || {}));
    y = doc.lastAutoTable.finalY;
  }

  // 1. Le résumé
  tableau("Résumé", ["", "Quantité", "Valeur (prix d'achat)"], [
    ["Achats (livraisons reçues)", recap.totalLivraisons + " bout.", eurosPDF(c.valeurAchats)],
    ["Sorties (ventes)", recap.totalVentes + " bout.", eurosPDF(c.valeurVentes)],
    ["Pertes et casse", (recap.totalPertes || 0) + " bout.", eurosPDF(c.valeurPertes)],
    ["Valeur du stock " + (enCours ? "actuel" : "en fin de mois"), "", eurosPDF(recap.valeurFin)]
  ], { styles: { fontSize: 10.5, cellPadding: 2.2 } });

  if (c.sansPrix > 0) {
    y += 5;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.text("Attention : " + c.sansPrix + " produit(s) n'ont pas de prix d'achat. Les montants sont donc incomplets.", marge, y);
  }

  // 2. Les achats par fournisseur
  tableau("Achats par fournisseur", ["Fournisseur", "Bouteilles", "Valeur"],
    c.achats.map(function (a) { return [a.fournisseur, a.quantite, eurosPDF(a.valeur)]; }));

  // 3. Les plus vendus
  tableau("Les 15 produits les plus sortis", ["Produit", "Bouteilles", "Valeur"],
    c.ventes.slice(0, 15).map(function (v) { return [v.produit, v.quantite, eurosPDF(v.valeur)]; }));

  // 4. Les pertes
  tableau("Pertes et casse", ["Produit", "Bouteilles", "Valeur"],
    c.pertes.map(function (p) { return [p.produit, p.quantite, eurosPDF(p.valeur)]; }));

  // 5. Les produits qui dorment
  tableau("Produits qui dorment (du stock, aucune sortie ce mois)", ["Produit", "En stock", "Valeur"],
    c.dormants.slice(0, 20).map(function (d) { return [d.produit, d.quantite, eurosPDF(d.valeur)]; }));

  // 6. La valeur du stock par fournisseur
  tableau("Valeur du stock par fournisseur", ["Fournisseur", "", "Valeur"],
    c.stockParFournisseur.map(function (e) { return [e[0], "", eurosPDF(e[1])]; }));

  // 7. Version 4.6 : le détail jour par jour, semaine par semaine
  y = ajouterDetailAuPDF(doc, cle, marge, y);

  // Le pied de page sur chaque page
  const pages = doc.getNumberOfPages();
  for (let numero = 1; numero <= pages; numero++) {
    doc.setPage(numero);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Créé le " + new Date().toLocaleDateString("fr-BE") + " avec l'appli de stock  -  page " + numero + "/" + pages,
      marge, 290);
  }

  // Le fichier : on propose de le partager (iPhone : e-mail, WhatsApp...) ; sinon on le télécharge
  const nomFichier = "recap-" + cle + "-" + etablissement.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".pdf";
  const fichier = new File([doc.output("blob")], nomFichier, { type: "application/pdf" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
      await navigator.share({ files: [fichier], title: "Récapitulatif " + recap.titre });
      messageRecaps.className = "succes";
      messageRecaps.textContent = "PDF prêt.";
      return;
    }
  } catch (erreur) {
    if (erreur && erreur.name === "AbortError") {
      messageRecaps.textContent = "";   // partage annulé par l'utilisateur
      return;
    }
  }
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(fichier);
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(function () { URL.revokeObjectURL(lien.href); }, 10000);
  messageRecaps.className = "succes";
  messageRecaps.textContent = "PDF téléchargé : " + nomFichier;
}

// Un bouton "PDF pour le patron" à côté de chaque "Télécharger en Excel"
// (on enveloppe carteRecap de app.js pour ajouter le bouton, sans modifier ce fichier)
const carteRecapSansPDF = carteRecap;
carteRecap = function (recap, enCours) {
  return carteRecapSansPDF(recap, enCours).replace(
    `<button type="button" data-recap="${recap.mois}">Télécharger en Excel</button>`,
    `<button type="button" data-recap-pdf="${recap.mois}">PDF pour le patron</button>
      <button type="button" class="bouton-secondaire" data-recap="${recap.mois}">Télécharger en Excel</button>`);
};

listeRecaps.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-recap-pdf]");
  if (bouton) {
    telechargerRecapPDF(bouton.dataset.recapPdf);
  }
});


// =====================================================================
// LE DÉTAIL JOUR PAR JOUR (version 4.6)
// =====================================================================
// Pour chaque semaine du mois, chaque jour : la liste des produits sortis (« Aperol : 1 »,
// « Baileys : 1 »...), le total du jour, puis le total de la semaine.
// Calculé à partir de l'historique (les lignes "Vente").

// Le nom d'un jour : "lundi 07/12/2026"
function nomDuJour(date) {
  return date.toLocaleDateString("fr-BE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
}

// Renvoie [{ lundi, jours: [{ date, produits: [{ nom, quantite, valeur }], total, valeur }], total, valeur }]
function detailJourParJour(cle) {
  const morceaux = cle.split("-");
  const debut = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);
  const fin = new Date(Number(morceaux[0]), Number(morceaux[1]), 1);
  const dernierJour = new Date(Math.min(fin - 1, Date.now()));

  // Les ventes, rangées par jour puis par produit : { "2026-12-07": { "Aperol": 2 } }
  const parJour = {};
  mouvements.forEach(function (m) {
    const date = new Date(m.date);
    if (m.type !== "Vente" || date < debut || date >= fin) {
      return;
    }
    const cleJour = date.toLocaleDateString("fr-CA");
    parJour[cleJour] = parJour[cleJour] || {};
    parJour[cleJour][m.produit] = (parJour[cleJour][m.produit] || 0) + Math.abs(m.ecart);
  });

  // Tous les jours du mois (jusqu'à aujourd'hui pour le mois en cours), regroupés par semaine
  const semaines = [];
  for (let jour = new Date(debut); jour <= dernierJour; jour.setDate(jour.getDate() + 1)) {
    const lundi = lundiDe(jour).toLocaleDateString("fr-CA");
    let semaine = semaines[semaines.length - 1];
    if (!semaine || semaine.lundi !== lundi) {
      semaine = { lundi: lundi, jours: [], total: 0, valeur: 0 };
      semaines.push(semaine);
    }
    const ventes = parJour[jour.toLocaleDateString("fr-CA")] || {};
    const produitsDuJour = Object.keys(ventes).sort(function (a, b) { return a.localeCompare(b, "fr"); })
      .map(function (nom) {
        return { nom: nom, quantite: ventes[nom], valeur: ventes[nom] * prixDe(nom) };
      });
    const total = produitsDuJour.reduce(function (t, l) { return t + l.quantite; }, 0);
    const valeur = produitsDuJour.reduce(function (t, l) { return t + l.valeur; }, 0);
    semaine.jours.push({ date: new Date(jour), produits: produitsDuJour, total: total, valeur: valeur });
    semaine.total += total;
    semaine.valeur += valeur;
  }
  return semaines;
}

function titreSemaine(semaine) {
  const lundi = new Date(semaine.lundi + "T00:00:00");
  return "Semaine du " + lundi.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Les lignes de l'onglet Excel "Détail jour par jour"
function lignesExcelDetail(cle) {
  const lignes = [];
  function ligne(semaine, jour, produit, quantite, valeur) {
    lignes.push({ "Semaine": semaine, "Jour": jour, "Produit": produit, "Bouteilles": quantite,
      "Valeur au prix d'achat (€)": valeur === "" ? "" : Math.round(valeur * 100) / 100 });
  }
  detailJourParJour(cle).forEach(function (semaine) {
    const titre = titreSemaine(semaine);
    semaine.jours.forEach(function (jour) {
      const nom = nomDuJour(jour.date);
      if (jour.produits.length === 0) {
        ligne(titre, nom, "Aucune sortie", 0, "");
        return;
      }
      jour.produits.forEach(function (p) {
        ligne(titre, nom, p.nom, p.quantite, p.valeur);
      });
      ligne(titre, nom, "TOTAL DU JOUR", jour.total, jour.valeur);
    });
    ligne(titre, "", "TOTAL DE LA SEMAINE", semaine.total, semaine.valeur);
    lignes.push({});   // une ligne vide entre deux semaines, pour la lisibilité
  });
  return lignes;
}

// La partie "Détail jour par jour" du PDF : un tableau par semaine
function ajouterDetailAuPDF(doc, cle, marge, y) {
  const gras = { fontStyle: "bold" };
  const fondJour = { fillColor: [233, 236, 239], fontStyle: "bold" };
  let premier = true;   // la première semaine écrite : nouvelle page et titre de la partie
  detailJourParJour(cle).forEach(function (semaine) {
    const lignes = [];
    semaine.jours.forEach(function (jour) {
      if (jour.produits.length === 0) {
        return;   // dans le PDF, on n'écrit pas les jours sans sortie (le PDF reste court)
      }
      lignes.push([{ content: nomDuJour(jour.date), colSpan: 3, styles: fondJour }]);
      jour.produits.forEach(function (p) {
        lignes.push(["   " + p.nom, p.quantite, eurosPDF(p.valeur)]);
      });
      lignes.push([{ content: "Total du jour", styles: gras }, { content: jour.total, styles: gras },
        { content: eurosPDF(jour.valeur), styles: gras }]);
    });
    if (lignes.length === 0) {
      return;
    }
    lignes.push([{ content: "TOTAL DE LA SEMAINE", styles: gras }, { content: semaine.total, styles: gras },
      { content: eurosPDF(semaine.valeur), styles: gras }]);

    y += 8;
    if (y > 250 || premier) {
      doc.addPage();   // le détail commence sur une nouvelle page
      y = 18;
    }
    if (premier) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("Détail jour par jour", marge, y);
      y += 8;
      premier = false;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(titreSemaine(semaine), marge, y);
    doc.autoTable({
      startY: y + 2,
      head: [["Produit", "Bouteilles", "Valeur"]],
      body: lignes,
      margin: { left: marge, right: marge },
      styles: { fontSize: 9.5, cellPadding: 1.6 },
      headStyles: { fillColor: [52, 58, 64] },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } }
    });
    y = doc.lastAutoTable.finalY;
  });
  return y;
}
