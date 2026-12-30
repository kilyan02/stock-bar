// 6 DUODEVICIES. LES FOURNISSEURS DANS LES RÉGLAGES (version 3.0)
// Le nom affiché, les jours de commande, le téléphone et l'e-mail de chaque fournisseur ;
// on peut aussi en ajouter un, ou supprimer un fournisseur qui n'a plus aucun produit.

// La liste des fournisseurs dans le formulaire "Ajouter un produit"
function remplirSelectFournisseurs() {
  const choix = champFournisseur.value;
  champFournisseur.innerHTML = `<option value="">-- Choisir --</option>` + fournisseurs.map(function (f) {
    return `<option value="${f.nom}">${f.titre}</option>`;
  }).join("");
  champFournisseur.value = choix;
}

// Pour mettre un texte tapé par l'utilisateur dans du HTML sans risque (ex. : un guillemet dans un nom)
function proteger(texte) {
  return String(texte).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function afficherReglageFournisseurs() {
  const ordreJours = [1, 2, 3, 4, 5, 6, 0];   // du lundi au dimanche
  const lettres = { 1: "Lu", 2: "Ma", 3: "Me", 4: "Je", 5: "Ve", 6: "Sa", 0: "Di" };
  let html = "";
  fournisseurs.forEach(function (f, index) {
    if (f.nom === NOM_A_DEFINIR) {
      return;   // "À définir" n'est pas un vrai fournisseur : rien à régler
    }
    const nbProduits = produits.filter(function (p) { return p.fournisseur === f.nom; }).length;
    const jours = ordreJours.map(function (j) {
      return `<label class="case-jour"><input type="checkbox" class="champ-fournisseur-reglage" data-index="${index}"
        data-jour="${j}" ${f.jours.includes(j) ? "checked" : ""}>${lettres[j]}</label>`;
    }).join("");
    const suppression = nbProduits === 0
      ? `<button type="button" class="bouton-supprimer" data-supprimer-fournisseur="${index}">Supprimer ce fournisseur</button>`
      : "";
    html += `
      <div class="fiche-fournisseur">
        <div class="entete-reglage">
          <span class="nom">${proteger(f.nom)}</span>
          <span class="aide">${nbProduits} produit(s)</span>
        </div>
        <label for="titre-fournisseur-${index}">Nom affiché</label>
        <input type="text" id="titre-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
          data-champ="titre" value="${proteger(f.titre)}" maxlength="50">
        <label>Jours de commande</label>
        <div class="jours-commande">${jours}</div>
        <p class="aide">Aucun jour coché = commande au besoin : le fournisseur apparaît sur l'accueil
          dans « Au besoin » dès qu'il y a quelque chose à lui commander.</p>
        <div class="grille-couleurs">
          <div>
            <label for="tel-fournisseur-${index}">Téléphone</label>
            <input type="tel" id="tel-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
              data-champ="telephone" value="${proteger(f.telephone)}" placeholder="0470 12 34 56">
          </div>
          <div>
            <label for="email-fournisseur-${index}">E-mail</label>
            <input type="email" id="email-fournisseur-${index}" class="champ-fournisseur-reglage" data-index="${index}"
              data-champ="email" value="${proteger(f.email)}" placeholder="commandes@...">
          </div>
        </div>
        ${suppression}
      </div>
    `;
  });
  listeFournisseursReglage.innerHTML = html;
}

// Chaque changement est enregistré tout de suite (comme l'apparence)
function changementFournisseur(evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("champ-fournisseur-reglage")) {
    return;
  }
  const f = fournisseurs[Number(champ.dataset.index)];
  if (champ.dataset.jour !== undefined) {
    const jour = Number(champ.dataset.jour);
    f.jours = f.jours.filter(function (j) { return j !== jour; });
    if (champ.checked) {
      f.jours.push(jour);
    }
  } else {
    const valeur = champ.value.trim();
    f[champ.dataset.champ] = champ.dataset.champ === "titre" ? (valeur || f.nom) : valeur;
  }
  enregistrerFournisseurs();
  afficherProduits();   // l'accueil, le menu et les listes suivent tout de suite
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Enregistré.";
}

listeFournisseursReglage.addEventListener("input", changementFournisseur);
listeFournisseursReglage.addEventListener("change", changementFournisseur);

// Supprimer un fournisseur sans produit (en deux clics)
let indexFournisseurASupprimer = null;
listeFournisseursReglage.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-supprimer-fournisseur]");
  if (!bouton) {
    return;
  }
  const index = Number(bouton.dataset.supprimerFournisseur);
  if (indexFournisseurASupprimer !== index) {
    indexFournisseurASupprimer = index;
    bouton.textContent = "Confirmer la suppression ?";
    bouton.classList.add("a-confirmer");
    setTimeout(function () {
      indexFournisseurASupprimer = null;
      afficherReglageFournisseurs();
    }, 5000);
    return;
  }
  const nom = fournisseurs[index].nom;
  fournisseurs.splice(index, 1);
  indexFournisseurASupprimer = null;
  delete commandesEnvoyees[nom];
  enregistrerCommandesEnvoyees();
  enregistrerFournisseurs();
  remplirSelectFournisseurs();
  afficherReglageFournisseurs();
  afficherProduits();
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Fournisseur « " + nom + " » supprimé.";
});

// Ajouter un fournisseur
document.getElementById("bouton-ajouter-fournisseur").addEventListener("click", function () {
  const nom = champNouveauFournisseur.value.trim();
  messageFournisseurs.className = "erreur";
  if (nom === "") {
    messageFournisseurs.textContent = "Tape d'abord le nom du fournisseur.";
    return;
  }
  if (/["<>]/.test(nom)) {
    messageFournisseurs.textContent = "Le nom ne peut pas contenir de guillemets ni les signes < et >.";
    return;
  }
  const existe = fournisseurs.some(function (f) { return normaliser(f.nom) === normaliser(nom); });
  if (existe) {
    messageFournisseurs.textContent = "Ce fournisseur existe déjà.";
    return;
  }
  // On l'ajoute juste avant "À définir" (qui reste toujours en dernier)
  fournisseurs.splice(fournisseurs.length - 1, 0, { nom: nom, titre: nom, jours: [], telephone: "", email: "" });
  champNouveauFournisseur.value = "";
  enregistrerFournisseurs();
  remplirSelectFournisseurs();
  afficherReglageFournisseurs();
  afficherProduits();
  messageFournisseurs.className = "";
  messageFournisseurs.textContent = "Fournisseur « " + nom + " » ajouté : règle ses jours de commande et ses coordonnées ci-dessus.";
});

// 6 TER. L'HISTORIQUE
// Le HTML d'une ligne de mouvement (utilisé dans l'historique ET sur l'accueil)
function ligneMouvement(mouvement) {
  const date = new Date(mouvement.date);
  const jour = date.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" });
  const heure = date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });

  // Le signe : "+3" ou "−2" (on met un vrai signe moins, plus lisible)
  let texteEcart = "";
  if (mouvement.ecart > 0) {
    texteEcart = "+" + mouvement.ecart;
  } else if (mouvement.ecart < 0) {
    texteEcart = "−" + Math.abs(mouvement.ecart);
  }

  let texteReste = "reste " + mouvement.apres;
  if (mouvement.apres === null) {
    texteReste = "";   // cas de la remise à zéro générale
  }

  // La classe sert à colorer l'étiquette du type (voir style.css)
  return `
    <div class="ligne-historique">
      <span class="hist-date">${jour} ${heure}</span>
      <span class="hist-produit">${mouvement.produit}</span>
      <span class="type-mouvement type-${mouvement.type.toLowerCase()}">${mouvement.type}</span>
      ${mouvement.motif ? `<span class="hist-motif">${mouvement.motif}</span>` : ""}
      <span class="hist-ecart">${texteEcart}</span>
      <span class="hist-reste">${texteReste}</span>
    </div>
  `;
}

// La page Historique : les 50 derniers mouvements, filtrés par type
function afficherHistorique() {
  const typeChoisi = filtreHistorique.value;   // "Tous", "Livraison", "Vente", "Perte" ou "Inventaire"

  // filter garde seulement les mouvements qui correspondent au filtre
  const aAfficher = mouvements.filter(function (mouvement) {
    return typeChoisi === "Tous" || mouvement.type === typeChoisi;
  });

  if (aAfficher.length === 0) {
    listeHistorique.innerHTML = `<p class="aide">Aucun mouvement pour l'instant.</p>`;
    infoHistorique.textContent = "";
    return;
  }

  // slice(0, 50) = les 50 premiers (donc les 50 plus récents) ; map transforme chacun en HTML
  listeHistorique.innerHTML = aAfficher.slice(0, 50).map(ligneMouvement).join("");
  infoHistorique.textContent = aAfficher.length > 50
    ? "50 derniers affichés sur " + aAfficher.length + "."
    : aAfficher.length + " mouvement(s).";
}

filtreHistorique.addEventListener("change", afficherHistorique);

// 6 QUATER. L'ESPACE RESPONSABLE (valeur du stock, ventes, derniers mouvements)
// (jusqu'à la version 2.7, tout ça était sur l'accueil ; le rappel de sauvegarde, lui, reste sur l'accueil)
function afficherAccueil() {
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
      htmlValeurs += `<div class="ligne-accueil"><span>${fournisseur.nom}</span><span>${enEuros(valeur)}</span></div>`;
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
      return `<div class="ligne-accueil"><span>${element[0]}</span><span>${element[1]} vendu(s)</span></div>`;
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

// 6 QUINQUIES. LA NAVIGATION : MENU ET PAGES
// Un bouton par fournisseur dans le menu, avec son nombre de produits
function construireMenuFournisseurs() {
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    const nombre = produits.filter(function (produit) {
      return produit.fournisseur === fournisseur.nom;
    }).length;
    if (nombre === 0 && fournisseur.nom === "À définir") {
      return;   // "À définir" n'apparaît que s'il contient des produits
    }
    const estActif = pageActuelle === "stock" && fournisseurAffiche === fournisseur.nom;
    html += `
      <button type="button" class="lien-menu ${estActif ? "actif" : ""}" data-page="stock" data-fournisseur="${fournisseur.nom}">
        <span>${fournisseur.nom}</span><span class="nombre-menu">${nombre}</span>
      </button>
    `;
  });
  menuFournisseurs.innerHTML = html;
}

function ouvrirMenu() {
  menu.classList.add("ouvert");
  fondMenu.classList.remove("cache");
}

function fermerMenu() {
  menu.classList.remove("ouvert");
  fondMenu.classList.add("cache");
}

document.getElementById("bouton-menu").addEventListener("click", ouvrirMenu);
document.getElementById("bouton-fermer-menu").addEventListener("click", fermerMenu);
fondMenu.addEventListener("click", fermerMenu);

// Afficher une page. "fournisseur" ne sert que pour la page stock (null = tout le stock).
function allerA(page, fournisseur) {
  // Si on quitte une modification en cours sans l'enregistrer, on l'annule
  if (indexEnModification !== null) {
    arreterModification();
  }

  // Page réservée au responsable et appli verrouillée : on demande d'abord le code
  if (PAGES_RESERVEES.includes(page) && estVerrouille()) {
    pageApresCode = page;   // après le code, on ira sur la page demandée
    page = "code";
    fournisseur = null;
  }

  pageActuelle = page;
  fournisseurAffiche = fournisseur || null;

  // On cache toutes les pages, puis on montre la bonne
  document.querySelectorAll(".page").forEach(function (section) {
    section.classList.add("cache");
  });
  document.getElementById("page-" + page).classList.remove("cache");

  // Le titre en haut
  const titres = {
    accueil: "Accueil",
    commander: "À commander",
    ajouter: "Ajouter un produit",
    inventaire: "Inventaire",
    reglage: "Réglage rapide",
    code: "Mode responsable",
    recaps: "Récapitulatifs",
    historique: "Historique",
    reglages: "Réglages",
    responsable: "Espace responsable",
    livraison: "Livraison reçue",
    perte: "Perte ou casse"
  };
  if (page === "stock") {
    titrePage.textContent = fournisseurAffiche ? "Stock - " + fournisseurAffiche : "Tout le stock";
  } else if (page === "accueil") {
    titrePage.textContent = titreDuJour();   // ex. : "Lundi 30 novembre"
  } else {
    titrePage.textContent = titres[page];
  }

  // On allume le bon lien dans le menu (les liens fixes ; ceux des fournisseurs sont refaits par afficherProduits)
  document.querySelectorAll("#menu > .lien-menu").forEach(function (lien) {
    const memePage = lien.dataset.page === page;
    const memeFournisseur = (lien.dataset.fournisseur || null) === fournisseurAffiche;
    lien.classList.toggle("actif", memePage && (page !== "stock" || memeFournisseur));
  });

  messageAjout.textContent = "";
  messageCommande.textContent = "";
  messageInventaire.textContent = "";
  messageLivraison.textContent = "";
  messagePerte.textContent = "";
  messageHistorique.textContent = "";
  fermerMenu();
  afficherProduits();
  // La page inventaire n'est dessinée qu'en y arrivant (pas à chaque changement, sinon on perdrait la case en cours)
  if (page === "inventaire") {
    afficherInventaire();
  }
  // Même chose pour le réglage rapide
  if (page === "reglage") {
    afficherReglage();
  }
  // Sur la page Réglages : on remplit les cartes "Apparence" et "Fournisseurs"
  if (page === "reglages") {
    afficherApparence();
    afficherReglageFournisseurs();
  }
  // Livraison et perte : dessinées en arrivant (pas à chaque changement, pour ne pas perdre la saisie)
  if (page === "livraison") {
    afficherLivraison();
  }
  if (page === "perte") {
    afficherPerte();
  }
  if (page === "ajouter") {
    remplirSelectFournisseurs();
  }
  // Sur la page du code : on vide les cases et on place le curseur dans la case du code
  if (page === "code") {
    champCode.value = "";
    champSecours.value = "";
    champNouveauCodeSecours.value = "";
    messageCode.textContent = "";
    messageSecours.textContent = "";
  }
  window.scrollTo(0, 0);   // on remonte en haut de la nouvelle page
}

// Un seul écouteur pour TOUS les boutons qui ont un "data-page" (menu, accueil...)
document.addEventListener("click", function (evenement) {
  // closest trouve le bouton même si on a cliqué sur le texte à l'intérieur
  const bouton = evenement.target.closest("[data-page]");
  if (!bouton) {
    return;
  }
  // Quand on choisit une page de stock dans le menu, on repart d'une recherche vide
  if (bouton.dataset.page === "stock") {
    viderRecherche();
  }
  allerA(bouton.dataset.page, bouton.dataset.fournisseur);
});

// 6 SEPTIES. LA BARRE DE RECHERCHE (page Stock)
function viderRecherche() {
  champRecherche.value = "";
  texteRecherche = "";
}

// "input" se déclenche à chaque lettre tapée (ou effacée) : la liste se met à jour en direct
champRecherche.addEventListener("input", function () {
  texteRecherche = sansAccents(champRecherche.value);
  afficherProduits();
});

// 6 BIS. LE MODE MODIFICATION DU FORMULAIRE
// Le même formulaire sert à ajouter ET à modifier. En mode modification, il est pré-rempli.
function commencerModification(index) {
  // On retient d'où on vient, pour y revenir après
  retourApresModification = { page: pageActuelle, fournisseur: fournisseurAffiche };
  allerA("ajouter");

  const produit = produits[index];
  indexEnModification = index;
  remplirSelectFournisseurs();

  // On remplit les cases avec les infos actuelles du produit
  champNom.value = produit.nom;
  champCategorie.value = produit.categorie;
  champFournisseur.value = produit.fournisseur;
  champContenance.value = produit.contenance;
  champQuantite.value = produit.quantite;
  champParCasier.value = produit.parCasier ? produit.parCasier : "";
  champSeuil.value = produit.seuil ? produit.seuil : "";
  champTypeLot.value = typeDuLot(produit);
  champPrix.value = produit.prixAchat ? produit.prixAchat : "";
  champStockIdeal.value = produit.stockIdeal ? produit.stockIdeal : "";

  // On change l'apparence du formulaire
  titrePage.textContent = "Modifier un produit";
  titreFormulaire.textContent = "Modifier : " + produit.nom;
  boutonValider.textContent = "Enregistrer les modifications";
  boutonAnnuler.classList.remove("cache");
  champNom.focus();
}

function arreterModification() {
  indexEnModification = null;
  formulaire.reset();
  titreFormulaire.textContent = "Ajouter un produit ou du stock";
  boutonValider.textContent = "Ajouter";
  boutonAnnuler.classList.add("cache");
}

// Annuler : on revient sur la page d'où on venait
boutonAnnuler.addEventListener("click", function () {
  allerA(retourApresModification.page, retourApresModification.fournisseur);
});

// 7. QUAND ON VALIDE LE FORMULAIRE
formulaire.addEventListener("submit", function (evenement) {
  evenement.preventDefault();

  const nom = champNom.value.trim();
  const quantite = Number(champQuantite.value);

  // CAS 1 : ON EST EN TRAIN DE MODIFIER UN PRODUIT
  if (indexEnModification !== null) {
    // On vérifie qu'un AUTRE produit ne porte pas déjà ce nom
    const doublon = produits.find(function (produit, index) {
      return index !== indexEnModification && normaliser(produit.nom) === normaliser(nom);
    });
    if (doublon) {
      messageAjout.textContent = "Un autre produit s'appelle déjà « " + doublon.nom + " ».";
      return;
    }

    const produit = produits[indexEnModification];
    const avant = produit.quantite;
    // Si le nom change, l'historique suit (sinon les ventes de l'ancien nom seraient perdues pour les récapitulatifs)
    if (produit.nom !== nom) {
      const ancienNom = produit.nom;
      mouvements.forEach(function (mouvement) {
        if (mouvement.produit === ancienNom) {
          mouvement.produit = nom;
        }
      });
    }
    produit.nom = nom;
    produit.categorie = champCategorie.value;
    produit.fournisseur = champFournisseur.value;
    produit.contenance = Number(champContenance.value);
    produit.quantite = quantite;
    produit.parCasier = Number(champParCasier.value);   // 0 si vide = pas de bouton vert
    produit.seuil = Number(champSeuil.value);           // 0 si vide = à commander seulement à zéro
    produit.typeLot = champTypeLot.value;               // "bouteille", "casier" ou "carton"
    produit.prixAchat = enPrix(champPrix.value);        // 0 si vide = prix inconnu
    produit.stockIdeal = Number(champStockIdeal.value); // 0 si vide = pas de stock idéal

    // Si la quantité a changé, c'est une correction d'inventaire
    noterMouvement(nom, "Inventaire", avant, quantite);

    // On revient sur la page d'où on venait (allerA annule le mode modification)
    allerA(retourApresModification.page, retourApresModification.fournisseur);
    return;
  }

  // CAS 2 : ON AJOUTE

  // On cherche si un produit avec ce nom existe déjà
  const produitExistant = produits.find(function (produit) {
    return normaliser(produit.nom) === normaliser(nom);
  });

  if (produitExistant && quantite < 1) {
    // Un produit qui existe déjà : il faut une quantité livrée d'au moins 1
    messageAjout.textContent = "« " + produitExistant.nom +
      " » existe déjà : indique la quantité reçue (au moins 1), ou utilise « Modifier » sur sa fiche.";
    return;
  }

  if (produitExistant) {
    // IL EXISTE DÉJÀ : on ajoute seulement la quantité (c'est une livraison)
    const avant = produitExistant.quantite;
    produitExistant.quantite = produitExistant.quantite + quantite;
    noterMouvement(produitExistant.nom, "Livraison", avant, produitExistant.quantite);
    // Si on a indiqué un nombre par casier et que le produit n'en avait pas, on l'ajoute
    if (champParCasier.value && !produitExistant.parCasier) {
      produitExistant.parCasier = Number(champParCasier.value);
      produitExistant.typeLot = champTypeLot.value;
    }
    // Si on a indiqué un seuil ou un prix, on les met à jour
    if (champSeuil.value) {
      produitExistant.seuil = Number(champSeuil.value);
    }
    if (champPrix.value) {
      produitExistant.prixAchat = enPrix(champPrix.value);
    }
    if (champStockIdeal.value) {
      produitExistant.stockIdeal = Number(champStockIdeal.value);
    }
    messageAjout.textContent =
      "« " + produitExistant.nom + " » existait déjà : +" + quantite +
      " (total : " + produitExistant.quantite + ")";
  } else {
    // NOUVEAU PRODUIT : on le crée (son stock de départ compte comme un inventaire)
    const nouveauProduit = {
      nom: nom,
      categorie: champCategorie.value,
      fournisseur: champFournisseur.value,
      contenance: Number(champContenance.value),
      quantite: quantite,
      parCasier: Number(champParCasier.value),   // 0 si la case est vide = pas de casier
      seuil: Number(champSeuil.value),           // 0 si la case est vide
      typeLot: champTypeLot.value,               // "bouteille", "casier" ou "carton"
      prixAchat: enPrix(champPrix.value),        // 0 si la case est vide
      stockIdeal: Number(champStockIdeal.value)  // 0 si la case est vide
    };
    produits.push(nouveauProduit);
    noterMouvement(nom, "Inventaire", 0, quantite);
    messageAjout.textContent =
      "« " + nom + " » a été ajouté chez " + nouveauProduit.fournisseur +
      " avec " + quantite + " bouteille(s) !";
  }

  afficherProduits();
  formulaire.reset();
  champNom.focus();
});

// 8. QUAND ON CLIQUE SUR UN BOUTON DE LA LISTE : + , − , BOUTON VERT, "MODIFIER" OU "SUPPRIMER"
zoneListe.addEventListener("click", function (evenement) {
  const bouton = evenement.target;
  const action = bouton.dataset.action;   // "plus", "moins", "casier", "modifier", "supprimer", ou rien
  if (!action) {
    return; // on a cliqué ailleurs que sur un bouton : on ne fait rien
  }

  const index = Number(bouton.dataset.index);
  const produit = produits[index];

  // Sécurité : modifier et supprimer sont réservés au responsable
  if ((action === "modifier" || action === "supprimer") && estVerrouille()) {
    return;
  }

  // MODIFIER : on ouvre la page du formulaire, pré-remplie
  if (action === "modifier") {
    indexASupprimer = null;
    commencerModification(index);
    return;
  }

  // SUPPRIMER : il faut cliquer deux fois sur le même produit
  if (action === "supprimer") {
    if (indexASupprimer !== index) {
      // 1er clic : on demande confirmation (pendant 5 secondes)
      indexASupprimer = index;
      clearTimeout(minuteurSuppression);
      minuteurSuppression = setTimeout(function () {
        indexASupprimer = null;
        afficherProduits();
      }, 5000);
    } else {
      // 2e clic : on retire le produit de la liste
      // splice(position, 1) = "enlève 1 élément à cette position"
      produits.splice(index, 1);
      indexASupprimer = null;
      clearTimeout(minuteurSuppression);
    }
    afficherProduits();
    return;
  }

  // Toute autre action annule une suppression en attente
  indexASupprimer = null;

  const avant = produit.quantite;

  if (action === "plus") {
    produit.quantite = produit.quantite + 1;
    noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
  }
  if (action === "moins" && produit.quantite > 0) {
    produit.quantite = produit.quantite - 1;   // jamais en dessous de 0
    noterMouvement(produit.nom, "Vente", avant, produit.quantite);
  }
  if (action === "casier") {
    produit.quantite = produit.quantite + produit.parCasier;  // ex. : +24 (casier), +6 (carton ou bouteilles)
    noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
  }

  afficherProduits();
});

// 8 BIS. QUAND ON TAPE UN NOMBRE EXACT DANS LA CASE QUANTITÉ
// "change" se déclenche quand on a fini de taper (touche Entrée ou clic ailleurs).
zoneListe.addEventListener("change", function (evenement) {
  const champ = evenement.target;
  if (!champ.classList.contains("quantite-champ")) {
    return;
  }

  const index = Number(champ.dataset.index);
  let nouvelleQuantite = Number(champ.value);

  // Sécurité : pas de nombre négatif, pas de virgule, pas de case vide
  if (isNaN(nouvelleQuantite) || nouvelleQuantite < 0) {
    nouvelleQuantite = 0;
  }
  const avant = produits[index].quantite;
  produits[index].quantite = Math.floor(nouvelleQuantite);
  noterMouvement(produits[index].nom, "Inventaire", avant, produits[index].quantite);

  afficherProduits();
});

// 9. LE BOUTON "REMETTRE TOUT LE STOCK À ZÉRO" (page Réglages)
// Les produits restent dans la liste : seules les quantités passent à 0 (pour recommencer un inventaire).
// Pour éviter un clic par erreur, il faut cliquer DEUX fois : la première fois, il demande confirmation.
const boutonReinitialiser = document.getElementById("bouton-reinitialiser");
const texteBoutonNormal = "Remettre tout le stock à zéro";
let attenteConfirmation = false;
let minuteur = null;   // pour pouvoir annuler le compte à rebours de 5 secondes

boutonReinitialiser.addEventListener("click", function () {
  if (!attenteConfirmation) {
    // 1er clic : on demande confirmation
    attenteConfirmation = true;
    boutonReinitialiser.textContent = "Sûr ? Toutes les quantités passeront à 0. Cliquer encore pour confirmer";
    boutonReinitialiser.classList.add("a-confirmer");

    // Si on ne reclique pas dans les 5 secondes, on annule
    minuteur = setTimeout(function () {
      attenteConfirmation = false;
      boutonReinitialiser.textContent = texteBoutonNormal;
      boutonReinitialiser.classList.remove("a-confirmer");
    }, 5000);
    return;
  }

  // 2e clic : on met la quantité de CHAQUE produit à 0
  clearTimeout(minuteur);   // on arrête le compte à rebours
  produits.forEach(function (produit) {
    produit.quantite = 0;
  });

  // Une seule ligne dans l'historique pour toute la remise à zéro
  mouvements.unshift({
    date: new Date().toISOString(),
    produit: "Tout le stock remis à zéro",
    type: "Inventaire",
    ecart: 0,
    apres: null
  });

  afficherProduits();
  attenteConfirmation = false;
  boutonReinitialiser.textContent = "Fait : tout le stock est à zéro";
  boutonReinitialiser.classList.remove("a-confirmer");
  setTimeout(function () {
    boutonReinitialiser.textContent = texteBoutonNormal;
  }, 3000);
});

// 9 BIS. LE BOUTON "EFFACER L'HISTORIQUE" (lui aussi en deux clics)
const texteEffacerNormal = "Effacer l'historique";
let attenteEffacer = false;
let minuteurEffacer = null;

boutonEffacerHistorique.addEventListener("click", function () {
  if (!attenteEffacer) {
    attenteEffacer = true;
    boutonEffacerHistorique.textContent = "Sûr ? Cliquer encore pour tout effacer";
    boutonEffacerHistorique.classList.add("a-confirmer");
    minuteurEffacer = setTimeout(function () {
      attenteEffacer = false;
      boutonEffacerHistorique.textContent = texteEffacerNormal;
      boutonEffacerHistorique.classList.remove("a-confirmer");
    }, 5000);
    return;
  }

  clearTimeout(minuteurEffacer);
  mouvements = [];
  afficherProduits();   // enregistre et redessine (l'historique compris)
  attenteEffacer = false;
  boutonEffacerHistorique.textContent = texteEffacerNormal;
  boutonEffacerHistorique.classList.remove("a-confirmer");
});

// 9 TER. LA SAUVEGARDE (page Réglages)

// Lire la date de la dernière sauvegarde (ou null s'il n'y en a jamais eu)
function dateDerniereSauvegarde() {
  try {
    const texte = localStorage.getItem(CLE_DERNIERE_SAUVEGARDE);
    return texte ? new Date(texte) : null;
  } catch (erreur) {
    return null;
  }
}

// Afficher la date de la dernière sauvegarde, et le rappel sur l'accueil si besoin
function afficherInfoSauvegarde() {
  const derniere = dateDerniereSauvegarde();

  if (derniere === null) {
    infoSauvegarde.textContent = "Aucune sauvegarde faite sur cet appareil.";
    texteRappelSauvegarde.textContent = "Tu n'as encore jamais fait de sauvegarde.";
    rappelSauvegarde.classList.remove("cache");
    return;
  }

  infoSauvegarde.textContent = "Dernière sauvegarde : le " +
    derniere.toLocaleDateString("fr-BE") + " à " +
    derniere.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }) + ".";

  // Nombre de jours depuis la dernière sauvegarde (Math.floor = arrondi vers le bas)
  const jours = Math.floor((new Date() - derniere) / (24 * 60 * 60 * 1000));
  if (jours > 7) {
    texteRappelSauvegarde.textContent = "Dernière sauvegarde il y a " + jours + " jours.";
    rappelSauvegarde.classList.remove("cache");
  } else {
    rappelSauvegarde.classList.add("cache");
  }
}

// Proposer un fichier au téléchargement.
// Dans la version téléphone (ouverte dans Claude), un simple lien de téléchargement est bloqué :
// on passe alors par l'outil de téléchargement de Claude ("downloads"), qui demande ta confirmation.
// Sur le PC (Live Server), cet outil n'existe pas : on utilise le lien classique.
// "donnees" : le contenu (un texte, ou les octets d'un fichier Excel) ; "typeFichier" : sa nature.
async function proposerFichier(nomFichier, donnees, typeFichier) {
  if (window.claude && typeof window.claude.use === "function") {
    const outil = await window.claude.use("downloads");
    if (outil) {
      await outil.save({ filename: nomFichier, data: donnees });   // s'arrête en erreur si tu refuses
      return;
    }
  }

  // Le lien classique : un "Blob" est un fichier fabriqué dans le navigateur, à partir des données.
  // On crée un lien invisible vers ce fichier, et on clique dessus.
  const fichier = new Blob([donnees], { type: typeFichier || "application/json" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(fichier);
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(function () {
    URL.revokeObjectURL(lien.href);   // on libère la mémoire après le téléchargement
  }, 1000);
}

// Le bouton "Télécharger une sauvegarde"
// "async" permet d'attendre (await) la réponse de l'outil de téléchargement.
document.getElementById("bouton-sauvegarder").addEventListener("click", async function () {
  const maintenant = new Date();
  const messageSauvegarde = document.getElementById("message-sauvegarde");
  messageSauvegarde.textContent = "";
  messageSauvegarde.className = "";

  // Le contenu du fichier : une étiquette pour reconnaître nos sauvegardes, la date, et toutes les données
  const contenu = {
    appli: "stock-bar",
    format: 1,
    date: maintenant.toISOString(),
    produits: produits,
    mouvements: mouvements,
    recaps: recaps,
    apparence: apparence,          // les couleurs et le nom : utile pour installer l'appli chez un client
    fournisseurs: fournisseurs     // la liste des fournisseurs, leurs jours et leurs coordonnées (version 3.0)
  };
  // "fr-CA" écrit la date sous la forme 2026-11-06 : pratique pour trier les fichiers
  const nomFichier = "sauvegarde-stock-bar-" + maintenant.toLocaleDateString("fr-CA") + ".json";

  try {
    await proposerFichier(nomFichier, JSON.stringify(contenu, null, 2));
  } catch (erreur) {
    // Téléchargement refusé ou impossible : on ne note PAS de date de sauvegarde
    console.log(erreur);
    messageSauvegarde.className = "erreur";
    messageSauvegarde.textContent = "La sauvegarde n'a pas été enregistrée.";
    return;
  }

  // On retient la date de cette sauvegarde
  try {
    localStorage.setItem(CLE_DERNIERE_SAUVEGARDE, maintenant.toISOString());
  } catch (erreur) {
    console.log(erreur);
  }
  afficherInfoSauvegarde();
});

// 9 QUATER. LA RESTAURATION (page Réglages)
// La sauvegarde lue dans le fichier, en attente de confirmation (ou null)
let sauvegardeEnAttente = null;

function annulerRestauration() {
  sauvegardeEnAttente = null;
  zoneConfirmationRestauration.classList.add("cache");
  champRestauration.value = "";
}

champRestauration.addEventListener("change", function () {
  const fichier = champRestauration.files[0];
  if (!fichier) {
    return;
  }
  messageRestauration.textContent = "";
  messageRestauration.className = "";

  const lecteur = new FileReader();
  lecteur.onload = function (evenement) {
    try {
      const donnees = JSON.parse(evenement.target.result);

      // On vérifie que c'est bien une de NOS sauvegardes, avec des listes dedans
      if (donnees.appli !== "stock-bar" || !Array.isArray(donnees.produits) || !Array.isArray(donnees.mouvements)) {
        throw new Error("Ce n'est pas une sauvegarde de l'appli");
      }

      // Tout est bon : on montre un résumé et on attend la confirmation
      sauvegardeEnAttente = donnees;
      const date = new Date(donnees.date);
      resumeRestauration.textContent = "Sauvegarde du " + date.toLocaleDateString("fr-BE") + " à " +
        date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" }) + " : " +
        donnees.produits.length + " produit(s), " + donnees.mouvements.length + " mouvement(s). " +
        "Tes données actuelles (" + produits.length + " produits) seront remplacées.";
      zoneConfirmationRestauration.classList.remove("cache");
    } catch (erreur) {
      console.log(erreur);
      annulerRestauration();
      messageRestauration.className = "erreur";
      messageRestauration.textContent = "Ce fichier n'est pas une sauvegarde valable de l'appli.";
    }
  };
  lecteur.readAsText(fichier);
});

document.getElementById("bouton-confirmer-restauration").addEventListener("click", function () {
  if (sauvegardeEnAttente === null) {
    return;
  }
  produits = sauvegardeEnAttente.produits;
  mouvements = sauvegardeEnAttente.mouvements;
  // Les anciennes sauvegardes n'ont pas de récapitulatifs : on garde alors une liste vide
  recaps = Array.isArray(sauvegardeEnAttente.recaps) ? sauvegardeEnAttente.recaps : [];
  // Les sauvegardes d'avant la version 2.7 n'ont pas d'apparence : on garde alors celle de l'appareil
  if (sauvegardeEnAttente.apparence) {
    apparence = nettoyerApparence(sauvegardeEnAttente.apparence);
    enregistrerApparence();
    appliquerApparence();
  }
  // Les sauvegardes d'avant la version 3.0 n'ont pas de liste de fournisseurs : on garde celle de l'appareil
  if (Array.isArray(sauvegardeEnAttente.fournisseurs)) {
    fournisseurs = nettoyerFournisseurs(sauvegardeEnAttente.fournisseurs);
    enregistrerFournisseurs();
  }
  verifierFournisseursDesProduits();
  annulerRestauration();
  afficherProduits();   // enregistre les nouvelles données et redessine tout
  messageRestauration.className = "";
  messageRestauration.textContent = "Sauvegarde restaurée : " + produits.length + " produit(s).";
});

document.getElementById("bouton-annuler-restauration").addEventListener("click", function () {
  annulerRestauration();
  messageRestauration.className = "";
  messageRestauration.textContent = "Restauration annulée : rien n'a changé.";
});

// 9 QUINQUIES. LES RÉCAPITULATIFS MENSUELS

// La "clé" d'un mois : "2026-11" pour novembre 2026 (padStart ajoute le 0 devant 1 à 9)
function cleDuMois(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

// Le titre d'un mois : "2026-11" => "Novembre 2026"
function titreDuMois(cle) {
  const morceaux = cle.split("-");   // ["2026", "11"]
  const date = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);
  const texte = date.toLocaleDateString("fr-BE", { month: "long", year: "numeric" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);   // majuscule au début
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
  const morceaux = cle.split("-");
  const debut = new Date(Number(morceaux[0]), Number(morceaux[1]) - 1, 1);   // le 1er du mois à 0 h
  const fin = new Date(Number(morceaux[0]), Number(morceaux[1]), 1);         // le 1er du mois suivant

  // Les compteurs, préparés jour par jour (du 1er jusqu'à la fin du mois, ou jusqu'à aujourd'hui)
  const ventesParJour = {};       // ex. : { "2026-11-06": 12 }
  const ventesParSemaine = {};    // ex. : { "2026-11-03": 45 } (clé = le lundi)
  const ventesParProduit = {};    // ex. : { "Aperol": 5 }
  const livraisonsParProduit = {};
  const dernierJour = enCours ? new Date() : new Date(fin - 1);
  for (let jour = new Date(debut); jour <= dernierJour; jour.setDate(jour.getDate() + 1)) {
    ventesParJour[jour.toLocaleDateString("fr-CA")] = 0;
    ventesParSemaine[lundiDe(jour).toLocaleDateString("fr-CA")] = 0;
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
      const cleJour = date.toLocaleDateString("fr-CA");
      const cleSemaine = lundiDe(date).toLocaleDateString("fr-CA");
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
      valeur: Math.round(quantite * prix * 100) / 100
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
    valeurFin: Math.round(valeurFin * 100) / 100,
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
    return `<div class="ligne-accueil"><span>Semaine du ${lundi.toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit" })}</span><span>${ligne.quantite} vendu(s)</span></div>`;
  }).join("");

  let plusVendus = recap.ventesParProduit.slice(0, 5).map(function (ligne) {
    return `<div class="ligne-accueil"><span>${ligne.produit}</span><span>${ligne.quantite}</span></div>`;
  }).join("");
  if (plusVendus === "") {
    plusVendus = `<p class="aide">Aucune vente enregistrée.</p>`;
  }

  return `
    <section class="carte">
      <h2>${recap.titre}${badge}</h2>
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
      <button type="button" data-recap="${recap.mois}">Télécharger en Excel</button>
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

  if (typeof XLSX === "undefined") {
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Impossible de créer le fichier Excel : vérifie ta connexion internet et recharge la page.";
    return;
  }

  const moisActuel = cleDuMois(new Date());
  const recap = cle === moisActuel
    ? construireRecap(cle, true)
    : recaps.find(function (r) { return r.mois === cle; });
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
    "Détail par semaine": typeof feuilleExcelSemaines === "function" ? feuilleExcelSemaines(cle) : [],
    "Par catégorie": typeof feuilleExcelCategories === "function" ? feuilleExcelCategories(cle) : [],
    "Par jour": recap.ventesParJour.map(function (l) {
      return { "Jour": new Date(l.jour + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    "Par semaine": recap.ventesParSemaine.map(function (l) {
      return { "Semaine du lundi": new Date(l.lundi + "T00:00:00").toLocaleDateString("fr-BE"), "Bouteilles vendues": l.quantite };
    }),
    // Version 4.8 : avec la catégorie, rangé par catégorie (voir rapport.js)
    "Par produit": typeof feuilleExcelParProduit === "function" ? feuilleExcelParProduit(cle) :
      recap.ventesParProduit.map(function (l) {
        return { "Produit": l.produit, "Bouteilles vendues": l.quantite };
      }),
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
  const nomMois = recap.titre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(" ", "-");
  try {
    await proposerFichier("Stock-" + nomMois + ".xlsx", octets,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  } catch (erreur) {
    console.log(erreur);
    messageRecaps.className = "erreur";
    messageRecaps.textContent = "Le fichier n'a pas été téléchargé.";
  }
}

// Un seul écouteur pour tous les boutons "Télécharger en Excel"
listeRecaps.addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-recap]");
  if (bouton) {
    telechargerRecapExcel(bouton.dataset.recap);
  }
});

// 10. L'IMPORT DU FICHIER EXCEL (page Réglages)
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

// Transforme une case en prix : nombre à virgule, arrondi au centime (vide ou texte = 0)
// Math.round(x * 100) / 100 arrondit à 2 chiffres après la virgule : 16.0247 => 16.02
function enPrix(valeur) {
  const nombre = Number(String(valeur).replace(",", "."));   // accepte "15,12" comme "15.12"
  if (isNaN(nombre) || nombre < 0) {
    return 0;
  }
  return Math.round(nombre * 100) / 100;
}

// Transforme une case Excel en nombre entier (case vide ou texte = 0)
function enNombre(valeur) {
  const nombre = Number(valeur);
  if (isNaN(nombre) || nombre < 0) {
    return 0;
  }
  return Math.floor(nombre);
}

champFichier.addEventListener("change", function () {
  const fichier = champFichier.files[0];
  if (!fichier) {
    return;
  }

  // Sécurité : la bibliothèque SheetJS doit être chargée (il faut internet)
  if (typeof XLSX === "undefined") {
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

// 11. AU CHARGEMENT DE LA PAGE : on crée les récapitulatifs manquants,
// on applique l'apparence choisie, on verrouille si un code existe, puis on affiche l'accueil
appliquerApparence();
verifierFournisseursDesProduits();
remplirSelectFournisseurs();
verifierRecaps();
appliquerVerrouillage();
allerA("accueil");
