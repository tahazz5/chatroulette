# ChatRoulette

## Démarrage local

Utilise Node.js 20.19+ ou 22.12+.

```sh
cd my-react-app
npm install
npm run server
```

Dans un deuxième terminal, depuis `my-react-app` :

```sh
npm run dev
```

1. Ouvre l’URL locale indiquée par Vite.
2. Crée un compte. Pour tester un appel, crée un deuxième compte dans une fenêtre privée ou dans un autre navigateur.
3. Sélectionne **Trouver un partenaire** dans les deux sessions et autorise la caméra et le micro. Une fois en appel, **Partenaire suivant** relance la recherche. **Quitter** ferme la connexion et libère les appareils.

**Tester la caméra en invité** ouvre un aperçu local sans créer de compte.

## Configuration

Vite redirige `/api` et `/signal` vers `http://127.0.0.1:3001`. Cette configuration fonctionne aussi avec `npm run build` puis `npm run preview`, pendant que le serveur Node tourne.

| Variable | Où la définir | Rôle |
| --- | --- | --- |
| `PORT`, `HOST`, `DATA_DIR` | Environnement du serveur Node | Port, adresse d’écoute et dossier des comptes. |
| `CHATROULETTE_BACKEND` | Environnement de Vite | Adresse de l’API et du serveur WebSocket derrière le proxy de développement. |
| `VITE_API_URL` | `my-react-app/.env.local` | URL d’une API d’authentification compatible. Valeur par défaut : `/api`. |
| `VITE_SIGNAL_URL` | `my-react-app/.env.local` | URL de signalisation. Valeur par défaut : `/signal` sur l’origine du front. |
| `VITE_ICE_SERVERS` | `my-react-app/.env.local` | Tableau JSON des serveurs ICE. La valeur par défaut permet un essai local. |

Les comptes sont conservés dans `my-react-app/server/data/users.json` par défaut. Les mots de passe sont hachés avec scrypt. Les sessions et la file d’attente sont en mémoire et sont réinitialisées au redémarrage. Le serveur est prévu pour tourner en un seul processus.

Pour tester entre machines, sers le front en HTTPS et achemine les routes d’API et de signalisation vers le serveur Node, avec la mise à niveau WebSocket pour `/signal`. Configure STUN et, pour les réseaux où la connexion directe échoue, un relais TURN via `VITE_ICE_SERVERS`. Les variables `VITE_*` sont visibles dans le navigateur. Utilise des identifiants TURN temporaires pour une instance exposée.
