// =====================================================================
// ACCUEIL.JS - L'ACCUEIL : LES COMMANDES DU JOUR
// =====================================================================
// L'accueil montre les fournisseurs à commander aujourd'hui (selon leur jour de commande),
// puis le prochain jour de commande, puis les fournisseurs sans jour fixe qui ont quelque chose à commander.

// La date du jour, écrite pour le titre : "Lundi 30 novembre"
function titreDuJour() {
  return majuscule(new Date().toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" }));
}

// Le résumé d'une commande : "8 produits · 5 cartons, 1 casier, 3 bouteilles"
function resumeCommande(aCommander) {
  const totaux = { carton: 0, casier: 0, bouteille: 0 };
  aCommander.forEach(function (produit) {
    const type = estParLot(produit) ? typeDuLot(produit) : "bouteille";
    totaux[type] = totaux[type] + quantiteSuggeree(produit);
  });
  const morceaux = [];
  ["carton", "casier", "bouteille"].forEach(function (type) {
    if (totaux[type] > 0) {
      morceaux.push(totaux[type] + " " + type + (totaux[type] > 1 ? "s" : ""));
    }
  });
  const nombre = aCommander.length + (aCommander.length > 1 ? " produits" : " produit");
  return nombre + " · " + morceaux.join(", ");
}

// Une ligne de l'accueil (version 2.8.1 : toute la ligne se touche). "avecBouton" = true pour le jour même (gros bouton "Préparer"),
// false pour les autres jours (une simple pastille "3 produits", qu'on peut aussi toucher).
function ligneFournisseurDuJour(fournisseur, position, avecBouton) {
  const aCommander = produitsACommander(fournisseur.nom);
  // Version 3.0 : une commande déjà envoyée et pas encore reçue => "en attente", la ligne ouvre la réception
  const envoi = commandeEnAttente(fournisseur.nom);
  if (envoi) {
    return `
      <div class="ligne-jour cliquable" data-livraison="${proteger(fournisseur.nom)}">
        <div>
          <span class="nom">${proteger(fournisseur.titre)}</span>
          <span class="resume">Commandé ${NOMS_JOURS[envoi.getDay()]} · en attente de livraison</span>
        </div>
        <button type="button" class="pastille-attente" data-livraison="${proteger(fournisseur.nom)}">Réceptionner</button>
      </div>
    `;
  }
  let droite;
  let resume;
  if (aCommander.length === 0) {
    droite = `<span class="pastille-ok">Rien à commander</span>`;
    resume = "Tout est au-dessus des seuils";
  } else if (avecBouton) {
    droite = `<button type="button" class="bouton-preparer" data-preparer="${position}">Préparer</button>`;
    resume = resumeCommande(aCommander);
  } else {
    droite = `<button type="button" class="pastille-commande" data-preparer="${position}">${aCommander.length} à commander</button>`;
    resume = resumeCommande(aCommander);
  }
  // S'il y a quelque chose à commander, TOUTE la ligne se touche (pas seulement le bouton)
  const cliquable = aCommander.length > 0;
  return `
    <div class="ligne-jour${cliquable ? " cliquable" : ""}" ${cliquable ? `data-preparer="${position}"` : ""}>
      <div>
        <span class="nom">${proteger(fournisseur.titre)}</span>
        <span class="resume">${resume}</span>
      </div>
      ${droite}
    </div>
  `;
}

// Les fournisseurs (avec leur position dans la liste) qui se commandent un jour donné (0 à 6)
function fournisseursDuJour(jour) {
  const liste = [];
  fournisseurs.forEach(function (fournisseur, position) {
    if (fournisseur.jours.includes(jour)) {
      liste.push({ fournisseur: fournisseur, position: position });
    }
  });
  return liste;
}

function afficherCommandesDuJour() {
  const aujourdhui = new Date().getDay();   // 0 = dimanche, 1 = lundi...
  pastilleJour.textContent = NOMS_JOURS[aujourdhui];

  // 1. AUJOURD'HUI
  const duJour = fournisseursDuJour(aujourdhui);
  if (duJour.length === 0) {
    commandesAujourdhui.innerHTML = `<p class="aide">Pas de commande prévue le ${NOMS_JOURS[aujourdhui]}.</p>`;
  } else {
    commandesAujourdhui.innerHTML = duJour.map(function (element) {
      return ligneFournisseurDuJour(element.fournisseur, element.position, true);
    }).join("");
  }

  // 2. LE PROCHAIN JOUR DE COMMANDE (on cherche dans les 6 jours suivants)
  let html = "";
  for (let decalage = 1; decalage <= 6; decalage++) {
    const jour = (aujourdhui + decalage) % 7;   // % 7 : après samedi (6), on revient à dimanche (0)
    const prochains = fournisseursDuJour(jour);
    if (prochains.length > 0) {
      titreProchaine.textContent = decalage === 1
        ? "Demain (" + NOMS_JOURS[jour] + ")"
        : "Prochaine commande : " + NOMS_JOURS[jour];
      html = prochains.map(function (element) {
        return ligneFournisseurDuJour(element.fournisseur, element.position, false);
      }).join("");
      break;   // on a trouvé le prochain jour : on arrête de chercher
    }
  }
  commandesProchaines.innerHTML = html || `<p class="aide">Aucun jour de commande réglé.</p>`;

  // 3. AU BESOIN (version 4.3) : les fournisseurs sans jour de commande (ex. : Romboots).
  // On les commande quand il le faut : la carte le rappelle, montre ceux qui ont quelque chose
  // à commander, et cite les autres pour penser à vérifier leur stock.
  let htmlSansJour = "";
  const rienACommander = [];
  fournisseurs.forEach(function (fournisseur, position) {
    if (fournisseur.jours.length > 0 || fournisseur.nom === NOM_A_DEFINIR) {
      return;
    }
    if (nombreDeProduits(fournisseur.nom) === 0) {
      return;   // fournisseur sans produit : rien à surveiller
    }
    if (produitsACommander(fournisseur.nom).length > 0) {
      htmlSansJour += ligneFournisseurDuJour(fournisseur, position, true);
    } else {
      rienACommander.push(fournisseur.titre);
    }
  });
  if (rienACommander.length > 0) {
    htmlSansJour += `<p class="aide">Rien à commander pour l'instant chez : ${proteger(rienACommander.join(", "))}.</p>`;
  }
  commandesSansJour.innerHTML = htmlSansJour;
  carteSansJour.classList.toggle("cache", htmlSansJour === "");

  // Le titre en haut de l'écran : la date du jour
  if (pageActuelle === "accueil") {
    titrePage.textContent = titreDuJour();
  }
}

// "Préparer" (ou une pastille) : on ouvre la page À commander, directement sur ce fournisseur
document.getElementById("page-accueil").addEventListener("click", function (evenement) {
  // Une commande en attente : on ouvre la réception de livraison de ce fournisseur
  const attente = evenement.target.closest("[data-livraison]");
  if (attente) {
    ouvrirLivraison(attente.dataset.livraison);
    return;
  }
  const bouton = evenement.target.closest("[data-preparer]");
  if (!bouton) {
    return;
  }
  allerA("commander");
  const section = document.getElementById("commande-fournisseur-" + bouton.dataset.preparer);
  if (section) {
    section.scrollIntoView();   // fait défiler la page jusqu'à ce fournisseur
  }
});

// "Chercher un produit" : la page Tout le stock, avec le curseur dans la barre de recherche
document.getElementById("bouton-chercher").addEventListener("click", function () {
  viderRecherche();
  allerA("stock");
  champRecherche.focus();
});
