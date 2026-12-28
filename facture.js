// =====================================================================
// FACTURE.JS - LIRE UNE FACTURE (photo ou PDF) (version 4.1)
// =====================================================================
// Dans la page "Livraison reçue", le bouton "Lire une facture" :
// 1. On choisit le PDF reçu par e-mail, ou une photo de la facture papier.
// 2. L'appli lit le texte de la facture DIRECTEMENT DANS L'APPAREIL (gratuit, rien n'est envoyé) :
//    - un PDF : on récupère le texte du fichier (fiable si le PDF vient d'un logiciel de facturation) ;
//    - une photo : on utilise Tesseract, un outil gratuit de lecture de texte (moins fiable).
// 3. Pour chaque ligne lue, l'appli cherche le produit qui ressemble le plus, la quantité et le prix.
// 4. Elle affiche le résultat. On vérifie, on corrige, puis on valide : les quantités sont ajoutées
//    au stock (comme une livraison) et les prix d'achat sont mis à jour.
// 5. L'appli retient les corrections : la prochaine facture du même fournisseur sera mieux reconnue.
//
// Plus tard, une IA pourra remplacer l'étape 2 et 3 : il suffira de changer la fonction lireFacture().

// Les correspondances retenues : { "bardolino doc": "Bardolino - Aldo Adami" }
// Elles sont synchronisées entre les appareils comme le reste.
const CLE_CORRESPONDANCES = "stock-bar-correspondances-factures";
CLES_SYNCHRO.push(CLE_CORRESPONDANCES);

const TAILLE_MAX_IMAGE = 2000;            // en pixels : assez pour lire le texte d'une photo

// Les outils de lecture, chargés depuis internet seulement quand on en a besoin (ils sont lourds)
const OUTIL_PDF = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const OUTIL_PDF_TRAVAILLEUR = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const OUTIL_PHOTO = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const OUTIL_PHOTO_OPTIONS = {
  workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
  corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
  langPath: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/fra@1.0.0/4.0.0_best_int"
};

let lignesFacture = [];       // ce qui a été lu : [{ texte, produit, quantite, prix }]
let fournisseurFacture = "";  // le fournisseur reconnu sur la facture
let attenteFacture = false;   // le bouton "Ajouter au stock" attend une 2e pression
let minuteurFacture = null;

const champFichierFacture = document.getElementById("champ-fichier-facture");
const zoneFacture = document.getElementById("zone-facture");
const messageFacture = document.getElementById("message-facture");
const boutonValiderFacture = document.getElementById("bouton-valider-facture");

function ecrireMessageFacture(classe, texte) {
  messageFacture.className = classe;
  messageFacture.textContent = texte;
}

// Un texte "simplifié" pour comparer : minuscules, sans accents, espaces uniques
function simplifier(texte) {
  return String(texte || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // enlève les accents
    .replace(/\s+/g, " ")
    .trim();
}

// Le bouton "Lire une facture" ouvre le choix du fichier (PDF, photo ou appareil photo)
document.getElementById("bouton-lire-facture").addEventListener("click", function () {
  champFichierFacture.value = "";   // pour pouvoir choisir deux fois le même fichier
  champFichierFacture.click();
});

champFichierFacture.addEventListener("change", async function () {
  const fichier = champFichierFacture.files[0];
  if (!fichier) {
    return;
  }
  try {
    const resultat = await lireFacture(fichier);
    afficherResultatFacture(resultat);
  } catch (erreur) {
    console.log("Lecture de facture impossible :", erreur);
    ecrireMessageFacture("attention", (erreur && erreur.message) || "La lecture n'a pas marché.");
  }
});

// ---------------------------------------------------------------------
// 1. LIRE LE TEXTE DE LA FACTURE
// ---------------------------------------------------------------------
// Renvoie { fournisseur, lignes: [{ texte, produit, quantite_bouteilles, prix_unitaire }] }
async function lireFacture(fichier) {
  let lignesDeTexte;
  if (fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name)) {
    ecrireMessageFacture("", "Lecture du PDF...");
    lignesDeTexte = await lireTexteDuPDF(fichier);
  } else if (fichier.type.startsWith("image/") || /\.(jpe?g|png|heic|webp)$/i.test(fichier.name)) {
    ecrireMessageFacture("", "Lecture de la photo... (20 à 60 secondes la première fois)");
    lignesDeTexte = await lireTexteDeLaPhoto(fichier);
  } else {
    throw new Error("Choisis une photo ou un fichier PDF.");
  }
  if (lignesDeTexte.join("").trim().length < 20) {
    throw new Error("Aucun texte trouvé. Si c'est un PDF scanné, prends plutôt une photo nette de la facture.");
  }
  return analyserLignes(lignesDeTexte);
}

// Charger un outil (un fichier JavaScript) depuis internet, une seule fois
const outilsCharges = {};
function chargerOutil(adresse) {
  if (!outilsCharges[adresse]) {
    outilsCharges[adresse] = new Promise(function (resoudre, rejeter) {
      const script = document.createElement("script");
      script.src = adresse;
      script.onload = resoudre;
      script.onerror = function () {
        delete outilsCharges[adresse];
        rejeter(new Error("Impossible de charger l'outil de lecture : vérifie la connexion internet."));
      };
      document.head.appendChild(script);
    });
  }
  return outilsCharges[adresse];
}

// Le texte d'un PDF, ligne par ligne. Dans un PDF, chaque morceau de texte a une position :
// les morceaux à la même hauteur forment une ligne, qu'on remet dans l'ordre de gauche à droite.
async function lireTexteDuPDF(fichier) {
  await chargerOutil(OUTIL_PDF);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = OUTIL_PDF_TRAVAILLEUR;
  const donnees = new Uint8Array(await fichier.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data: donnees }).promise;
  const lignes = [];
  for (let numero = 1; numero <= Math.min(pdf.numPages, 10); numero++) {
    const page = await pdf.getPage(numero);
    const contenu = await page.getTextContent();
    const parHauteur = [];   // [{ y, morceaux: [{ x, texte }] }]
    contenu.items.forEach(function (morceau) {
      if (!morceau.str || !morceau.str.trim()) {
        return;
      }
      const x = morceau.transform[4];
      const y = morceau.transform[5];
      let ligne = parHauteur.find(function (l) { return Math.abs(l.y - y) < 3; });
      if (!ligne) {
        ligne = { y: y, morceaux: [] };
        parHauteur.push(ligne);
      }
      ligne.morceaux.push({ x: x, texte: morceau.str.trim() });
    });
    parHauteur.sort(function (a, b) { return b.y - a.y; });   // de haut en bas
    parHauteur.forEach(function (ligne) {
      ligne.morceaux.sort(function (a, b) { return a.x - b.x; });
      lignes.push(ligne.morceaux.map(function (m) { return m.texte; }).join("  "));
    });
  }
  return lignes;
}

// Le texte d'une photo, avec Tesseract (lecture en français)
async function lireTexteDeLaPhoto(fichier) {
  const image = await chargerImage(fichier);
  const echelle = Math.min(1, TAILLE_MAX_IMAGE / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  const contexte = toile.getContext("2d");
  contexte.filter = "grayscale(1) contrast(1.3)";   // noir et blanc plus contrasté : plus facile à lire
  contexte.drawImage(image, 0, 0, toile.width, toile.height);

  await chargerOutil(OUTIL_PHOTO);
  const travailleur = await window.Tesseract.createWorker("fra", 1, Object.assign({
    logger: function (info) {
      if (info.status === "recognizing text") {
        ecrireMessageFacture("", "Lecture de la photo... " + Math.round(info.progress * 100) + " %");
      }
    }
  }, OUTIL_PHOTO_OPTIONS));
  try {
    const resultat = await travailleur.recognize(toile);
    return resultat.data.text.split("\n");
  } finally {
    await travailleur.terminate();
  }
}

// Ouvrir une photo pour pouvoir la redimensionner
function chargerImage(fichier) {
  return new Promise(function (resoudre, rejeter) {
    const adresse = URL.createObjectURL(fichier);
    const image = new Image();
    image.onload = function () { URL.revokeObjectURL(adresse); resoudre(image); };
    image.onerror = function () { rejeter(new Error("Impossible d'ouvrir cette photo (format non reconnu).")); };
    image.src = adresse;
  });
}

// ---------------------------------------------------------------------
// 2. COMPRENDRE LES LIGNES : quel produit, combien, quel prix
// ---------------------------------------------------------------------
// Les nombres d'une ligne, avec leur position. "12,50" devient 12.5.
// On ignore ceux qui font partie d'un nom : "75cl", "1,5 L", "37,5 cl", "12 ans", "0,0 %", les années.
function nombresDeLaLigne(ligne) {
  const nombres = [];
  const motif = /(\d{1,3}(?:[ .]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)(\s*(?:cl|ml|l|ltr|ans|%|x\b|°))?/gi;
  let trouve;
  while ((trouve = motif.exec(ligne)) !== null) {
    if (trouve[2]) {
      continue;   // suivi d'une unité : c'est une contenance, pas une quantité ni un prix
    }
    const brut = trouve[1];
    const valeur = Number(brut.replace(/[ .](?=\d{3}\b)/g, "").replace(",", "."));
    const estDecimal = /[.,]\d{1,3}$/.test(brut) && !/[ .]\d{3}$/.test(brut);
    if (!estDecimal && valeur >= 1900 && valeur <= 2100) {
      continue;   // une année (millésime, date)
    }
    nombres.push({ valeur: valeur, decimal: estDecimal, position: trouve.index });
  }
  return nombres;
}

// Trouver la quantité et le prix dans les nombres d'une ligne.
// Le plus sûr : trois nombres tels que quantité × prix = total (ex. : 6 × 8,50 = 51,00).
function quantiteEtPrix(nombres) {
  for (let i = 0; i < nombres.length; i++) {
    for (let j = i + 1; j < nombres.length; j++) {
      for (let k = j + 1; k < nombres.length; k++) {
        const q = nombres[i].valeur;
        const p = nombres[j].valeur;
        const t = nombres[k].valeur;
        if (q >= 1 && q <= 999 && Number.isInteger(q) && p > 0 && Math.abs(q * p - t) <= Math.max(0.05, t * 0.01)) {
          return { quantite: q, prix: p, sur: true };
        }
      }
    }
  }
  // Sinon : la quantité est le dernier nombre entier avant le premier prix (nombre à virgule)
  const premierPrix = nombres.findIndex(function (n) { return n.decimal; });
  const avant = premierPrix === -1 ? nombres : nombres.slice(0, premierPrix);
  const entiers = avant.filter(function (n) { return Number.isInteger(n.valeur) && n.valeur >= 1 && n.valeur <= 999; });
  return {
    quantite: entiers.length ? entiers[entiers.length - 1].valeur : 0,
    prix: premierPrix === -1 ? 0 : nombres[premierPrix].valeur,
    sur: false
  };
}

// La partie "désignation" d'une ligne : le texte sans les nombres ni les symboles.
// C'est elle qu'on retient pour reconnaître la ligne la prochaine fois.
function designation(ligne) {
  return simplifier(ligne)
    .replace(/\d+([.,]\d+)?\s*(cl|ml|l|ltr|ans|%|°)?/g, " ")
    .replace(/[^a-z' &-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Les mots d'un nom qui comptent pour reconnaître un produit (on oublie les petits mots)
const MOTS_INUTILES = ["les", "des", "del", "della", "dei", "di", "da", "de", "du", "la", "le", "et", "and",
  "vin", "vino", "bouteille", "bouteilles", "carton", "casier", "btl", "bt", "fles", "sans", "alcool"];
function motsImportants(texte) {
  return simplifier(texte).replace(/[^a-z0-9 ]/g, " ").split(" ").filter(function (mot) {
    return mot.length >= 3 && !MOTS_INUTILES.includes(mot) && !/^\d+$/.test(mot);
  });
}

// Le produit qui ressemble le plus à une ligne de facture (ou null).
// Score = part des mots importants du produit qu'on retrouve dans la ligne.
// Un mot coupé ou mal lu (ex. "Valpolicela") compte quand même s'il commence pareil.
function produitLePlusProche(ligne) {
  const motsLigne = motsImportants(ligne);
  if (motsLigne.length === 0) {
    return null;
  }
  let meilleur = null;
  let meilleurScore = 0;
  produits.forEach(function (produit) {
    const motsProduit = motsImportants(produit.nom);
    if (motsProduit.length === 0) {
      return;
    }
    let trouves = 0;
    motsProduit.forEach(function (mot) {
      const present = motsLigne.some(function (m) {
        return m === mot || (mot.length >= 5 && m.length >= 5 && (m.startsWith(mot.slice(0, 5)) || mot.startsWith(m.slice(0, 5))));
      });
      if (present) {
        trouves = trouves + 1;
      }
    });
    // On préfère le produit dont le plus de mots sont trouvés, puis le plus précis (le plus de mots)
    const score = trouves / motsProduit.length + trouves * 0.01;
    if (score > meilleurScore) {
      meilleurScore = score;
      meilleur = produit;
    }
  });
  return meilleurScore >= 0.6 ? meilleur : null;
}

// Repérer le fournisseur : son nom apparaît souvent en haut de la facture
function fournisseurDeLaFacture(lignesDeTexte) {
  const texte = simplifier(lignesDeTexte.slice(0, 25).join(" "));
  const trouve = fournisseurs.find(function (f) {
    return f.nom !== NOM_A_DEFINIR && f.nom.length >= 4 && texte.includes(simplifier(f.nom));
  });
  return trouve ? trouve.nom : "";
}

// Transformer les lignes de texte en lignes de facture
function analyserLignes(lignesDeTexte) {
  const correspondances = charger(CLE_CORRESPONDANCES, {});
  const resultat = { fournisseur: fournisseurDeLaFacture(lignesDeTexte), lignes: [] };
  lignesDeTexte.forEach(function (brute) {
    const ligne = brute.trim();
    const nom = designation(ligne);
    if (nom.length < 4) {
      return;
    }
    const nombres = nombresDeLaLigne(ligne);
    const qp = quantiteEtPrix(nombres);
    // 1. Une ligne déjà corrigée une fois précédente : on la reconnaît à coup sûr
    let produit = correspondances[nom] ? produits.find(function (p) { return p.nom === correspondances[nom]; }) : null;
    // 2. Sinon, le produit qui ressemble le plus
    if (!produit) {
      produit = produitLePlusProche(ligne);
    }
    // On garde : les lignes reconnues, et les lignes qui ressemblent à un article (quantité et prix),
    // pour pouvoir les relier à un produit à la main
    const ressembleAUnArticle = qp.sur || (qp.quantite > 0 && qp.prix > 0);
    if (!produit && !ressembleAUnArticle) {
      return;
    }
    if (produit && qp.quantite === 0 && !correspondances[nom]) {
      return;   // un nom de produit sans quantité : sans doute un titre ou une remarque
    }
    resultat.lignes.push({
      texte: ligne,
      cle: nom,
      produit: produit ? produit.nom : null,
      quantite_bouteilles: qp.quantite,
      prix_unitaire: qp.prix || null
    });
  });
  return resultat;
}

// ---------------------------------------------------------------------
// L'ÉCRAN DE VÉRIFICATION
// ---------------------------------------------------------------------
function afficherResultatFacture(resultat) {
  const correspondances = charger(CLE_CORRESPONDANCES, {});
  const nomsConnus = produits.map(function (p) { return p.nom; });
  fournisseurFacture = resultat.fournisseur || "";

  lignesFacture = (resultat.lignes || []).map(function (ligne) {
    // 1. Une correction retenue d'une fois précédente passe en premier
    // 2. Sinon, le produit proposé par l'IA, s'il existe vraiment dans l'appli
    let nom = correspondances[ligne.cle] || null;
    if (!nom && nomsConnus.includes(ligne.produit)) {
      nom = ligne.produit;
    }
    if (nom && !nomsConnus.includes(nom)) {
      nom = null;   // produit supprimé depuis
    }
    return {
      texte: String(ligne.texte || ""),
      cle: ligne.cle || designation(ligne.texte),
      produit: nom,
      quantite: Math.max(0, Math.round(Number(ligne.quantite_bouteilles) || 0)),
      prix: Number(ligne.prix_unitaire) > 0 ? Math.round(Number(ligne.prix_unitaire) * 100) / 100 : ""
    };
  });

  if (lignesFacture.length === 0) {
    ecrireMessageFacture("attention", "Aucune ligne de produit n'a été trouvée sur cette facture. " +
      "Essaie avec une photo plus nette, bien à plat et bien éclairée.");
    zoneFacture.classList.add("cache");
    return;
  }
  const reconnues = lignesFacture.filter(function (l) { return l.produit; }).length;
  ecrireMessageFacture("", "Facture lue" + (fournisseurFacture ? " (" + fournisseurFacture + ")" : "") + " : " +
    lignesFacture.length + " ligne(s), dont " + reconnues + " reconnue(s). Vérifie, corrige, puis valide.");
  dessinerLignesFacture();
  zoneFacture.classList.remove("cache");
  zoneFacture.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Afficher les lignes lues, chacune avec : le texte de la facture, le produit, la quantité, le prix
function dessinerLignesFacture() {
  const tries = produits.slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, "fr"); });
  let html = "";
  lignesFacture.forEach(function (ligne, index) {
    let options = `<option value="">— Ne pas ajouter —</option>`;
    tries.forEach(function (p) {
      const choisi = p.nom === ligne.produit ? " selected" : "";
      options += `<option value="${echapperFacture(p.nom)}"${choisi}>${echapperFacture(p.nom)}</option>`;
    });
    html += `
      <div class="ligne-facture${ligne.produit ? "" : " non-reconnue"}">
        <p class="texte-facture">Sur la facture : « ${echapperFacture(ligne.texte)} »</p>
        <label for="facture-produit-${index}">Produit dans l'appli</label>
        <select id="facture-produit-${index}" data-facture-produit="${index}">${options}</select>
        <div class="grille-facture">
          <div>
            <label for="facture-quantite-${index}">Bouteilles reçues</label>
            <input type="number" id="facture-quantite-${index}" data-facture-quantite="${index}" min="0" step="1" inputmode="numeric" value="${ligne.quantite}">
            ${boutonLot(ligne, index)}
          </div>
          <div>
            <label for="facture-prix-${index}">Prix par bouteille (€)</label>
            <input type="number" id="facture-prix-${index}" data-facture-prix="${index}" min="0" step="0.01" inputmode="decimal" value="${ligne.prix}">
          </div>
        </div>
      </div>`;
  });
  document.getElementById("liste-facture").innerHTML = html;
}

// Si le produit se compte par carton ou casier, un bouton "× 6" pour convertir une facture
// qui compte en cartons (ex. : "2" cartons → 12 bouteilles)
function boutonLot(ligne, index) {
  const produit = produits.find(function (p) { return p.nom === ligne.produit; });
  if (!produit || !estParLot(produit)) {
    return "";
  }
  return `<button type="button" class="bouton-secondaire bouton-lot-facture" data-facture-lot="${index}"
    title="La facture compte en ${nomDuLot(produit, 2)} : multiplier par ${produit.parCasier}">
    × ${produit.parCasier} (en ${nomDuLot(produit, 2)})</button>`;
}

// Pour afficher un texte sans risque dans la page (un nom avec < ou " ne casse rien)
function echapperFacture(texte) {
  return String(texte).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Le bouton "× 6" : la quantité lue était en cartons, on la convertit en bouteilles
document.getElementById("liste-facture").addEventListener("click", function (evenement) {
  const bouton = evenement.target.closest("[data-facture-lot]");
  if (!bouton) {
    return;
  }
  const index = Number(bouton.dataset.factureLot);
  const ligne = lignesFacture[index];
  const produit = produits.find(function (p) { return p.nom === ligne.produit; });
  if (produit && estParLot(produit)) {
    ligne.quantite = ligne.quantite * produit.parCasier;
    if (ligne.prix > 0) {
      ligne.prix = Math.round(ligne.prix / produit.parCasier * 100) / 100;   // prix par carton → par bouteille
    }
    dessinerLignesFacture();
  }
});

// Les corrections tapées dans l'écran de vérification
document.getElementById("liste-facture").addEventListener("change", function (evenement) {
  const cible = evenement.target;
  if (cible.dataset.factureProduit !== undefined) {
    const ligne = lignesFacture[Number(cible.dataset.factureProduit)];
    ligne.produit = cible.value || null;
    dessinerLignesFacture();   // pour mettre à jour le bouton "× 6"
  } else if (cible.dataset.factureQuantite !== undefined) {
    lignesFacture[Number(cible.dataset.factureQuantite)].quantite = Math.max(0, Math.round(Number(cible.value) || 0));
  } else if (cible.dataset.facturePrix !== undefined) {
    const prix = Number(String(cible.value).replace(",", "."));
    lignesFacture[Number(cible.dataset.facturePrix)].prix = prix > 0 ? prix : "";
  }
});

function remettreBoutonFacture() {
  attenteFacture = false;
  clearTimeout(minuteurFacture);
  boutonValiderFacture.textContent = "Ajouter au stock";
  boutonValiderFacture.classList.remove("a-confirmer");
}

// Valider : ajouter au stock (2 pressions, comme pour la livraison)
boutonValiderFacture.addEventListener("click", function () {
  const aAjouter = lignesFacture.filter(function (l) { return l.produit && l.quantite > 0; });
  if (aAjouter.length === 0) {
    ecrireMessageFacture("attention", "Aucune ligne à ajouter : choisis au moins un produit avec une quantité.");
    return;
  }
  const totalBouteilles = aAjouter.reduce(function (somme, l) { return somme + l.quantite; }, 0);
  if (!attenteFacture) {
    attenteFacture = true;
    boutonValiderFacture.textContent = "Sûr ? " + totalBouteilles + " bouteille(s). Appuie encore pour valider";
    boutonValiderFacture.classList.add("a-confirmer");
    minuteurFacture = setTimeout(remettreBoutonFacture, 5000);
    return;
  }
  remettreBoutonFacture();

  const majPrix = document.getElementById("case-prix-facture").checked;
  const correspondances = charger(CLE_CORRESPONDANCES, {});
  const fournisseursLivres = new Set();
  let prixMisAJour = 0;

  aAjouter.forEach(function (ligne) {
    const produit = produits.find(function (p) { return p.nom === ligne.produit; });
    if (!produit) {
      return;
    }
    const avant = produit.quantite;
    produit.quantite = produit.quantite + ligne.quantite;
    noterMouvement(produit.nom, "Livraison", avant, produit.quantite);
    fournisseursLivres.add(produit.fournisseur);
    if (majPrix && ligne.prix > 0 && ligne.prix !== produit.prixAchat) {
      produit.prixAchat = ligne.prix;
      prixMisAJour = prixMisAJour + 1;
    }
  });

  // On retient chaque ligne reliée à un produit, pour la prochaine facture
  lignesFacture.forEach(function (ligne) {
    if (ligne.produit && ligne.cle) {
      correspondances[ligne.cle] = ligne.produit;
    }
  });
  localStorage.setItem(CLE_CORRESPONDANCES, JSON.stringify(correspondances));

  // La commande de ces fournisseurs est arrivée : elle n'est plus "en attente"
  fournisseursLivres.forEach(function (nom) {
    delete commandesEnvoyees[nom];
  });
  enregistrerCommandesEnvoyees();
  enregistrerTout();
  afficherProduits();
  afficherLivraison();

  lignesFacture = [];
  zoneFacture.classList.add("cache");
  ecrireMessageFacture("succes", "Facture ajoutée au stock : " + aAjouter.length + " produit(s), " +
    totalBouteilles + " bouteille(s)" + (prixMisAJour ? ", " + prixMisAJour + " prix mis à jour" : "") + ".");
});

document.getElementById("bouton-annuler-facture").addEventListener("click", function () {
  remettreBoutonFacture();
  lignesFacture = [];
  zoneFacture.classList.add("cache");
  ecrireMessageFacture("", "");
});
