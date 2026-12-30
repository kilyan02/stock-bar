# Stock du bar

Appli web de gestion du stock d'un bar (restaurant Natalia Tella, Esneux) : commandes aux fournisseurs, livraisons et lecture des factures, inventaire, pertes, mode tablette au bar, fin de soirée, récapitulatifs mensuels en Excel et en PDF.

- Appli : https://kilyan02.github.io/stock-bar/
- Données : dans l'appareil (localStorage), synchronisées entre appareils avec Supabase.
- Mises à jour : `version.json` + `maj.js` installent les nouvelles versions automatiquement.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | toutes les pages |
| `style.css` | l'apparence |
| `app1.js`, `app2.js`, `app3.js` | le cœur de l'appli (un seul fichier coupé en 3) |
| `synchro.js` | synchronisation en ligne et compte |
| `facture.js` | lecture des factures (PDF et photo) |
| `tablette.js` | mode tablette, photos des produits, fin de soirée |
| `rapport.js` | PDF du récapitulatif, onglets Excel avancés |
| `prix.js` | historique des prix d'achat |
| `maj.js`, `version.json` | mise à jour automatique |

HTML, CSS et JavaScript simples, sans outil de construction.
