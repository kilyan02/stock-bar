// =====================================================================
// FUSION.JS - FUSIONNER DEUX VERSIONS DES DONNÉES (version 4.11)
// =====================================================================
// Le problème : deux appareils (la tablette du bar et le téléphone) enregistrent chacun une vente
// presque en même temps. Avant, la version envoyée en dernier remplaçait l'autre : une vente était perdue.
//
// La solution : une "fusion à trois". On compare trois versions des données :
//   - la COPIE : les données telles qu'elles étaient à la dernière synchronisation réussie
//                (la version commune aux deux appareils) ;
//   - LOCAL    : les données de cet appareil maintenant ;
//   - EN LIGNE : les données envoyées entre-temps par un autre appareil.
// Pour chaque donnée :
//   - si seul cet appareil l'a changée → on garde la version locale ;
//   - si seul l'autre appareil l'a changée → on garde la version en ligne ;
//   - si les deux l'ont changée → on fusionne intelligemment :
//       * les QUANTITÉS : on additionne les deux changements.
//         Ex. : il y avait 10 Aperol ; ici on en a retiré 1 (9), là-bas aussi (9) → résultat 8.
//         Exception : un produit recompté ICI (inventaire) garde le chiffre compté.
//       * l'HISTORIQUE : on garde les lignes des deux appareils (chaque ligne a un identifiant).
//       * les autres réglages (prix, seuils, fournisseurs...) : le changement fait ici gagne.
//
// Ce fichier ne fait que des calculs (aucun affichage, aucun envoi) : il est utilisé par synchro.js.

// Un identifiant unique pour cet appareil (rangé dans l'appareil, jamais synchronisé)
const CLE_APPAREIL = "stock-bar-appareil";
const APPAREIL = (function () {
  let identifiant = null;
  try {
    identifiant = localStorage.getItem(CLE_APPAREIL);
    if (!identifiant) {
      identifiant = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(CLE_APPAREIL, identifiant);
    }
  } catch (erreur) {
    identifiant = "a" + Math.random().toString(36).slice(2, 10);
  }
  return identifiant;
})();

// Un identifiant unique pour un mouvement : "m" + moment + hasard
function nouvelIdentifiant() {
  return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Le nom donné à la remise à zéro de tout le stock (une seule ligne "Inventaire" dans l'historique)
const NOM_REMISE_A_ZERO = "Tout le stock remis à zéro";

// Lire un texte JSON sans planter (texte absent ou abîmé → valeur par défaut)
function lireJSON(texte, parDefaut) {
  if (typeof texte !== "string") {
    return parDefaut;
  }
  try {
    const valeur = JSON.parse(texte);
    return valeur === null || valeur === undefined ? parDefaut : valeur;
  } catch (erreur) {
    return parDefaut;
  }
}

// La "clé" d'une ligne d'historique : son identifiant, ou (pour les anciennes lignes sans identifiant)
// la combinaison date + produit + type
function cleMouvement(ligne) {
  return ligne.id || (ligne.date + "|" + ligne.produit + "|" + ligne.type);
}

function memeValeur(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------------
// LES PRODUITS
// ---------------------------------------------------------------------
// "recomptesIci" : les produits recomptés sur cet appareil depuis la copie (leur chiffre gagne) ;
// "toutRecompteIci" : true si tout le stock a été remis à zéro ici.
function fusionnerProduits(copie, local, enLigne, recomptesIci, toutRecompteIci) {
  const parNom = function (liste) {
    const objet = {};
    liste.forEach(function (p) { objet[p.nom] = p; });
    return objet;
  };
  const c = parNom(copie);
  const l = parNom(local);
  const d = parNom(enLigne);

  // L'ordre : celui de la version en ligne, puis les produits ajoutés ici
  const noms = enLigne.map(function (p) { return p.nom; });
  local.forEach(function (p) {
    if (!noms.includes(p.nom)) {
      noms.push(p.nom);
    }
  });

  const resultat = [];
  noms.forEach(function (nom) {
    const dansCopie = nom in c;
    const ici = l[nom];
    const enLigneP = d[nom];
    if (dansCopie && !ici) {
      return;   // supprimé ici
    }
    if (dansCopie && !enLigneP) {
      return;   // supprimé sur l'autre appareil
    }
    if (!dansCopie) {
      resultat.push(ici || enLigneP);   // ajouté ici ou là-bas (si les deux : la version d'ici)
      return;
    }
    // Présent partout : champ par champ
    const base = c[nom];
    const fusion = {};
    const champs = new Set(Object.keys(base).concat(Object.keys(ici), Object.keys(enLigneP)));
    champs.forEach(function (champ) {
      if (champ === "quantite") {
        return;
      }
      fusion[champ] = memeValeur(ici[champ], base[champ]) ? enLigneP[champ] : ici[champ];
      if (fusion[champ] === undefined) {
        delete fusion[champ];
      }
    });
    // La quantité : le chiffre compté ici gagne ; sinon, on additionne les deux changements
    const qCopie = Number(base.quantite) || 0;
    const qIci = Number(ici.quantite) || 0;
    const qEnLigne = Number(enLigneP.quantite) || 0;
    if (toutRecompteIci || recomptesIci.has(nom)) {
      fusion.quantite = qIci;
    } else {
      fusion.quantite = Math.max(0, qEnLigne + (qIci - qCopie));
    }
    resultat.push(fusion);
  });
  return resultat;
}

// ---------------------------------------------------------------------
// L'HISTORIQUE (les mouvements)
// ---------------------------------------------------------------------
function fusionnerMouvements(copie, local, enLigne, maximum) {
  const parCle = function (liste) {
    const objet = {};
    liste.forEach(function (m) { objet[cleMouvement(m)] = m; });
    return objet;
  };
  const c = parCle(copie);
  const l = parCle(local);
  const d = parCle(enLigne);
  const cles = new Set(Object.keys(l).concat(Object.keys(d)));
  const resultat = [];
  cles.forEach(function (cle) {
    const dansCopie = cle in c;
    if (dansCopie && !(cle in l)) {
      return;   // ligne effacée ici (annulation, historique effacé)
    }
    if (dansCopie && !(cle in d)) {
      return;   // ligne effacée sur l'autre appareil
    }
    if (!dansCopie) {
      resultat.push(l[cle] || d[cle]);   // nouvelle ligne, d'un côté ou de l'autre
      return;
    }
    // Ligne connue des deux côtés : si elle a changé ici (ex. : regroupée avec une autre vente), on garde
    // la version d'ici ; sinon celle en ligne
    resultat.push(memeValeur(l[cle], c[cle]) ? d[cle] : l[cle]);
  });
  // Du plus récent au plus ancien, comme dans l'appli
  resultat.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  if (resultat.length > maximum) {
    resultat.length = maximum;
  }
  return resultat;
}

// ---------------------------------------------------------------------
// LES AUTRES DONNÉES
// ---------------------------------------------------------------------
// Un objet rangé par clé ({ "Aperol": ..., "Bardolino": ... }) : clé par clé
function fusionnerObjet(copie, local, enLigne) {
  const resultat = {};
  const cles = new Set(Object.keys(copie).concat(Object.keys(local), Object.keys(enLigne)));
  cles.forEach(function (cle) {
    const valeur = memeValeur(local[cle], copie[cle]) ? enLigne[cle] : local[cle];
    if (valeur !== undefined) {
      resultat[cle] = valeur;
    }
  });
  return resultat;
}

// Une liste d'éléments identifiés par un champ (ex. : les fournisseurs par "nom")
function fusionnerListe(copie, local, enLigne, champ) {
  const versObjet = function (liste) {
    const objet = {};
    liste.forEach(function (e) { objet[e[champ]] = e; });
    return objet;
  };
  const fusion = fusionnerObjet(versObjet(copie), versObjet(local), versObjet(enLigne));
  // L'ordre : celui de la version locale, puis ce qui vient d'ailleurs
  const ordre = local.map(function (e) { return e[champ]; });
  enLigne.forEach(function (e) {
    if (!ordre.includes(e[champ])) {
      ordre.push(e[champ]);
    }
  });
  return ordre.filter(function (cle) { return cle in fusion; }).map(function (cle) { return fusion[cle]; });
}

// Une liste où l'on garde tout ce qui vient des deux côtés (ex. : l'historique des prix)
function reunirListes(local, enLigne, cle, maximum) {
  const vus = new Set();
  const resultat = [];
  local.concat(enLigne).forEach(function (e) {
    const k = cle(e);
    if (!vus.has(k)) {
      vus.add(k);
      resultat.push(e);
    }
  });
  resultat.sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
  if (maximum && resultat.length > maximum) {
    resultat.length = maximum;
  }
  return resultat;
}

// ---------------------------------------------------------------------
// LA FUSION COMPLÈTE
// ---------------------------------------------------------------------
// copie, local, enLigne : { "stock-bar-produits": "[...]", ... } (les textes enregistrés)
// cles : la liste des clés à fusionner. Renvoie les données fusionnées (mêmes formats).
function fusionnerDonnees(copie, local, enLigne, cles) {
  const resultat = {};

  // Les produits recomptés ici depuis la copie : lignes "Inventaire" nouvelles dans l'historique local
  const mouvementsCopie = lireJSON(copie[CLE_MOUVEMENTS], []);
  const clesCopie = new Set(mouvementsCopie.map(cleMouvement));
  const recomptesIci = new Set();
  let toutRecompteIci = false;
  lireJSON(local[CLE_MOUVEMENTS], []).forEach(function (m) {
    if (m.type === "Inventaire" && !clesCopie.has(cleMouvement(m))) {
      if (m.produit === NOM_REMISE_A_ZERO) {
        toutRecompteIci = true;
      } else {
        recomptesIci.add(m.produit);
      }
    }
  });

  cles.forEach(function (cle) {
    const c = copie[cle];
    const l = local[cle];
    const d = enLigne[cle];
    // Les cas simples : un seul côté a changé, ou les deux ont fait la même chose
    if (l === c) {
      if (d !== undefined) {
        resultat[cle] = d;
      }
      return;
    }
    // Attention : pour les PRODUITS, deux versions identiques ne veulent pas dire "même changement".
    // Ex. : chaque appareil a vendu une Jupiler (199 → 198 des deux côtés) : ce sont DEUX ventes (→ 197).
    if (d === c || (l === d && cle !== CLE_ENREGISTREMENT)) {
      if (l !== undefined) {
        resultat[cle] = l;
      }
      return;
    }
    // Les deux côtés ont changé
    if (l === undefined || d === undefined) {
      // Supprimé d'un côté, modifié de l'autre : on garde la version qui existe
      resultat[cle] = l !== undefined ? l : d;
      return;
    }
    let fusion;
    if (cle === CLE_ENREGISTREMENT) {
      fusion = fusionnerProduits(lireJSON(c, []), lireJSON(l, []), lireJSON(d, []), recomptesIci, toutRecompteIci);
    } else if (cle === CLE_MOUVEMENTS) {
      fusion = fusionnerMouvements(lireJSON(c, []), lireJSON(l, []), lireJSON(d, []), MAX_MOUVEMENTS);
    } else if (cle === CLE_FOURNISSEURS) {
      fusion = fusionnerListe(lireJSON(c, []), lireJSON(l, []), lireJSON(d, []), "nom");
    } else if (cle === CLE_RECAPS) {
      fusion = fusionnerListe(lireJSON(c, []), lireJSON(l, []), lireJSON(d, []), "mois")
        .sort(function (a, b) { return String(b.mois).localeCompare(String(a.mois)); });
    } else if (cle === CLE_HISTORIQUE_PRIX) {
      fusion = reunirListes(lireJSON(l, []), lireJSON(d, []), function (e) {
        return e.date + "|" + e.produit;
      }, 500);
    } else if (cle === CLE_CLOTURE) {
      // La clôture de soirée la plus récente
      resultat[cle] = new Date(l) > new Date(d) ? l : d;
      return;
    } else {
      // Les objets (photos, correspondances, apparence, commandes en attente, inventaire en cours...) :
      // clé par clé. Les simples textes (codes) : la version d'ici gagne.
      const lc = lireJSON(c, null);
      const ll = lireJSON(l, null);
      const ld = lireJSON(d, null);
      const sontDesObjets = [ll, ld].every(function (v) {
        return v && typeof v === "object" && !Array.isArray(v);
      });
      if (sontDesObjets) {
        fusion = fusionnerObjet(lc && typeof lc === "object" ? lc : {}, ll, ld);
      } else {
        resultat[cle] = l;
        return;
      }
    }
    resultat[cle] = JSON.stringify(fusion);
  });
  return resultat;
}
