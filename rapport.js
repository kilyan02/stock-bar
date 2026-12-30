// =====================================================================
// RAPPORT.JS - LE RÉCAPITULATIF MENSUEL EN PDF (version 4.7)
// =====================================================================
// Sur la page Récapitulatifs, chaque mois a un bouton "PDF pour le patron".
// Page 1, l'essentiel en euros :
// - 4 chiffres : ce qui est sorti, ce qui a été acheté, les pertes, la valeur du stock ;
// - les sorties par catégorie (apéritifs, bières, vins...) : on voit QUOI est sorti ;
// - le top 10 des produits, les achats par fournisseur, les pertes, les produits qui dorment.
// Pages suivantes, une grille par semaine : une ligne par produit (rangés par catégorie),
// une colonne par jour (lun., mar., ...) et le total. Chaque produit n'apparaît qu'une fois par semaine.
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

// La catégorie d'un produit (ou "Produit supprimé" s'il n'existe plus)
function categorieDe(nom) {
  const produit = produits.find(function (p) { return p.nom === nom; });
  return produit ? (produit.categorie || "Autres") : "Produit supprimé";
}

// Trier des noms de catégories dans l'ordre habituel (celui des onglets du mode tablette)
function ordreCategorie(a, b) {
  const ia = ORDRE_CATEGORIES.indexOf(a) === -1 ? 99 : ORDRE_CATEGORIES.indexOf(a);
  const ib = ORDRE_CATEGORIES.indexOf(b) === -1 ? 99 : ORDRE_CATEGORIES.indexOf(b);
  return ia - ib || a.localeCompare(b, "fr");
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

  // Les sorties par catégorie
  const parCategorie = {};
  ventes.forEach(function (v) {
    const categorie = categorieDe(v.produit);
    parCategorie[categorie] = parCategorie[categorie] || { categorie: categorie, quantite: 0, valeur: 0 };
    parCategorie[categorie].quantite += v.quantite;
    parCategorie[categorie].valeur += v.valeur;
  });

  const achatsParFournisseur = {};
  recap.livraisons.forEach(function (l) {
    const nom = fournisseurDe(l.produit);
    achatsParFournisseur[nom] = achatsParFournisseur[nom] || { fournisseur: nom, quantite: 0, valeur: 0 };
    achatsParFournisseur[nom].quantite += l.quantite;
    achatsParFournisseur[nom].valeur += valeur(l.produit, l.quantite);
  });
  const pertes = (recap.pertes || []).map(function (l) {
    return { produit: l.produit, quantite: l.quantite, valeur: valeur(l.produit, l.quantite) };
  });

  // Les produits qui dorment : du stock en fin de mois, mais aucune sortie pendant le mois
  const vendus = new Set(recap.ventesParProduit.map(function (l) { return l.produit; }));
  const dormants = recap.stockFin
    .filter(function (l) { return l.quantite > 0 && !vendus.has(l.produit); })
    .map(function (l) {
      return { produit: l.produit, quantite: l.quantite, valeur: l.quantite * (l.prixAchat || prixDe(l.produit)) };
    })
    .sort(function (a, b) { return b.valeur - a.valeur || b.quantite - a.quantite; });
  recap.stockFin.forEach(function (l) {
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
    categories: Object.values(parCategorie).sort(function (a, b) {
      return b.quantite - a.quantite || ordreCategorie(a.categorie, b.categorie);
    }),
    achats: Object.values(achatsParFournisseur).sort(function (a, b) { return b.valeur - a.valeur; }),
    valeurAchats: Object.values(achatsParFournisseur).reduce(function (t, a) { return t + a.valeur; }, 0),
    pertes: pertes,
    valeurPertes: somme(pertes),
    dormants: dormants,
    sansPrix: sansPrix.size
  };
}

// ---------------------------------------------------------------------
// LES GRILLES PAR SEMAINE
// ---------------------------------------------------------------------
// Pour chaque semaine du mois : les jours (seulement ceux du mois), et pour chaque produit sorti
// cette semaine-là, le nombre de bouteilles jour par jour.
// Renvoie [{ debut, fin, jours: [Date], produits: [{ nom, categorie, parJour: [n], total, valeur }],
//            totalParJour: [n], total, valeur }]
function grillesDesSemaines(cle) {
  const morceaux = cle.split("-");
  const debutMois = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);
  const finMois = new Date(Number(morceaux[0]), Number(morceaux[1]), 1);
  const dernierJour = new Date(Math.min(finMois - 1, Date.now()));

  // Les ventes, par jour puis par produit : { "2026-12-07": { "Aperol": 2 } }
  const parJour = {};
  mouvements.forEach(function (m) {
    const date = new Date(m.date);
    if (m.type !== "Vente" || date < debutMois || date >= finMois) {
      return;
    }
    const cleJour = date.toLocaleDateString("fr-CA");
    parJour[cleJour] = parJour[cleJour] || {};
    parJour[cleJour][m.produit] = (parJour[cleJour][m.produit] || 0) + Math.abs(m.ecart);
  });

  // Les semaines (du lundi au dimanche), coupées au début et à la fin du mois
  const semaines = [];
  for (let jour = new Date(debutMois); jour <= dernierJour; jour.setDate(jour.getDate() + 1)) {
    const lundi = lundiDe(jour).toLocaleDateString("fr-CA");
    let semaine = semaines[semaines.length - 1];
    if (!semaine || semaine.lundi !== lundi) {
      semaine = { lundi: lundi, jours: [] };
      semaines.push(semaine);
    }
    semaine.jours.push(new Date(jour));
  }

  return semaines.map(function (semaine) {
    const lignes = {};
    semaine.jours.forEach(function (jour, position) {
      const ventes = parJour[jour.toLocaleDateString("fr-CA")] || {};
      Object.keys(ventes).forEach(function (nom) {
        lignes[nom] = lignes[nom] || { nom: nom, categorie: categorieDe(nom), parJour: semaine.jours.map(function () { return 0; }) };
        lignes[nom].parJour[position] += ventes[nom];
      });
    });
    const produitsSemaine = Object.values(lignes).map(function (l) {
      l.total = l.parJour.reduce(function (t, n) { return t + n; }, 0);
      l.valeur = l.total * prixDe(l.nom);
      return l;
    }).sort(function (a, b) {
      return ordreCategorie(a.categorie, b.categorie) || a.nom.localeCompare(b.nom, "fr");
    });
    const totalParJour = semaine.jours.map(function (jour, position) {
      return produitsSemaine.reduce(function (t, l) { return t + l.parJour[position]; }, 0);
    });
    return {
      debut: semaine.jours[0],
      fin: semaine.jours[semaine.jours.length - 1],
      jours: semaine.jours,
      produits: produitsSemaine,
      totalParJour: totalParJour,
      total: totalParJour.reduce(function (t, n) { return t + n; }, 0),
      valeur: produitsSemaine.reduce(function (t, l) { return t + l.valeur; }, 0)
    };
  });
}

// "Semaine du 07/12 au 13/12/2026"
function titreSemaine(semaine) {
  const court = { day: "2-digit", month: "2-digit" };
  return "Semaine du " + semaine.debut.toLocaleDateString("fr-BE", court) + " au " +
    semaine.fin.toLocaleDateString("fr-BE", Object.assign({ year: "numeric" }, court));
}

// L'en-tête d'une colonne de jour : "lun. 07"
function enteteJour(date) {
  return date.toLocaleDateString("fr-BE", { weekday: "short" }).replace(".", "") + " " +
    String(date.getDate()).padStart(2, "0");
}

// ---------------------------------------------------------------------
// LE PDF
// ---------------------------------------------------------------------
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
  const largeur = 210;
  const marge = 14;
  const sombre = [33, 37, 41];
  const gris = [108, 117, 125];
  let y = 0;

  // --- Le bandeau d'en-tête ---
  doc.setFillColor(sombre[0], sombre[1], sombre[2]);
  doc.rect(0, 0, largeur, 30, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Récapitulatif de " + recap.titre.toLowerCase(), marge, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(etablissement + (enCours ? "   ·   mois en cours, au " + new Date().toLocaleDateString("fr-BE") : ""), marge, 22);
  doc.setTextColor(0, 0, 0);
  y = 38;

  // --- Les 4 chiffres clés, dans des cases ---
  const cases = [
    { titre: "Sorties", valeur: eurosPDF(c.valeurVentes), detail: recap.totalVentes + " bouteille(s)" },
    { titre: "Achats", valeur: eurosPDF(c.valeurAchats), detail: recap.totalLivraisons + " bouteille(s) reçue(s)" },
    { titre: "Pertes et casse", valeur: eurosPDF(c.valeurPertes), detail: (recap.totalPertes || 0) + " bouteille(s)" },
    { titre: enCours ? "Stock actuel" : "Stock fin de mois", valeur: eurosPDF(recap.valeurFin), detail: "au prix d'achat" }
  ];
  const ecart = 4;
  const largeurCase = (largeur - 2 * marge - 3 * ecart) / 4;
  cases.forEach(function (k, i) {
    const x = marge + i * (largeurCase + ecart);
    doc.setFillColor(241, 243, 245);
    doc.roundedRect(x, y, largeurCase, 24, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(gris[0], gris[1], gris[2]);
    doc.text(k.titre, x + 4, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text(k.valeur, x + 4, y + 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(gris[0], gris[1], gris[2]);
    doc.text(k.detail, x + 4, y + 20);
  });
  doc.setTextColor(0, 0, 0);
  y += 24;

  if (c.sansPrix > 0) {
    y += 6;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(gris[0], gris[1], gris[2]);
    doc.text(c.sansPrix + " produit(s) sans prix d'achat : les montants sont incomplets tant que ces prix manquent.", marge, y);
    doc.setTextColor(0, 0, 0);
  }

  // Un tableau sous le précédent, avec son titre
  function tableau(titre, colonnes, lignes, options) {
    if (lignes.length === 0) {
      return;
    }
    y += 9;
    if (y > 255) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(titre, marge, y);
    doc.autoTable(Object.assign({
      startY: y + 2.5,
      head: [colonnes],
      body: lignes,
      margin: { left: marge, right: marge },
      theme: "plain",
      styles: { fontSize: 9.5, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } },
      headStyles: { textColor: gris, fontStyle: "bold", lineWidth: { bottom: 0.3 }, lineColor: [206, 212, 218] },
      alternateRowStyles: { fillColor: [248, 249, 250] },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } }
    }, options || {}));
    y = doc.lastAutoTable.finalY;
  }

  // --- Les sorties par catégorie : on voit QUOI est sorti ---
  tableau("Sorties par catégorie", ["Catégorie", "Bouteilles", "Valeur", "Part"],
    c.categories.map(function (k) {
      const part = recap.totalVentes ? Math.round(k.quantite / recap.totalVentes * 100) + " %" : "";
      return [k.categorie, k.quantite, eurosPDF(k.valeur), part];
    }));

  // --- Le top 10 ---
  tableau("Les 10 produits les plus sortis", ["Produit", "Bouteilles", "Valeur"],
    c.ventes.slice(0, 10).map(function (v) { return [v.produit, v.quantite, eurosPDF(v.valeur)]; }));

  // --- Les achats et les pertes ---
  tableau("Achats par fournisseur", ["Fournisseur", "Bouteilles", "Valeur"],
    c.achats.map(function (a) { return [a.fournisseur, a.quantite, eurosPDF(a.valeur)]; }));
  tableau("Pertes et casse", ["Produit", "Bouteilles", "Valeur"],
    c.pertes.map(function (p) { return [p.produit, p.quantite, eurosPDF(p.valeur)]; }));

  // --- Version 4.9 : les prix d'achat qui ont changé ce mois (voir prix.js) ---
  if (typeof changementsDePrix === "function") {
    const morceaux = cle.split("-");
    const changements = changementsDePrix(new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1),
      new Date(Number(morceaux[0]), Number(morceaux[1]), 1));
    // Un seul changement par produit : du premier ancien prix au dernier nouveau prix du mois
    const parProduit = {};
    changements.slice().reverse().forEach(function (ch) {
      if (!parProduit[ch.produit]) {
        parProduit[ch.produit] = { produit: ch.produit, ancien: ch.ancien, nouveau: ch.nouveau };
      }
      parProduit[ch.produit].nouveau = ch.nouveau;
    });
    const lignesPrix = Object.values(parProduit)
      .filter(function (ch) { return Math.abs(ch.nouveau - ch.ancien) >= 0.005; })
      .sort(function (a, b) { return (b.nouveau - b.ancien) / b.ancien - (a.nouveau - a.ancien) / a.ancien; });
    tableau("Prix d'achat qui ont changé ce mois", ["Produit", "Avant", "Maintenant", "Écart"],
      lignesPrix.map(function (ch) {
        return [ch.produit, eurosPDF(ch.ancien), eurosPDF(ch.nouveau),
          { content: pourcentage(ch).replace("−", "-"), styles: { textColor: ch.nouveau > ch.ancien ? [201, 42, 42] : [43, 138, 62] } }];
      }));
  }

  // --- Les produits qui dorment : ceux qui immobilisent le plus d'argent, autant que la page 1 en contient ---
  const placeRestante = Math.max(3, Math.min(10, Math.floor((262 - y - 16) / 6.6)));
  tableau("Produits qui dorment (en stock, aucune sortie ce mois)", ["Produit", "En stock", "Valeur"],
    c.dormants.slice(0, placeRestante).map(function (d) { return [d.produit, d.quantite, eurosPDF(d.valeur)]; }));

  // --- Version 4.8 : toutes les sorties du mois, rangées par catégorie (nouvelle page) ---
  ajouterSortiesParCategorieAuPDF(doc, c, marge, gris);

  // --- Les grilles par semaine, sur les pages suivantes ---
  ajouterGrillesAuPDF(doc, cle, marge, gris);

  // Le pied de page sur chaque page
  const pages = doc.getNumberOfPages();
  for (let numero = 1; numero <= pages; numero++) {
    doc.setPage(numero);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(etablissement + "  ·  " + recap.titre + "  ·  créé le " + new Date().toLocaleDateString("fr-BE"), marge, 290);
    doc.text(numero + " / " + pages, largeur - marge, 290, { align: "right" });
  }

  // Le fichier : on propose de le partager (iPhone : e-mail, WhatsApp...) ; sinon on le télécharge
  const nomFichier = "recap-" + cle + "-" + etablissement.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-") + ".pdf";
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

// Les sorties du mois, rangées par catégorie : [{ categorie, produits: [{ produit, quantite, valeur }],
// quantite, valeur }] (catégories dans l'ordre habituel, produits du plus sorti au moins sorti)
function sortiesParCategorie(chiffres) {
  const groupes = {};
  chiffres.ventes.forEach(function (v) {
    const categorie = categorieDe(v.produit);
    groupes[categorie] = groupes[categorie] || { categorie: categorie, produits: [], quantite: 0, valeur: 0 };
    groupes[categorie].produits.push(v);
    groupes[categorie].quantite += v.quantite;
    groupes[categorie].valeur += v.valeur;
  });
  return Object.values(groupes)
    .sort(function (a, b) { return ordreCategorie(a.categorie, b.categorie); })
    .map(function (g) {
      g.produits.sort(function (a, b) { return b.quantite - a.quantite || a.produit.localeCompare(b.produit, "fr"); });
      return g;
    });
}

// La page "Toutes les sorties du mois, par catégorie" : chaque catégorie, tous ses produits, son total
function ajouterSortiesParCategorieAuPDF(doc, chiffres, marge, gris) {
  const groupes = sortiesParCategorie(chiffres);
  if (groupes.length === 0) {
    return;
  }
  doc.addPage();
  let y = 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Toutes les sorties du mois, par catégorie", marge, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(gris[0], gris[1], gris[2]);
  doc.text("Chaque produit sorti ce mois-ci, du plus sorti au moins sorti, avec le total de sa catégorie.", marge, y + 6);
  doc.setTextColor(0, 0, 0);

  const lignes = [];
  const gras = { fontStyle: "bold" };
  groupes.forEach(function (g) {
    lignes.push([{ content: g.categorie, colSpan: 3,
      styles: { fontStyle: "bold", fontSize: 10.5, fillColor: [233, 236, 239], cellPadding: { top: 2, bottom: 2, left: 2 } } }]);
    g.produits.forEach(function (p) {
      lignes.push(["   " + p.produit, p.quantite, eurosPDF(p.valeur)]);
    });
    lignes.push([{ content: "Total " + g.categorie.toLowerCase(), styles: gras },
      { content: g.quantite, styles: gras }, { content: eurosPDF(g.valeur), styles: gras }]);
  });
  doc.autoTable({
    startY: y + 10,
    head: [["Produit", "Bouteilles", "Valeur"]],
    body: lignes,
    margin: { left: marge, right: marge },
    theme: "plain",
    styles: { fontSize: 9.5, cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 } },
    headStyles: { textColor: gris, fontStyle: "bold", lineWidth: { bottom: 0.3 }, lineColor: [206, 212, 218] },
    columnStyles: { 1: { halign: "right", cellWidth: 25 }, 2: { halign: "right", cellWidth: 32 } }
  });
}

// Une grille par semaine : Produit | lun. | mar. | ... | Total. Les cases à 0 restent vides,
// les produits sont regroupés sous le nom de leur catégorie.
function ajouterGrillesAuPDF(doc, cle, marge, gris) {
  const semaines = grillesDesSemaines(cle).filter(function (s) { return s.total > 0; });
  if (semaines.length === 0) {
    return;
  }
  doc.addPage();
  let y = 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Le détail, semaine par semaine", marge, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(gris[0], gris[1], gris[2]);
  doc.text("Bouteilles sorties chaque jour. Une case vide = rien de sorti ce jour-là.", marge, y + 6);
  doc.setTextColor(0, 0, 0);
  y += 8;

  semaines.forEach(function (semaine) {
    const nbJours = semaine.jours.length;
    const lignes = [];
    let categorieEnCours = null;
    semaine.produits.forEach(function (p) {
      if (p.categorie !== categorieEnCours) {
        categorieEnCours = p.categorie;
        lignes.push([{ content: p.categorie, colSpan: nbJours + 2,
          styles: { fontStyle: "bold", textColor: gris, fillColor: [255, 255, 255], fontSize: 8.5, cellPadding: { top: 2.5, bottom: 0.8, left: 2 } } }]);
      }
      lignes.push([p.nom].concat(p.parJour.map(function (n) { return n || ""; }), [{ content: p.total, styles: { fontStyle: "bold" } }]));
    });
    lignes.push([{ content: "Total", styles: { fontStyle: "bold" } }]
      .concat(semaine.totalParJour.map(function (n) { return { content: n || "", styles: { fontStyle: "bold" } }; }),
        [{ content: semaine.total, styles: { fontStyle: "bold" } }]));

    const colonnes = { 0: { cellWidth: "auto" } };
    for (let i = 1; i <= nbJours + 1; i++) {
      colonnes[i] = { halign: "center", cellWidth: 15.5 };
    }
    y += 9;
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(titreSemaine(semaine), marge, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(gris[0], gris[1], gris[2]);
    doc.text(semaine.total + " bouteille(s)" + (semaine.valeur > 0 ? "  ·  " + eurosPDF(semaine.valeur) : ""),
      210 - marge, y, { align: "right" });
    doc.setTextColor(0, 0, 0);
    doc.autoTable({
      startY: y + 2.5,
      head: [["Produit"].concat(semaine.jours.map(enteteJour), ["Total"])],
      body: lignes,
      margin: { left: marge, right: marge },
      theme: "plain",
      styles: { fontSize: 9, cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 } },
      headStyles: { textColor: gris, fontStyle: "bold", halign: "center", fontSize: 8.5, overflow: "visible",
        lineWidth: { bottom: 0.3 }, lineColor: [206, 212, 218] },
      columnStyles: colonnes,
      didParseCell: function (donnees) {
        // Le titre "Produit" reste aligné à gauche ; la dernière ligne (Total) a un trait au-dessus
        if (donnees.section === "head" && donnees.column.index === 0) {
          donnees.cell.styles.halign = "left";
        }
        if (donnees.section === "body" && donnees.row.index === lignes.length - 1) {
          donnees.cell.styles.lineWidth = { top: 0.3 };
          donnees.cell.styles.lineColor = [206, 212, 218];
        }
      }
    });
    y = doc.lastAutoTable.finalY;
  });
}

// ---------------------------------------------------------------------
// L'EXCEL : l'onglet "Détail par semaine" (même grille que le PDF) et "Par catégorie"
// ---------------------------------------------------------------------
// Renvoie { aoa: [[...], ...], cols: [...] } : app.js en fait un onglet tel quel
function feuilleExcelSemaines(cle) {
  const lignes = [];
  grillesDesSemaines(cle).forEach(function (semaine) {
    lignes.push([titreSemaine(semaine) + "  (" + semaine.total + " bouteille(s))"]);
    lignes.push(["Produit", "Catégorie"].concat(semaine.jours.map(enteteJour), ["Total", "Valeur (€)"]));
    if (semaine.produits.length === 0) {
      lignes.push(["Aucune sortie cette semaine"]);
    }
    semaine.produits.forEach(function (p) {
      lignes.push([p.nom, p.categorie].concat(p.parJour.map(function (n) { return n || null; }),
        [p.total, Math.round(p.valeur * 100) / 100]));
    });
    lignes.push(["TOTAL", ""].concat(semaine.totalParJour, [semaine.total, Math.round(semaine.valeur * 100) / 100]));
    lignes.push([]);   // une ligne vide entre deux semaines
  });
  const cols = [{ wch: 42 }, { wch: 14 }];
  for (let i = 0; i < 9; i++) {
    cols.push({ wch: 9 });
  }
  return { aoa: lignes, cols: cols };
}

// L'onglet Excel "Par produit" : chaque produit sorti, avec sa catégorie, rangé par catégorie
// (puis du plus sorti au moins sorti). Dans Excel : Données > Filtrer, puis « Spiritueux ».
function feuilleExcelParProduit(cle) {
  const moisActuel = cleDuMois(new Date());
  const recap = cle === moisActuel ? construireRecap(cle, true) : recaps.find(function (r) { return r.mois === cle; });
  if (!recap) {
    return [];
  }
  const lignes = [];
  sortiesParCategorie(chiffresDuRapport(recap)).forEach(function (g) {
    g.produits.forEach(function (p) {
      lignes.push({ "Catégorie": g.categorie, "Produit": p.produit, "Bouteilles sorties": p.quantite,
        "Valeur au prix d'achat (€)": Math.round(p.valeur * 100) / 100 });
    });
  });
  return lignes;
}

function feuilleExcelCategories(cle) {
  const moisActuel = cleDuMois(new Date());
  const recap = cle === moisActuel ? construireRecap(cle, true) : recaps.find(function (r) { return r.mois === cle; });
  if (!recap) {
    return [];
  }
  return chiffresDuRapport(recap).categories.map(function (k) {
    return { "Catégorie": k.categorie, "Bouteilles sorties": k.quantite, "Valeur au prix d'achat (€)": Math.round(k.valeur * 100) / 100 };
  });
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


