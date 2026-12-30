// =====================================================================
// COMMANDER.JS - LA PAGE "À COMMANDER" ET L'ENVOI DES COMMANDES
// =====================================================================

function afficherACommander() {
  let html = "";
  let total = 0;

  fournisseurs.forEach(function (fournisseur, position) {
    const aCommander = produitsACommander(fournisseur.nom);
    if (aCommander.length === 0) {
      return;
    }
    total = total + aCommander.length;

    // L'"id" permet au bouton "Préparer" de l'accueil de faire défiler la page jusqu'ici
    html += `
      <section class="groupe" id="commande-fournisseur-${position}">
        <div class="groupe-titre">
          <h3>${proteger(fournisseur.titre)}</h3>
          <p>${texteJours(fournisseur)}</p>
        </div>
    `;
    aCommander.forEach(function (produit) {
      // Le stock restant : en lots pour les casiers et cartons, sinon en bouteilles
      const reste = estParLot(produit) ? texteEnLots(produit) : produit.quantite;
      const partieSeuil = produit.seuil ? " / seuil " + texteSeuil(produit) : "";
      html += `
        <div class="ligne-commande">
          <span class="nom">${proteger(produit.nom)}</span>
          <span class="droite">
            <span class="etat">reste ${reste}${partieSeuil}</span>
            <span class="suggestion">Commander ${texteSuggestion(produit)}</span>
          </span>
        </div>
      `;
    });
    // Les boutons pour copier ou envoyer la commande de CE fournisseur (version 3.0)
    html += boutonsEnvoi(fournisseur);
    html += `</section>`;
  });

  if (total === 0) {
    html = `<p class="page-vide">Rien à commander pour l'instant.</p>`;
  }
  listeCommander.innerHTML = html;

  // La pastille orange dans le menu (vide = cachée)
  nombreCommander.textContent = total > 0 ? total : "";
}

// ENVOYER LA COMMANDE (version 3.0)
// Avec le téléphone ou l'e-mail du fournisseur (Réglages > Fournisseurs), la commande part en un clic
// par WhatsApp, SMS ou e-mail. L'appli retient qu'elle est partie : l'accueil affiche alors
// "Commandé, en attente de livraison", jusqu'à ce que la livraison soit enregistrée.

// Un numéro pour WhatsApp : seulement des chiffres, avec l'indicatif du pays.
// "0470 12 34 56" (Belgique) => "32470123456" ; "+32 470..." => "32470..." ; "0032 470..." => "32470..."
function numeroWhatsApp(telephone) {
  const chiffres = telephone.replace(/[^0-9+]/g, "");
  if (chiffres.startsWith("+")) {
    return chiffres.slice(1);
  }
  if (chiffres.startsWith("00")) {
    return chiffres.slice(2);
  }
  if (chiffres.startsWith("0")) {
    return "32" + chiffres.slice(1);   // 32 = l'indicatif de la Belgique
  }
  return chiffres;
}

function boutonsEnvoi(fournisseur) {
  const texte = encodeURIComponent(texteCommande(fournisseur.nom));   // encodeURIComponent : le texte devient utilisable dans un lien
  const sujet = encodeURIComponent(sujetCommande());
  const texteEmail = texteEncodePourEmail(texteCommande(fournisseur.nom));
  const dansClaude = estDansClaude();
  let html = `<div class="boutons-envoi">`;
  html += `<button type="button" class="bouton-copier" data-copier="${proteger(fournisseur.nom)}">Copier</button>`;
  if (fournisseur.telephone) {
    // WhatsApp passe par un lien internet (https) : il s'ouvre partout
    html += `<a class="bouton-lien" target="_blank" rel="noopener" data-envoi="${proteger(fournisseur.nom)}"
      href="https://wa.me/${numeroWhatsApp(fournisseur.telephone)}?text=${texte}">WhatsApp</a>`;
    if (dansClaude) {
      // Dans Claude, "sms:" est bloqué : on copie la commande et on explique quoi faire
      html += `<button type="button" class="bouton-lien" data-copie-sms="${proteger(fournisseur.nom)}">SMS</button>`;
    } else {
      html += `<a class="bouton-lien" data-envoi="${proteger(fournisseur.nom)}"
        href="sms:${fournisseur.telephone.replace(/[^0-9+]/g, "")}?&body=${texte}">SMS</a>`;
    }
  }
  if (fournisseur.email) {
    if (dansClaude) {
      // Dans Claude, "mailto:" (et le lien de l'appli Gmail) sont bloqués : on copie la commande,
      // et le message rappelle l'adresse (version 3.0.2 : le bouton "Gmail" est retiré, le site Gmail
      // sur téléphone ignorait le texte de la commande)
      html += `<button type="button" class="bouton-lien" data-copie-email="${proteger(fournisseur.nom)}">E-mail</button>`;
    } else {
      html += `<a class="bouton-lien" data-envoi="${proteger(fournisseur.nom)}"
        href="mailto:${proteger(fournisseur.email)}?subject=${sujet}&body=${texteEmail}">E-mail</a>`;
    }
  }
  html += `</div>`;

  const envoi = commandeEnAttente(fournisseur.nom);
  if (envoi) {
    html += `<p class="info-envoi">Commande envoyée le ${texteDateCourte(envoi)}.
      <button type="button" class="lien-discret" data-effacer-envoi="${proteger(fournisseur.nom)}">Pas encore commandé ?</button></p>`;
  } else if (!fournisseur.telephone && !fournisseur.email) {
    html += `<p class="aide reserve">Ajoute le téléphone ou l'e-mail de ${proteger(fournisseur.titre)} dans Réglages > Fournisseurs
      pour envoyer la commande en un clic.</p>`;
  }
  return html;
}

// COPIER LA COMMANDE D'UN FOURNISSEUR
// Fabrique le texte de la commande, par exemple :
// "Voici la commande pour Natalia Tella :
//  • 2 cartons — Vin du patron rouge
//  • 1 bouteille — Grappa Miele - Mazzetti"
function texteCommande(nomFournisseur) {
  // Une ligne par produit : "• 1 carton — Bardolino - Aldo Adami"
  const lignes = produitsACommander(nomFournisseur).map(function (produit) {
    return "• " + texteSuggestion(produit) + " — " + produit.nom;
  });
  const etablissement = nomEtablissementPourMessage();
  return "Bonjour,\n\n" +
    "Voici la commande " + (etablissement ? "pour " + etablissement : "de notre établissement") + " :\n\n" +
    lignes.join("\n") + "\n\n" +
    "Merci d'avance et bonne journée !" +
    signatureCommande();
}

// Version 3.3 : la signature en bas de la commande, avec les coordonnées remplies dans Réglages.
// Exemple :
//   Natalia Tella
//   Rue ..., 4130 Esneux
//   Tél. : 04 ...
//   TVA : BE ...
// Les lignes vides sont simplement oubliées. Rien de rempli = pas de signature.
function signatureCommande() {
  // Signature coupée dans Réglages : le message s'arrête à "Merci d'avance et bonne journée !"
  if (!apparence.signatureActive) {
    return "";
  }
  const lignes = [];
  const etablissement = nomEtablissementPourMessage();
  if (etablissement) {
    lignes.push(etablissement);
  }
  if (apparence.adresse) {
    lignes.push(apparence.adresse);
  }
  if (apparence.telephone) {
    lignes.push("Tél. : " + apparence.telephone);
  }
  if (apparence.emailEtablissement) {
    lignes.push("E-mail : " + apparence.emailEtablissement);
  }
  if (apparence.tva) {
    lignes.push("TVA : " + apparence.tva);
  }
  if (lignes.length === 0) {
    return "";
  }
  // Une ligne vide entre "Merci..." et le nom quand il y a des coordonnées, pour aérer
  const espace = lignes.length > 1 ? "\n\n" : "\n";
  return espace + lignes.join("\n");
}

// Le nom de l'établissement pour les messages (vide si le nom n'a pas été réglé)
function nomEtablissementPourMessage() {
  return apparence.nom && apparence.nom !== NOM_PAR_DEFAUT ? apparence.nom : "";
}

// Le sujet de l'e-mail : "Commande Natalia Tella - 28/12/2026"
function sujetCommande() {
  const etablissement = nomEtablissementPourMessage();
  return "Commande" + (etablissement ? " " + etablissement : "") + " - " + new Date().toLocaleDateString("fr-BE");
}

// Le texte prêt à mettre dans un lien e-mail : les passages à la ligne doivent s'écrire "\r\n"
// (sinon Gmail met tout sur une seule ligne)
function texteEncodePourEmail(texte) {
  return encodeURIComponent(texte.replace(/\r?\n/g, "\r\n"));
}

listeCommander.addEventListener("click", async function (evenement) {
  // Un bouton WhatsApp, SMS ou e-mail : le lien s'ouvre normalement, et on note la commande comme envoyée
  const lienEnvoi = evenement.target.closest("[data-envoi]");
  if (lienEnvoi) {
    noterCommandeEnvoyee(lienEnvoi.dataset.envoi);
    setTimeout(afficherProduits, 300);   // on redessine juste après l'ouverture du lien
    return;
  }
  // "Pas encore commandé ?" : on efface la mention "commande envoyée"
  const effacer = evenement.target.closest("[data-effacer-envoi]");
  if (effacer) {
    delete commandesEnvoyees[effacer.dataset.effacerEnvoi];
    enregistrerCommandesEnvoyees();
    afficherProduits();
    return;
  }
  // Dans Claude : "E-mail" et "SMS" copient la commande (et l'adresse), puis on explique quoi faire
  const copieEmail = evenement.target.closest("[data-copie-email]");
  const copieSms = evenement.target.closest("[data-copie-sms]");
  if (copieEmail || copieSms) {
    const nom = (copieEmail || copieSms).dataset[copieEmail ? "copieEmail" : "copieSms"];
    const f = fournisseurs.find(function (x) { return x.nom === nom; });
    const reussiCopie = await copierTexte(texteCommande(nom));
    if (reussiCopie) {
      noterCommandeEnvoyee(nom);
      messageCommande.textContent = copieEmail
        ? "Commande copiée. Ouvre l'appli Gmail, touche « Nouveau message », écris à " + f.email + " et colle la commande."
        : "Commande copiée. Ouvre Messages, écris au " + f.telephone + " et colle la commande.";
      window.scrollTo(0, 0);   // le message est en haut de la page
      setTimeout(afficherProduits, 1500);
    } else {
      messageCommande.textContent = "La copie automatique ne marche pas ici : utilise « Copier ».";
    }
    return;
  }
  const bouton = evenement.target.closest("[data-copier]");
  if (!bouton) {
    return;
  }
  const texte = texteCommande(bouton.dataset.copier);
  const reussi = await copierTexte(texte);

  // On enlève un éventuel ancien texte affiché
  document.querySelectorAll(".texte-commande").forEach(function (ancien) {
    ancien.remove();
  });

  if (reussi) {
    noterCommandeEnvoyee(bouton.dataset.copier);   // copiée = sur le point d'être envoyée
    messageCommande.textContent = "Commande " + bouton.dataset.copier +
      " copiée : colle-la dans WhatsApp, un SMS ou un e-mail.";
    // Le bouton confirme aussi pendant 2 secondes (le message du haut n'est pas visible si on a défilé)
    const texteNormal = bouton.textContent;
    bouton.textContent = "Copiée !";
    setTimeout(function () {
      bouton.textContent = texteNormal;
      afficherProduits();   // affiche "Commande envoyée le..." sous les boutons
    }, 1500);
  } else {
    // La copie est bloquée : on affiche le texte sous le bouton, pour le copier à la main
    messageCommande.textContent = "La copie automatique ne marche pas ici : sélectionne le texte ci-dessous et copie-le.";
    const zone = document.createElement("textarea");
    zone.className = "texte-commande";
    zone.value = texte;
    zone.readOnly = true;   // on peut le sélectionner, mais pas le modifier
    bouton.after(zone);
    zone.select();
  }
});
