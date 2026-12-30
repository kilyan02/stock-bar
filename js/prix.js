// =====================================================================
// PRIX.JS - L'HISTORIQUE DES PRIX D'ACHAT (version 4.9)
// =====================================================================
// Chaque fois qu'un prix d'achat change (facture lue, fiche produit, réglage rapide),
// l'appli note : la date, le produit, le fournisseur, l'ancien prix et le nouveau.
// - L'espace responsable montre les changements des 30 derniers jours (hausses en rouge).
// - La lecture de facture dit combien de prix ont augmenté.
// - Le PDF du patron a une partie "Prix d'achat qui ont changé ce mois".
// Le premier prix d'un produit (passage de 0 € à un prix) n'est pas noté : ce n'est pas un changement.
//
// Comment on repère un changement : on garde en mémoire les prix "connus". À chaque enregistrement
// (enregistrerTout, dans donnees.js), on compare.

const MAX_HISTORIQUE_PRIX = 500;     // on garde les 500 derniers changements

let prixConnus = {};                 // { "Aperol": 13.46, ... }

function lireHistoriquePrix() {
  return charger(CLE_HISTORIQUE_PRIX, []);
}

// Repartir des prix actuels sans rien noter (démarrage, restauration, données d'un autre appareil)
function memoriserPrix() {
  prixConnus = {};
  produits.forEach(function (p) {
    prixConnus[p.nom] = Number(p.prixAchat) || 0;
  });
}

// Comparer les prix actuels aux prix connus, et noter les changements.
// "source" : "facture" ou "manuel". Renvoie la liste des changements trouvés.
function noterChangementsDePrix(source) {
  const nouveaux = [];
  produits.forEach(function (p) {
    const ancien = prixConnus[p.nom];
    const nouveau = Number(p.prixAchat) || 0;
    // On note seulement un vrai changement : un prix connu (> 0) qui devient un autre prix (> 0)
    if (ancien > 0 && nouveau > 0 && Math.abs(ancien - nouveau) >= 0.005) {
      nouveaux.push({
        date: new Date().toISOString(),
        produit: p.nom,
        fournisseur: p.fournisseur,
        ancien: ancien,
        nouveau: nouveau,
        source: source || "manuel"
      });
    }
  });
  if (nouveaux.length > 0) {
    nouveaux.reverse();   // le plus récent en premier
    ecrireDonnee(CLE_HISTORIQUE_PRIX, nouveaux.concat(lireHistoriquePrix()).slice(0, MAX_HISTORIQUE_PRIX));
  }
  memoriserPrix();
  return nouveaux;
}

// "+4,7 %" ou "−2,0 %"
function pourcentage(changement) {
  const valeur = (changement.nouveau - changement.ancien) / changement.ancien * 100;
  return (valeur > 0 ? "+" : "−") + Math.abs(valeur).toFixed(1).replace(".", ",") + " %";
}

// La fin du message après une facture : " Prix changés : 3 (dont 1 en hausse : Aperol +4,7 %)."
function resumeChangementsDePrix(changements) {
  if (changements.length === 0) {
    return "";
  }
  const hausses = changements.filter(function (c) { return c.nouveau > c.ancien; });
  let texte = " Prix changés : " + changements.length;
  if (hausses.length > 0) {
    const exemples = hausses.slice(0, 3).map(function (c) { return c.produit + " " + pourcentage(c); }).join(", ");
    texte += " (dont " + hausses.length + " en hausse : " + exemples + (hausses.length > 3 ? "..." : "") + ")";
  }
  return texte + ".";
}

// Les changements d'une période (pour l'espace responsable et le PDF)
function changementsDePrix(debut, fin) {
  return lireHistoriquePrix().filter(function (c) {
    const date = new Date(c.date);
    return date >= debut && date < fin;
  });
}
// ---------------------------------------------------------------------
// L'ESPACE RESPONSABLE : la carte "Prix d'achat qui ont changé"
// ---------------------------------------------------------------------
function afficherHistoriquePrix() {
  const zone = document.getElementById("historique-prix");
  const liste = changementsDePrix(new Date(Date.now() - 30 * 24 * 3600 * 1000), new Date(Date.now() + 60000));
  if (liste.length === 0) {
    zone.innerHTML = `<p class="aide">Aucun changement de prix sur les 30 derniers jours.
      Les prix se mettent à jour tout seuls quand tu lis une facture.</p>`;
    return;
  }
  zone.innerHTML = liste.slice(0, 30).map(function (c) {
    const hausse = c.nouveau > c.ancien;
    return `<div class="ligne-prix">
      <div>
        <strong>${proteger(c.produit)}</strong>
        <span class="aide">${new Date(c.date).toLocaleDateString("fr-BE")} · ${proteger(c.fournisseur || "")}${c.source === "facture" ? " · facture" : ""}</span>
      </div>
      <div class="chiffres-prix">
        <span>${enEuros(c.ancien)} → <strong>${enEuros(c.nouveau)}</strong></span>
        <span class="${hausse ? "hausse" : "baisse"}">${pourcentage(c)}</span>
      </div>
    </div>`;
  }).join("") + (liste.length > 30 ? `<p class="aide">... et ${liste.length - 30} autre(s).</p>` : "");
}
