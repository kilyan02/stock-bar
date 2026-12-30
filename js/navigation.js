// =====================================================================
// NAVIGATION.JS - LE MENU ET LES PAGES
// =====================================================================
// Un bouton par fournisseur dans le menu, avec son nombre de produits
function construireMenuFournisseurs() {
  let html = "";
  fournisseurs.forEach(function (fournisseur) {
    const nombre = nombreDeProduits(fournisseur.nom);
    if (nombre === 0 && fournisseur.nom === NOM_A_DEFINIR) {
      return;   // "À définir" n'apparaît que s'il contient des produits
    }
    const estActif = pageActuelle === "stock" && fournisseurAffiche === fournisseur.nom;
    html += `
      <button type="button" class="lien-menu ${estActif ? "actif" : ""}" data-page="stock" data-fournisseur="${proteger(fournisseur.nom)}">
        <span>${proteger(fournisseur.nom)}</span><span class="nombre-menu">${nombre}</span>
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

  // Le titre en haut (l'accueil et le stock ont un titre calculé)
  const titres = {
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
  if (page === "responsable") {
    afficherHistoriquePrix();
  }
  window.scrollTo(0, 0);   // on remonte en haut de la nouvelle page

  // Le mode tablette est ouvert par-dessus : on le redessine aussi
  if (tabletteOuverte()) {
    dessinerTablette();
    if (afficheSoiree) {
      dessinerSoiree();
    }
  }
  // Des données plus récentes attendaient la fin d'une saisie : c'est peut-être le bon moment (synchro.js)
  appliquerVersionEnAttente();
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
