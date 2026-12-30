// =====================================================================
// SYNCHRO.JS - LA SYNCHRONISATION EN LIGNE (version 4.11)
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
// 5. Si deux appareils ont changé des choses en même temps (version 4.11) : on FUSIONNE au lieu
//    d'écraser. Les ventes faites des deux côtés sont toutes gardées (voir fusion.js).
//    Avant d'envoyer, on vérifie que personne n'a écrit en ligne depuis notre dernière lecture ;
//    sinon on relit, on fusionne, et on renvoie.
//
// Ce fichier utilise les variables (produits, mouvements, apparence...) et les fonctions
// (charger, lireCle, allerA...) des autres fichiers.

// L'adresse du projet Supabase et sa clé publique (SUPABASE_URL, SUPABASE_CLE) sont dans js/config.js.

// Les données à synchroniser : toutes les clés de l'appli, sauf la date de la dernière
// sauvegarde en fichier (elle est propre à chaque appareil).
const CLES_SYNCHRO = [
  CLE_ENREGISTREMENT, CLE_MOUVEMENTS, CLE_RECAPS, CLE_INVENTAIRE,
  CLE_CODE, CLE_SECOURS, CLE_APPARENCE, CLE_FOURNISSEURS, CLE_COMMANDES_ENVOYEES,
  CLE_CORRESPONDANCES, CLE_PHOTOS, CLE_CLOTURE, CLE_HISTORIQUE_PRIX
];

// Deux petites informations propres à l'appareil (elles ne sont PAS envoyées) :
// - la date de la version en ligne que l'appareil connaît
// - la date du dernier changement fait sur l'appareil et pas encore envoyé
const CLE_SYNCHRO_BASE = "stock-bar-synchro-base";
const CLE_SYNCHRO_MODIF = "stock-bar-synchro-modif";
// Version 4.11 : une copie des données telles qu'elles étaient à la dernière synchronisation réussie.
// C'est la "version commune" qui permet de savoir qui a changé quoi (voir fusion.js).
const CLE_SYNCHRO_COPIE = "stock-bar-synchro-copie";

function lireCopie() {
  return lireJSON(lireCle(CLE_SYNCHRO_COPIE), null);
}

function enregistrerCopie(donnees) {
  ecrireCle(CLE_SYNCHRO_COPIE, JSON.stringify(donnees || {}));
}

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
//
// IMPORTANT : on compare avec ce qui était déjà enregistré. L'appli réenregistre tout à chaque
// changement de page : sans cette comparaison, un appareil où l'on ne fait que REGARDER croirait
// avoir la version la plus récente, et effacerait en ligne les ventes faites sur un autre appareil.
function surveillerLesEnregistrements() {
  const setItemOriginal = Storage.prototype.setItem;
  const removeItemOriginal = Storage.prototype.removeItem;

  function estSurveillee(memoire, cle) {
    return memoire === window.localStorage && CLES_SYNCHRO.includes(cle);
  }
  Storage.prototype.setItem = function (cle, valeur) {
    const change = estSurveillee(this, cle) && this.getItem(cle) !== String(valeur);
    setItemOriginal.call(this, cle, valeur);
    if (change) {
      changementLocal();
    }
  };
  Storage.prototype.removeItem = function (cle) {
    const change = estSurveillee(this, cle) && this.getItem(cle) !== null;
    removeItemOriginal.call(this, cle);
    if (change) {
      changementLocal();
    }
  };
}

// Un changement vient d'être fait sur l'appareil
function changementLocal() {
  if (ecritureDepuisLeServeur) {
    return;   // c'est nous qui recopions la version en ligne : ce n'est pas un changement local
  }
  ecrireCle(CLE_SYNCHRO_MODIF, new Date().toISOString());
  afficherEtatSynchro();
  // On attend 3 secondes avant d'envoyer : si on fait plusieurs changements d'affilée,
  // un seul envoi suffit.
  if (utilisateurSynchro) {
    clearTimeout(envoiPrevu);
    envoiPrevu = setTimeout(synchroniser, 3000);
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
    const texte = lireCle(cle);
    if (texte !== null) {
      donnees[cle] = texte;
    }
  });
  return donnees;
}

// Recopier dans l'appareil la version venue d'internet, puis réafficher l'appli
function appliquerVersionEnLigne(ligne) {
  // D'abord oublier la version en attente : le réaffichage (allerA) l'appliquerait encore une fois
  remplacementEnAttente = null;
  ecrireCle(CLE_SYNCHRO_BASE, ligne.mis_a_jour);
  enregistrerCopie(ligne.donnees);
  ecrireDonneesLocales(ligne.donnees || {});
  ecrireCle(CLE_SYNCHRO_MODIF, null);
}

// Version 4.11 : fusionner nos changements avec ceux d'un autre appareil (voir fusion.js).
// Après la fusion, l'appareil contient TOUT : la version en ligne + nos changements.
// La version en ligne devient la nouvelle "version commune" ; nos changements restent "à envoyer".
function fusionnerAvecLaVersionEnLigne(enLigne) {
  const fusion = fusionnerDonnees(lireCopie(), donneesDeLAppareil(), enLigne.donnees || {}, CLES_SYNCHRO);
  remplacementEnAttente = null;
  ecrireCle(CLE_SYNCHRO_BASE, enLigne.mis_a_jour);
  enregistrerCopie(enLigne.donnees);
  ecrireCle(CLE_SYNCHRO_MODIF, new Date().toISOString());
  ecrireDonneesLocales(fusion);
}

// Écrire des données dans l'appareil (sans les compter comme un changement local), les relire et réafficher
function ecrireDonneesLocales(donnees) {
  ecritureDepuisLeServeur = true;
  try {
    CLES_SYNCHRO.forEach(function (cle) {
      const texte = donnees[cle];
      if (typeof texte === "string") {
        localStorage.setItem(cle, texte);
      } else {
        localStorage.removeItem(cle);   // la donnée n'existe plus
      }
    });
  } finally {
    ecritureDepuisLeServeur = false;
  }

  // On relit toutes les données, comme au démarrage de l'appli
  produits = charger(CLE_ENREGISTREMENT, []);
  mouvements = charger(CLE_MOUVEMENTS, []);
  recaps = charger(CLE_RECAPS, []);
  comptages = charger(CLE_INVENTAIRE, {});
  fournisseurs = nettoyerFournisseurs(charger(CLE_FOURNISSEURS, null));
  commandesEnvoyees = charger(CLE_COMMANDES_ENVOYEES, {});
  apparence = chargerApparence();
  verifierFournisseursDesProduits();
  memoriserPrix();          // les changements de prix de l'autre appareil sont déjà notés dans l'historique
  indexASupprimer = null;   // les positions ont pu changer : une suppression en attente viserait un autre produit

  // Et on réaffiche : couleurs, verrouillage (le code a pu changer), page actuelle
  // (la page du code renvoie à l'accueil)
  appliquerApparence();
  appliquerVerrouillage();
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

// Une version en ligne attend la fin d'une saisie : on l'applique si c'est le bon moment.
// Appelé à chaque changement de page (allerA) et quand on ferme le mode tablette.
function appliquerVersionEnAttente() {
  if (!remplacementEnAttente || !peutRemplacerMaintenant()) {
    return;
  }
  const modif = lireCle(CLE_SYNCHRO_MODIF);
  if (modif && new Date(modif) > new Date(remplacementEnAttente.mis_a_jour)) {
    // Entre-temps, on a validé quelque chose ici (ex. : un inventaire) : c'est plus récent, on le garde.
    // La prochaine synchronisation l'enverra.
    remplacementEnAttente = null;
    return;
  }
  appliquerVersionEnLigne(remplacementEnAttente);
}

// ---------------------------------------------------------------------
// 3. SYNCHRONISER
// ---------------------------------------------------------------------
// Comparer l'appareil et la version en ligne, puis envoyer, recevoir ou fusionner.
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
    // Jusqu'à 3 essais : si un autre appareil écrit pendant qu'on envoie, on recommence (relire, fusionner)
    for (let essai = 0; essai < 3; essai++) {
      const enLigne = await lireVersionEnLigne();   // null s'il n'y a encore rien en ligne
      const base = lireCle(CLE_SYNCHRO_BASE);
      const modif = lireCle(CLE_SYNCHRO_MODIF);

      if (!enLigne) {
        // Rien en ligne : cet appareil envoie ses données (premier appareil connecté)
        await envoyerSansCondition();
        break;
      }
      if (base === null) {
        // Premier branchement de CET appareil alors que des données existent déjà en ligne :
        // on demande lesquelles garder
        demanderQuelleVersionGarder(enLigne);
        break;
      }
      if (memeDate(enLigne.mis_a_jour, base)) {
        // Personne d'autre n'a rien envoyé depuis notre dernière synchronisation
        if (!modif) {
          if (!lireCopie()) {
            enregistrerCopie(enLigne.donnees);   // appareil passé à la version 4.11 : on prend la copie maintenant
          }
          break;
        }
        // On envoie... seulement si la version en ligne n'a toujours pas changé
        if (await envoyerSiInchange(base)) {
          break;
        }
        continue;   // quelqu'un a écrit entre-temps : on recommence (on va relire et fusionner)
      }

      // Un autre appareil a envoyé une version plus récente
      if (!modif) {
        // Rien à envoyer de notre côté : on prend simplement la version en ligne
        if (parLUtilisateur || peutRemplacerMaintenant()) {
          appliquerVersionEnLigne(enLigne);
        } else {
          remplacementEnAttente = enLigne;   // on attendra la fin de la saisie
        }
        break;
      }
      if (!lireCopie()) {
        // Pas encore de copie (appareil qui vient de passer à la version 4.11) : comme avant,
        // la modification la plus récente gagne
        if (new Date(enLigne.mis_a_jour) >= new Date(modif)) {
          if (parLUtilisateur || peutRemplacerMaintenant()) {
            appliquerVersionEnLigne(enLigne);
          } else {
            remplacementEnAttente = enLigne;
          }
        } else {
          await envoyerSansCondition();
        }
        break;
      }
      if (!parLUtilisateur && !peutRemplacerMaintenant()) {
        break;   // une saisie est en cours : on fusionnera à la prochaine synchronisation
      }
      // Les deux appareils ont changé des choses : on fusionne, puis on renvoie (tour suivant)
      fusionnerAvecLaVersionEnLigne(enLigne);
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

// Lire la version en ligne (une seule ligne : celle du compte connecté)
async function lireVersionEnLigne() {
  const lecture = await clientSupabase
    .from("etablissements")
    .select("donnees, mis_a_jour")
    .eq("proprietaire", utilisateurSynchro.id)
    .maybeSingle();
  if (lecture.error) {
    throw lecture.error;
  }
  return lecture.data;
}

// Après un envoi réussi : la date de la version en ligne, la copie, et "rien à envoyer"
// (sauf si quelque chose a changé ici pendant l'envoi)
function envoiReussi(dateEnLigne, donneesEnvoyees, modifAvantEnvoi) {
  ecrireCle(CLE_SYNCHRO_BASE, dateEnLigne);
  enregistrerCopie(donneesEnvoyees);
  remplacementEnAttente = null;   // nos données sont la dernière version : rien n'a plus à attendre
  if (lireCle(CLE_SYNCHRO_MODIF) === modifAvantEnvoi) {
    ecrireCle(CLE_SYNCHRO_MODIF, null);
  }
}

// Envoyer nos données, à condition que la version en ligne soit toujours celle qu'on connaît ("base").
// Renvoie false si un autre appareil a écrit entre-temps (rien n'est alors envoyé).
async function envoyerSiInchange(base) {
  const donnees = donneesDeLAppareil();
  const modifAvantEnvoi = lireCle(CLE_SYNCHRO_MODIF);
  const envoi = await clientSupabase
    .from("etablissements")
    .update({ donnees: donnees, mis_a_jour: new Date().toISOString() })
    .eq("proprietaire", utilisateurSynchro.id)
    .eq("mis_a_jour", base)
    .select("mis_a_jour");
  if (envoi.error) {
    throw envoi.error;
  }
  if (!envoi.data || envoi.data.length === 0) {
    return false;   // la version en ligne a changé : personne n'est écrasé
  }
  envoiReussi(envoi.data[0].mis_a_jour, donnees, modifAvantEnvoi);
  return true;
}

// Envoyer nos données sans condition (premier envoi, ou choix explicite de les garder)
async function envoyerSansCondition() {
  const donnees = donneesDeLAppareil();
  const modifAvantEnvoi = lireCle(CLE_SYNCHRO_MODIF);
  const envoi = await clientSupabase
    .from("etablissements")
    .upsert({ proprietaire: utilisateurSynchro.id, donnees: donnees, mis_a_jour: new Date().toISOString() })
    .select("mis_a_jour")
    .single();
  if (envoi.error) {
    throw envoi.error;
  }
  envoiReussi(envoi.data.mis_a_jour, donnees, modifAvantEnvoi);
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
    ecrireCle(CLE_SYNCHRO_BASE, enLigne.mis_a_jour);
    ecrireCle(CLE_SYNCHRO_MODIF, new Date().toISOString());
    envoyerSansCondition().then(function () {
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
  ecrireCle(CLE_SYNCHRO_BASE, null);
  ecrireCle(CLE_SYNCHRO_COPIE, null);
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
  const base = lireCle(CLE_SYNCHRO_BASE);
  const modif = lireCle(CLE_SYNCHRO_MODIF);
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
// La bibliothèque Supabase est chargée sans bloquer l'affichage ("defer" dans index.html) :
// on démarre à "DOMContentLoaded", quand elle est prête et que l'appli est déjà affichée.
function demarrerSynchro() {
  surveillerLesEnregistrements();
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
}

document.addEventListener("DOMContentLoaded", demarrerSynchro);
