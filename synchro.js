// =====================================================================
// SYNCHRO.JS - LA SYNCHRONISATION EN LIGNE (version 4.0)
// =====================================================================
// But : que le téléphone, le PC et la tablette aient les mêmes données.
//
// Comment ça marche, en résumé :
// 1. On se connecte une fois par appareil (Réglages > Synchronisation en ligne),
//    avec l'e-mail et le mot de passe du compte de l'établissement.
// 2. Les données restent enregistrées dans l'appareil, comme avant : l'appli marche sans internet.
// 3. Après chaque changement, l'appli envoie une copie de toutes les données dans Supabase
//    (une "base de données" en ligne), dans une seule ligne de la table "etablissements".
// 4. À l'ouverture, quand on revient sur l'appli, et toutes les minutes, l'appli regarde
//    si un autre appareil a envoyé une version plus récente. Si oui, elle la prend.
// 5. Si deux appareils ont changé des choses en même temps, c'est la modification
//    la plus récente qui gagne.
//
// Ce fichier est chargé APRÈS app1.js, app2.js et app3.js : il utilise leurs variables
// (produits, mouvements, apparence...) et leurs fonctions (charger, allerA...).

// L'adresse du projet Supabase et sa clé publique.
// Cette clé est faite pour être visible dans le code d'un site : elle ne donne accès
// qu'à ce que les règles de sécurité de la table permettent (chaque compte ne voit que ses données).
const SUPABASE_URL = "https://baosumnajrraayiufuch.supabase.co";
const SUPABASE_CLE = "sb_publishable_A3qzjgjG-wag-S1KhOofgw_aGEYNeHq";

// Les données à synchroniser : toutes les clés de l'appli, sauf la date de la dernière
// sauvegarde en fichier (elle est propre à chaque appareil).
const CLES_SYNCHRO = [
  CLE_ENREGISTREMENT, CLE_MOUVEMENTS, CLE_RECAPS, CLE_INVENTAIRE,
  CLE_CODE, CLE_SECOURS, CLE_APPARENCE, CLE_FOURNISSEURS, CLE_COMMANDES_ENVOYEES
];

// Deux petites informations propres à l'appareil (elles ne sont PAS envoyées) :
// - la date de la version en ligne que l'appareil connaît
// - la date du dernier changement fait sur l'appareil et pas encore envoyé
const CLE_SYNCHRO_BASE = "stock-bar-synchro-base";
const CLE_SYNCHRO_MODIF = "stock-bar-synchro-modif";

// Les pages où l'on peut remplacer les données sans gêner (pas de saisie en cours)
const PAGES_SANS_SAISIE = ["accueil", "commander", "stock", "historique", "responsable", "recaps"];

let clientSupabase = null;      // l'outil qui parle à Supabase (null = indisponible)
let utilisateurSynchro = null;  // le compte connecté (null = pas connecté)
let synchroEnCours = false;     // pour ne pas lancer deux synchronisations en même temps
let envoiPrevu = null;          // le minuteur de l'envoi automatique
let remplacementEnAttente = null;   // une version en ligne plus récente, à appliquer dès que possible
let ecritureDepuisLeServeur = false; // true pendant qu'on recopie la version en ligne

const etatSynchro = document.getElementById("etat-synchro");
const messageSynchro = document.getElementById("message-synchro");

// ---------------------------------------------------------------------
// 1. REPÉRER CHAQUE CHANGEMENT
// ---------------------------------------------------------------------
// Toutes les parties de l'appli enregistrent avec localStorage.setItem ou removeItem.
// On "enveloppe" ces deux fonctions : elles font leur travail normal, puis, si la clé
// fait partie des données synchronisées, on note qu'il y a un changement à envoyer.
(function surveillerLesEnregistrements() {
  const setItemOriginal = Storage.prototype.setItem;
  const removeItemOriginal = Storage.prototype.removeItem;

  Storage.prototype.setItem = function (cle, valeur) {
    setItemOriginal.call(this, cle, valeur);
    if (this === window.localStorage && CLES_SYNCHRO.includes(cle)) {
      changementLocal();
    }
  };
  Storage.prototype.removeItem = function (cle) {
    removeItemOriginal.call(this, cle);
    if (this === window.localStorage && CLES_SYNCHRO.includes(cle)) {
      changementLocal();
    }
  };
})();

// Un changement vient d'être fait sur l'appareil
function changementLocal() {
  if (ecritureDepuisLeServeur) {
    return;   // c'est nous qui recopions la version en ligne : ce n'est pas un changement local
  }
  ecrireCleSynchro(CLE_SYNCHRO_MODIF, new Date().toISOString());
  afficherEtatSynchro();
  // On attend 3 secondes avant d'envoyer : si on fait plusieurs changements d'affilée,
  // un seul envoi suffit.
  if (utilisateurSynchro) {
    clearTimeout(envoiPrevu);
    envoiPrevu = setTimeout(synchroniser, 3000);
  }
}

// Les deux petites informations de l'appareil (lecture et écriture simples)
function lireCleSynchro(cle) {
  try {
    return localStorage.getItem(cle);
  } catch (erreur) {
    return null;
  }
}
function ecrireCleSynchro(cle, valeur) {
  try {
    if (valeur === null) {
      localStorage.removeItem(cle);
    } else {
      localStorage.setItem(cle, valeur);
    }
  } catch (erreur) {
    console.log(erreur);
  }
}

// ---------------------------------------------------------------------
// 2. PRÉPARER ET RECOPIER LES DONNÉES
// ---------------------------------------------------------------------
// Rassembler toutes les données de l'appareil : { "stock-bar-produits": "[...]", ... }
// On garde le texte exact enregistré dans l'appareil (pas de transformation).
function donneesDeLAppareil() {
  const donnees = {};
  CLES_SYNCHRO.forEach(function (cle) {
    const texte = lireCleSynchro(cle);
    if (texte !== null) {
      donnees[cle] = texte;
    }
  });
  return donnees;
}

// Recopier dans l'appareil la version venue d'internet, puis réafficher l'appli
function appliquerVersionEnLigne(ligne) {
  ecritureDepuisLeServeur = true;
  try {
    CLES_SYNCHRO.forEach(function (cle) {
      const texte = ligne.donnees ? ligne.donnees[cle] : undefined;
      if (typeof texte === "string") {
        localStorage.setItem(cle, texte);
      } else {
        localStorage.removeItem(cle);   // la donnée n'existe plus en ligne
      }
    });
  } finally {
    ecritureDepuisLeServeur = false;
  }
  ecrireCleSynchro(CLE_SYNCHRO_BASE, ligne.mis_a_jour);
  ecrireCleSynchro(CLE_SYNCHRO_MODIF, null);
  remplacementEnAttente = null;

  // On relit toutes les données, comme au démarrage de l'appli
  produits = charger(CLE_ENREGISTREMENT, []);
  mouvements = charger(CLE_MOUVEMENTS, []);
  recaps = charger(CLE_RECAPS, []);
  comptages = charger(CLE_INVENTAIRE, {});
  fournisseurs = nettoyerFournisseurs(charger(CLE_FOURNISSEURS, null));
  commandesEnvoyees = charger(CLE_COMMANDES_ENVOYEES, {});
  apparence = chargerApparence();

  // Et on réaffiche : couleurs, page actuelle (la page du code renvoie à l'accueil)
  appliquerApparence();
  if (pageActuelle === "reglages") {
    afficherApparence();
  }
  allerA(pageActuelle === "code" ? "accueil" : pageActuelle, fournisseurAffiche);
}

// Peut-on remplacer les données maintenant, sans effacer une saisie en cours ?
function peutRemplacerMaintenant() {
  const champ = document.activeElement;
  const saisieEnCours = champ && ["INPUT", "SELECT", "TEXTAREA"].includes(champ.tagName);
  return PAGES_SANS_SAISIE.includes(pageActuelle) && indexEnModification === null && !saisieEnCours;
}

// Quand on change de page, on applique une version en attente si c'est le bon moment.
// On "enveloppe" la fonction allerA de l'appli : elle fait son travail, puis on vérifie.
const allerAOriginal = allerA;
allerA = function (page, fournisseur) {
  allerAOriginal(page, fournisseur);
  if (remplacementEnAttente && peutRemplacerMaintenant()) {
    appliquerVersionEnLigne(remplacementEnAttente);
  }
};

// ---------------------------------------------------------------------
// 3. SYNCHRONISER
// ---------------------------------------------------------------------
// Comparer l'appareil et la version en ligne, puis envoyer ou recevoir.
// "parLUtilisateur" = true quand on a touché un bouton : on remplace alors tout de suite.
async function synchroniser(parLUtilisateur) {
  if (!clientSupabase || !utilisateurSynchro || synchroEnCours) {
    return;
  }
  if (!navigator.onLine) {
    afficherEtatSynchro("hors ligne");
    return;
  }
  synchroEnCours = true;
  afficherEtatSynchro("synchronisation...");
  try {
    // 1. Lire la version en ligne (une seule ligne : celle du compte connecté)
    const lecture = await clientSupabase
      .from("etablissements")
      .select("donnees, mis_a_jour")
      .eq("proprietaire", utilisateurSynchro.id)
      .maybeSingle();
    if (lecture.error) {
      throw lecture.error;
    }
    const enLigne = lecture.data;   // null s'il n'y a encore rien en ligne
    const base = lireCleSynchro(CLE_SYNCHRO_BASE);
    const modif = lireCleSynchro(CLE_SYNCHRO_MODIF);

    if (!enLigne) {
      // Rien en ligne : cet appareil envoie ses données (premier appareil connecté)
      await envoyer();
    } else if (base === null) {
      // Premier branchement de CET appareil alors que des données existent déjà en ligne :
      // on demande lesquelles garder
      demanderQuelleVersionGarder(enLigne);
    } else if (memeDate(enLigne.mis_a_jour, base)) {
      // Personne d'autre n'a rien envoyé depuis notre dernière synchronisation
      if (modif) {
        await envoyer();
      }
    } else {
      // Un autre appareil a envoyé une version plus récente
      const enLigneEstPlusRecent = !modif || new Date(enLigne.mis_a_jour) >= new Date(modif);
      if (enLigneEstPlusRecent) {
        if (parLUtilisateur || peutRemplacerMaintenant()) {
          appliquerVersionEnLigne(enLigne);
        } else {
          remplacementEnAttente = enLigne;   // on attendra la fin de la saisie
        }
      } else {
        await envoyer();   // nos changements sont plus récents : ils gagnent
      }
    }
    afficherEtatSynchro();
  } catch (erreur) {
    console.log("Synchronisation impossible :", erreur);
    afficherEtatSynchro("erreur de synchronisation");
    if (parLUtilisateur) {
      ecrireMessageSynchro("attention", "La synchronisation n'a pas marché : " + traduireErreur(erreur));
    }
  } finally {
    synchroEnCours = false;
  }
}

// Envoyer toutes les données de l'appareil en ligne
async function envoyer() {
  const maintenant = new Date().toISOString();
  const envoi = await clientSupabase
    .from("etablissements")
    .upsert({ proprietaire: utilisateurSynchro.id, donnees: donneesDeLAppareil(), mis_a_jour: maintenant })
    .select("mis_a_jour")
    .single();
  if (envoi.error) {
    throw envoi.error;
  }
  ecrireCleSynchro(CLE_SYNCHRO_BASE, envoi.data.mis_a_jour);
  // On efface "changement à envoyer" seulement si rien n'a changé pendant l'envoi
  const modif = lireCleSynchro(CLE_SYNCHRO_MODIF);
  if (!modif || new Date(modif) <= new Date(maintenant)) {
    ecrireCleSynchro(CLE_SYNCHRO_MODIF, null);
  }
}

// Deux dates identiques ? (Supabase peut les écrire un peu autrement : "Z" ou "+00:00")
function memeDate(a, b) {
  return new Date(a).getTime() === new Date(b).getTime();
}

// Premier branchement d'un appareil : garder les données en ligne ou celles de l'appareil ?
function demanderQuelleVersionGarder(enLigne) {
  const quand = new Date(enLigne.mis_a_jour).toLocaleString("fr-BE");
  let nbEnLigne = 0;
  try {
    nbEnLigne = JSON.parse(enLigne.donnees[CLE_ENREGISTREMENT] || "[]").length;
  } catch (erreur) {
    nbEnLigne = 0;
  }
  const garderEnLigne = window.confirm(
    "Des données existent déjà en ligne (" + nbEnLigne + " produits, mises à jour le " + quand + ").\n\n" +
    "OK : utiliser les données en ligne. Celles de cet appareil seront remplacées.\n" +
    "Annuler : garder les données de cet appareil et les envoyer en ligne (elles remplaceront celles en ligne)."
  );
  if (garderEnLigne) {
    appliquerVersionEnLigne(enLigne);
    ecrireMessageSynchro("succes", "Les données en ligne ont été chargées sur cet appareil.");
  } else {
    ecrireCleSynchro(CLE_SYNCHRO_BASE, enLigne.mis_a_jour);
    ecrireCleSynchro(CLE_SYNCHRO_MODIF, new Date().toISOString());
    envoyer().then(function () {
      afficherEtatSynchro();
      ecrireMessageSynchro("succes", "Les données de cet appareil ont été envoyées en ligne.");
    }).catch(function (erreur) {
      ecrireMessageSynchro("attention", "L'envoi n'a pas marché : " + traduireErreur(erreur));
    });
  }
}

// ---------------------------------------------------------------------
// 4. LE COMPTE (connexion, création, déconnexion)
// ---------------------------------------------------------------------
// Les messages d'erreur de Supabase sont en anglais : on traduit les plus courants
function traduireErreur(erreur) {
  const texte = (erreur && erreur.message) || String(erreur);
  if (/Invalid login credentials/i.test(texte)) {
    return "e-mail ou mot de passe incorrect.";
  }
  if (/Email not confirmed/i.test(texte)) {
    return "l'adresse e-mail n'est pas encore confirmée. Clique sur le lien reçu par e-mail, puis reconnecte-toi.";
  }
  if (/already registered|already exists/i.test(texte)) {
    return "ce compte existe déjà. Utilise « Se connecter ».";
  }
  if (/Password should be at least/i.test(texte)) {
    return "le mot de passe doit faire au moins 6 caractères.";
  }
  if (/valid email|invalid format/i.test(texte)) {
    return "l'adresse e-mail n'est pas valable.";
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(texte)) {
    return "pas de connexion à internet.";
  }
  if (/rate limit|too many/i.test(texte)) {
    return "trop d'essais. Attends quelques minutes et réessaie.";
  }
  return texte;
}

function ecrireMessageSynchro(classe, texte) {
  messageSynchro.className = classe;
  messageSynchro.textContent = texte;
}

function lireIdentifiants() {
  const email = document.getElementById("champ-email-synchro").value.trim();
  const motDePasse = document.getElementById("champ-mdp-synchro").value;
  if (!email || !motDePasse) {
    ecrireMessageSynchro("attention", "Remplis l'e-mail et le mot de passe.");
    return null;
  }
  return { email: email, password: motDePasse };
}

document.getElementById("bouton-connexion-synchro").addEventListener("click", async function () {
  const identifiants = lireIdentifiants();
  if (!identifiants || !clientSupabase) {
    return;
  }
  ecrireMessageSynchro("", "Connexion...");
  const resultat = await clientSupabase.auth.signInWithPassword(identifiants);
  if (resultat.error) {
    ecrireMessageSynchro("attention", "Connexion impossible : " + traduireErreur(resultat.error));
    return;
  }
  document.getElementById("champ-mdp-synchro").value = "";
  ecrireMessageSynchro("succes", "Connecté.");
  // La suite (première synchronisation) se fait dans "quand le compte change", plus bas
});

document.getElementById("bouton-creer-compte-synchro").addEventListener("click", async function () {
  const identifiants = lireIdentifiants();
  if (!identifiants || !clientSupabase) {
    return;
  }
  ecrireMessageSynchro("", "Création du compte...");
  const resultat = await clientSupabase.auth.signUp({
    email: identifiants.email,
    password: identifiants.password,
    // Le lien de confirmation reçu par e-mail renverra vers cette page
    options: { emailRedirectTo: window.location.origin + window.location.pathname }
  });
  if (resultat.error) {
    ecrireMessageSynchro("attention", "Création impossible : " + traduireErreur(resultat.error));
    return;
  }
  document.getElementById("champ-mdp-synchro").value = "";
  if (resultat.data.session) {
    ecrireMessageSynchro("succes", "Compte créé et connecté.");
  } else {
    ecrireMessageSynchro("succes", "Compte créé. Un e-mail de confirmation a été envoyé à " +
      identifiants.email + " : clique sur le lien, puis reviens ici et touche « Se connecter ».");
  }
});

document.getElementById("bouton-deconnexion-synchro").addEventListener("click", async function () {
  if (!window.confirm("Se déconnecter ? Les données restent sur cet appareil, mais elles ne seront plus synchronisées.")) {
    return;
  }
  await clientSupabase.auth.signOut();
  // L'appareil oublie la version en ligne : à la prochaine connexion, on redemandera quoi garder
  ecrireCleSynchro(CLE_SYNCHRO_BASE, null);
  ecrireMessageSynchro("", "Déconnecté.");
});

document.getElementById("bouton-synchroniser").addEventListener("click", async function () {
  ecrireMessageSynchro("", "Synchronisation...");
  await synchroniser(true);
  if (messageSynchro.className !== "attention") {
    ecrireMessageSynchro("succes", "Synchronisé.");
  }
});

// ---------------------------------------------------------------------
// 5. L'AFFICHAGE
// ---------------------------------------------------------------------
// La carte de Réglages et le petit texte en haut de l'écran
function afficherEtatSynchro(texteForce) {
  const blocConnexion = document.getElementById("bloc-connexion-synchro");
  const blocConnecte = document.getElementById("bloc-connecte-synchro");
  const infoCompte = document.getElementById("info-compte-synchro");

  if (!clientSupabase) {
    blocConnexion.classList.add("cache");
    blocConnecte.classList.add("cache");
    infoCompte.textContent = "La synchronisation n'est pas disponible ici (pas d'internet, " +
      "ou appli ouverte dans Claude). Ouvre le site depuis l'icône de l'écran d'accueil.";
    etatSynchro.textContent = "";
    return;
  }
  blocConnexion.classList.toggle("cache", utilisateurSynchro !== null);
  blocConnecte.classList.toggle("cache", utilisateurSynchro === null);

  if (!utilisateurSynchro) {
    infoCompte.textContent = "Pas connecté : les données restent uniquement sur cet appareil.";
    etatSynchro.textContent = "";
    return;
  }
  const base = lireCleSynchro(CLE_SYNCHRO_BASE);
  const modif = lireCleSynchro(CLE_SYNCHRO_MODIF);
  let etat = texteForce;
  if (!etat) {
    if (!navigator.onLine) {
      etat = "hors ligne";
    } else if (modif) {
      etat = "changements à envoyer";
    } else if (base) {
      etat = "synchronisé";
    } else {
      etat = "pas encore synchronisé";
    }
  }
  infoCompte.textContent = "Connecté : " + utilisateurSynchro.email + ". État : " + etat +
    (base ? " (dernière version en ligne : " + new Date(base).toLocaleString("fr-BE") + ")" : "") + ".";
  etatSynchro.textContent = " · " + etat;
}

// ---------------------------------------------------------------------
// 6. LE DÉMARRAGE
// ---------------------------------------------------------------------
(function demarrerSynchro() {
  // La bibliothèque Supabase est chargée depuis internet (dans index.html).
  // Sans elle (pas d'internet, ou appli ouverte dans Claude), l'appli marche sans synchronisation.
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    afficherEtatSynchro();
    return;
  }
  clientSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE);

  // Appelé au démarrage (session déjà enregistrée) et à chaque connexion ou déconnexion
  clientSupabase.auth.onAuthStateChange(function (evenement, session) {
    const ancien = utilisateurSynchro;
    utilisateurSynchro = session ? session.user : null;
    afficherEtatSynchro();
    // Nouveau compte connecté : on synchronise (setTimeout : Supabase demande de ne pas
    // l'appeler directement pendant ce signal)
    if (utilisateurSynchro && (!ancien || ancien.id !== utilisateurSynchro.id)) {
      setTimeout(function () { synchroniser(true); }, 0);
    }
  });

  // On revérifie quand on revient sur l'appli, quand internet revient, et toutes les minutes
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      synchroniser();
    }
  });
  window.addEventListener("online", function () { synchroniser(); });
  window.addEventListener("offline", function () { afficherEtatSynchro(); });
  setInterval(function () {
    if (document.visibilityState === "visible") {
      synchroniser();
    }
  }, 60000);

  afficherEtatSynchro();
})();
