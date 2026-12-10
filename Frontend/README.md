# Frontend

Interface web en React + Vite.

```bash
npm ci
npm run dev     # serveur de développement sur http://localhost:5173
npm run lint    # vérification du code
npm run build   # build de production dans dist/
```

L'interface appelle l'API sous `/api`, sur sa propre adresse. En dev, Vite relaie ces appels vers `http://localhost:8000` (voir `vite.config.js`). En Docker, c'est nginx qui les relaie vers le conteneur backend (voir `nginx.conf`). `VITE_API_URL` permet de viser un backend ailleurs. Comme elle est intégrée au moment du build, laissez-la vide dans la plupart des cas.
