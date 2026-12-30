// =====================================================================
// EXCEL.JS - EXPORTER LE STOCK VERS EXCEL, ET IMPORTER DEPUIS EXCEL
// =====================================================================
// Pratique pour le comptable, une assurance, ou pour garder une trace à une date précise.
document.getElementById("bouton-export-stock").addEventListener("click", async function () {
  messageExport.textContent = "";
  messageExport.className = "";
  if (!excelDisponible()) {
    messageExport.className = "erreur";
    messageExport.textContent = "Impossible de créer le fichier Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }
  const lignes = [];
  fournisseurs.forEach(function (fournisseur) {
    produitsDuFournisseur(fournisseur.nom)
      .forEach(function (element) {
        const p = element.produit;
        lignes.push({
          "Produit": p.nom,
          "Catégorie": p.categorie,
          "Fournisseur": fournisseur.titre,
          "Contenance (cl)": p.contenance || "",
          "Stock (bouteilles)": p.quantite,
          "Stock (lots)": estParLot(p) ? texteEnLots(p) : "",
          "Seuil": p.seuil ? texteSeuil(p) : "",
          "À commander": estACommander(p) ? "Oui (" + texteSuggestion(p) + ")" : "",
          "Prix d'achat HTVA (€)": p.prixAchat || "",
          "Valeur HTVA (€)": p.prixAchat ? arrondirCentimes(valeurDuProduit(p)) : ""
        });
      });
  });
  const classeur = XLSX.utils.book_new();
  const feuille = XLSX.utils.json_to_sheet(lignes);
  feuille["!cols"] = [{ wch: 40 }, { wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 12 },
    { wch: 24 }, { wch: 14 }, { wch: 12 }];   // la largeur des colonnes
  XLSX.utils.book_append_sheet(classeur, feuille, "Stock");
  const octets = XLSX.write(classeur, { bookType: "xlsx", type: "array" });
  const nomFichier = "Etat-du-stock-" + cleDuJour(new Date()) + ".xlsx";
  try {
    await proposerFichier(nomFichier, octets, TYPE_EXCEL);
    messageExport.textContent = "Fichier « " + nomFichier + " » créé (" + lignes.length + " produits).";
  } catch (erreur) {
    console.log(erreur);
    messageExport.className = "erreur";
    messageExport.textContent = "Le fichier n'a pas été téléchargé.";
  }
});

// L'IMPORT DU FICHIER EXCEL (page Réglages)
// Les noms de fournisseurs de l'Excel sont un peu plus longs que ceux de l'appli : on les traduit.
function traduireFournisseur(texte) {
  // Version 3.0 : on compare avec la liste des fournisseurs de l'appli.
  // "Magasin (Delhaize, Carrefour...)" commence par "Magasin" => "Magasin".
  const t = normaliser(String(texte || ""));
  if (t === "") {
    return NOM_A_DEFINIR;   // case vide
  }
  const exact = fournisseurs.find(function (f) { return normaliser(f.nom) === t; });
  if (exact) {
    return exact.nom;
  }
  const debut = fournisseurs.find(function (f) {
    return f.nom !== NOM_A_DEFINIR && t.startsWith(normaliser(f.nom));
  });
  return debut ? debut.nom : NOM_A_DEFINIR;   // fournisseur inconnu
}

champFichier.addEventListener("change", function () {
  const fichier = champFichier.files[0];
  if (!fichier) {
    return;
  }

  // Sécurité : la bibliothèque SheetJS doit être chargée (il faut internet)
  if (!excelDisponible()) {
    messageImport.className = "erreur";
    messageImport.textContent = "Impossible de lire l'Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }

  // Un FileReader lit le fichier choisi sur l'ordinateur ou le téléphone
  const lecteur = new FileReader();

  lecteur.onload = function (evenement) {
    try {
      const classeur = XLSX.read(evenement.target.result, { type: "array" });
      let nouveaux = 0;
      let misAJour = 0;

      // On lit les deux onglets, l'un après l'autre
      ["Produits", "Brasserie"].forEach(function (nomOnglet) {
        const onglet = classeur.Sheets[nomOnglet];
        if (!onglet) {
          return; // l'onglet n'existe pas dans ce fichier
        }

        // Chaque ligne devient un objet dont les clés sont les titres des colonnes
        const lignes = XLSX.utils.sheet_to_json(onglet, { defval: "" });

        lignes.forEach(function (ligne) {
          const nom = String(ligne["Nom du produit"] || "").trim();
          if (nom === "") {
            return; // ligne vide : on passe
          }

          const infos = {
            nom: nom,
            categorie: String(ligne["Catégorie"] || "").trim(),
            fournisseur: traduireFournisseur(ligne["Fournisseur"]),
            contenance: enNombre(ligne["Contenance (cl)"]),
            parCasier: enNombre(ligne["Bouteilles par casier"]),
            seuil: enNombre(ligne["Seuil minimum"]),
            prixAchat: enPrix(ligne["Prix d'achat HTVA (€)"])
          };

          const existant = produits.find(function (produit) {
            return normaliser(produit.nom) === normaliser(nom);
          });

          if (existant) {
            // Déjà dans l'appli : on met à jour les infos, MAIS on garde la quantité de l'appli
            existant.categorie = infos.categorie;
            // On ne remplace jamais un fournisseur connu par "À définir"
            if (infos.fournisseur !== NOM_A_DEFINIR) {
              existant.fournisseur = infos.fournisseur;
            }
            existant.contenance = infos.contenance;
            // Le nombre par casier de l'Excel remplace celui de l'appli seulement s'il est rempli
            // (sinon un réimport effacerait les cartons de 6 réglés dans l'appli)
            if (infos.parCasier > 0) {
              existant.parCasier = infos.parCasier;
            }
            // Le seuil et le prix de l'Excel remplacent ceux de l'appli seulement s'ils sont remplis
            if (infos.seuil > 0) {
              existant.seuil = infos.seuil;
            }
            if (infos.prixAchat > 0) {
              existant.prixAchat = infos.prixAchat;
            }
            misAJour = misAJour + 1;
          } else {
            // Nouveau : on l'ajoute avec la quantité de l'Excel (0 si la case est vide)
            infos.quantite = enNombre(ligne["Quantité en stock"]);
            infos.typeLot = infos.parCasier > 0 ? "casier" : "bouteille";
            produits.push(infos);
            noterMouvement(nom, "Inventaire", 0, infos.quantite);
            nouveaux = nouveaux + 1;
          }
        });
      });

      afficherProduits();
      messageImport.className = "";
      messageImport.textContent =
        "Import terminé : " + nouveaux + " nouveau(x) produit(s), " + misAJour + " mis à jour.";
    } catch (erreur) {
      console.log(erreur);
      messageImport.className = "erreur";
      messageImport.textContent = "Ce fichier n'a pas pu être lu. Vérifie que c'est bien Stock_bar.xlsx.";
    }

    // On vide le champ, pour pouvoir réimporter le même fichier plus tard
    champFichier.value = "";
  };

  lecteur.readAsArrayBuffer(fichier);
});
