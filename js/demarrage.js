// =====================================================================
// DEMARRAGE.JS - LE DÉMARRAGE DE L'APPLI
// =====================================================================
// Chargé après tous les autres fichiers : à ce moment-là, toutes les fonctions existent.
// La synchronisation, elle, démarre juste après (voir la fin de synchro.js).

document.getElementById("version-appli").textContent = VERSION_APPLI;
memoriserPrix();                      // les prix actuels, pour repérer les prochains changements
appliquerApparence();
verifierFournisseursDesProduits();
remplirSelectFournisseurs();
verifierRecaps();                     // crée les récapitulatifs des mois terminés
appliquerVerrouillage();              // verrouille si un code existe
allerA("accueil");
