// =====================================================================
// FOURNISSEURS.JS - LES FOURNISSEURS DANS LES RÉGLAGES
// =====================================================================
// Le nom affiché, les jours de commande, le téléphone et l'e-mail de chaque fournisseur ;
// on peut aussi en ajouter un, ou supprimer un fournisseur qui n'a plus aucun produit.

// La liste des fournisseurs dans le formulaire "Ajouter un produit"
function remplirSelectFournisseurs() {
  const choix = champFournisseur.value;
  champFournisseur.innerHTML = `<option value="">-- Choisir --</option>` + fournisseurs.map(function (f) {
    return `<option value="${proteger(f.nom)}">${proteger(f.titre)}</option>`;
  }).join("");
  champFournisseur.value = choix;
}

function afficherReglageFournisseurs() {
  const ordreJours = [1, 2, 3, 4, 5, 6, 0];   // du lundi au dimanche
  const lettres = { 1: "Lu", 2: "Ma", 3: "Me", 4: "Je", 5: "Ve", 6: "Sa", 0: "Di" };
  let html = "";
  fournisseurs.forEach(function (f, index) {
    if (f.nom === NOM_A_DEFINIR) {
      return;   // "À définir" n'est pas un vrai fournisseur : rien à régler
    }
    const nbProduits = nombreDeProduits(f.nom);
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
let minuteurFournisseur = null;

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
    clearTimeout(minuteurFournisseur);
    minuteurFournisseur = setTimeout(function () {
      indexFournisseurASupprimer = null;
      afficherReglageFournisseurs();
    }, 5000);
    return;
  }
  clearTimeout(minuteurFournisseur);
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
