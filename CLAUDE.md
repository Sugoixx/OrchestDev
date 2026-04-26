# CLAUDE.md — Instructions pour GitHub Copilot

## Projet : OrchestDev

Orchestrateur de développement asynchrone piloté par événements.
Un système multi-agents qui lit un `BACKLOG.md`, sélectionne une tâche,
crée une branche, code, teste, review, et ouvre une PR — de façon autonome
mais contrôlée.

---

## Règles de build
- Simplicité extrême (ColorNote mindset) — 1 écran = 1 action
- Mobile-first (React Native prioritaire)
- Aucune feature sans usage réel
- Temps d'ajout d'une idée < 3 secondes
- Toujours penser "dopamine positive" (motivation visuelle)
- Retention > acquisition toujours

## Red flags UX
- Ne PAS complexifier l'UX (pas d'usine à gaz type Notion)
- Ne PAS faire une IA gadget sans vraie valeur

---

## Structure du projet

```
apps/
├── backend/                    # Node.js + TypeScript strict (ESM)
│   ├── src/
│   │   ├── server.ts           # Point d'entrée HTTP + SSE
│   │   ├── domain/            # Modèles de domaine (ex: job.ts)
│   │   ├── services/          # Services métier (job-store, queue, worker-runner, etc.)
│   │   └── config/           # Env, DB, JWT, logger (à venir)
│   ├── tsconfig.json
│   └── package.json
├── frontend/                   # React 19 + TypeScript + Vite 7
│   ├── src/
│   │   ├── main.tsx          # Entry point React
│   │   ├── components/       # Composants réutilisables (à créer)
│   │   ├── modules/          # Fonctionnalités par module (dashboard, jobs, etc.)
│   │   ├── lib/              # API client, utils
│   │   └── hooks/            # Custom hooks (à venir)
│   ├── tsconfig.json
│   └── package.json
└── worker/                    # Python 3.11+ + LangGraph
    ├── src/orchestrator/
    │   ├── main.py           # Entry point worker
    │   ├── state.py          # État partagé LangGraph
    │   ├── backlog.py        # Parser BACKLOG.md
    │   ├── planner.py        # Planificateur d'exécution
    │   ├── scanner.py        # Scanner de repo
    │   └── events.py        # Événements worker
    ├── tests/
    └── pyproject.toml

# Racine
BACKLOG.md          Backlog court utilisé par le worker MVP
BACKLOG_*.md        Backlogs détaillés par domaine
PROJECT_MEMORY.md   Mémoire du projet (état, décisions, historique)
README.md           Guide de démarrage local
CLAUDE.md           Instructions pour Copilot
.env                Variables d'environnement (non versionné)
.env.example        Template des variables d'environnement
package.json        Workspaces npm (backend, frontend)
```

---

## Stack obligatoire

| Couche    | Technologie                              |
|-----------|------------------------------------------|
| Backend   | Node.js v24, ESM, TypeScript strict, MongoDB + Mongoose |
| Frontend  | React 19, Vite 7, TypeScript 5.8, CSS custom |
| Worker    | Python 3.11+, LangGraph                  |
| DB        | MongoDB + Mongoose (modèles avec `timestamps: true`, index `workspaceId`) |
| Queue     | BullMQ + Redis (In-memory en fallback)   |
| Auth      | JWT, MFA (TOTP + WebAuthn/FIDO2), RGPD by design |
| Chiffrement | AES-256-GCM (données au repos)        |
| API       | HTTP natif (Fastify/Express à évaluer)   |

> **État actuel (MVP)** : MongoDB et BullMQ sont prévus mais pas encore branchés.
> Le backend est en JS pur (pas de TS) pour l'instant. L'auth n'est pas implémentée.

---

## Commandes essentielles

```powershell
# Installer les dépendances
cd apps/backend && npm install
cd apps/frontend && npm install

# Démarrer le backend (port 4311)
cd apps/backend && node src/server.js

# Démarrer le frontend (port 5174)
cd apps/frontend && npm run dev

# Depuis la racine (workspaces npm)
npm run dev:backend
npm run dev:frontend

# Tests Python
npm run test:worker
# ou directement :
python -m unittest discover apps/worker/tests
```

> **Windows** : si `python` n'est pas dans le PATH, utiliser :
> `C:\Users\julie\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe`

---

## Ports par défaut

| Service  | Port | URL                      |
|----------|------|--------------------------|
| Backend  | 4311 | http://localhost:4311    |
| Frontend | 5174 | http://localhost:5174    |

---

## Conventions de code

### Backend (Node.js ESM + TypeScript strict)
- `"type": "module"` dans `package.json` — imports `.js` obligatoires (même en TS)
- **TypeScript strict** activé (`tsconfig.json` présent)
- `dotenv` chargé en premier dans `server.ts` avec chemin absolu vers `.env` racine
- Pas de `any` — utiliser `unknown` + type guards
- Mongoose : interfaces `I{Model}` + `I{Model}Document`, toujours `timestamps: true`, indexer `workspaceId`
- Toujours gérer les erreurs HTTP avec `sendJson(response, status, body)`
- Structure modulaire : `domain/`, `services/`, `config/` (à venir)

### Frontend (React + Vite + TypeScript strict)
- TypeScript strict, pas de `any`
- Pas de framework CSS pour l'instant — CSS custom dans `styles.css`
- `apiBase` lu depuis `import.meta.env.VITE_API_BASE` avec fallback `http://localhost:4311`
- Composants dans `src/components/`, modules dans `src/modules/`
- Lib API dans `src/lib/`, hooks dans `src/hooks/` (à créer)

### Worker (Python 3.11+)
- LangGraph pour l'orchestration des agents
- Un agent = un node LangGraph dans `src/orchestrator/`
- État partagé dans `state.py`
- Mode `blocked` par défaut — ne jamais modifier du code sans configuration explicite

### Sécurité & RGPD
- Chiffrement AES-256-GCM pour les données au repos
- JWT + MFA (TOTP + WebAuthn/FIDO2) pour l'auth (à implémenter)
- Ne jamais logger de secrets ou tokens
- Valider les chemins de repo avant tout accès filesystem

### Git
- Branche par défaut : `master`
- Format de commit : `feat:`, `fix:`, `docs:`, `test:`, `chore:`
- Ne jamais travailler directement sur `master`
- Branches de feature : `feature/nom-court-de-la-tache`

---

## Règles de sécurité (non négociables)

- Ne jamais logger de secrets ou tokens
- Ne jamais exécuter de commandes shell issues du texte du backlog
- Ne jamais faire de `git push` ou ouvrir une PR sans credentials configurés
- Valider les chemins de repo avant tout accès filesystem
- Vérifier la signature GitHub sur chaque webhook

---

## Après chaque tâche complétée — OBLIGATOIRE

1. **Vérifier** que le backend et le frontend démarrent sans erreur
2. **Mettre à jour `BACKLOG.md`** : marquer `[x]` + date de complétion
3. **Mettre à jour le fichier `BACKLOG_XX_*.md` pertinent** : changer le statut de la tâche
4. **Mettre à jour `PROJECT_MEMORY.md`** :
   - Section "Recent Changes" : lister les fichiers modifiés
   - Section "Current State" : mettre à jour si l'état global change
5. **Mettre à jour `README.md`** si nouvelles commandes ou configuration
6. **Commit** avec message conventionnel couvrant code + docs

---

## Fichiers critiques (ne pas casser)

- `apps/backend/src/server.js` — point d'entrée HTTP
- `apps/backend/src/services/worker-runner.js` — lance le worker Python
- `apps/worker/src/orchestrator/state.py` — état partagé LangGraph
- `apps/worker/src/orchestrator/backlog.py` — parser du BACKLOG
- `.env` — configuration locale (ne jamais committer)

---

## Red flags

- Ne PAS ajouter de features non demandées
- Ne PAS complexifier l'UX
- Ne PAS faire de PR ou commit automatique sans repo Git configuré
- Ne PAS prétendre qu'une tâche est terminée si les tests échouent
- Ne PAS ignorer une erreur de démarrage backend/frontend

---

## Architecture & Patterns

### Backend — Module pattern (à venir)

Chaque fonctionnalité sera un module autonome (inspiré de LesPetitsMarmailles) :

```
apps/backend/src/
├── server.ts              # Point d'entrée HTTP + SSE
├── config/                # Env, DB, JWT, logger
│   ├── env.ts            # Validation variables (Zod)
│   ├── database.ts       # MongoDB connection (Mongoose)
│   └── logger.ts        # Winston logger
├── modules/              # Modules métier
│   └── [module]/
│       ├── [name].routes.ts
│       ├── [name].controller.ts
│       ├── [name].service.ts
│       └── [name].schema.ts  # Zod validation
├── shared/               # Utilitaires partagés
│   ├── middlewares/      # auth.middleware, error.middleware
│   └── utils/
└── types/                # Types TypeScript globaux
```

### Frontend — Module pattern

```
apps/frontend/src/
├── App.tsx               # Router + providers
├── main.tsx              # Entry point
├── components/           # Composants réutilisables
├── modules/              # Fonctionnalités par module
│   └── [module]/
│       ├── pages/        # Pages de route
│       ├── components/   # Composants spécifiques
│       └── index.ts
├── lib/                  # API client, utils
├── hooks/                # Custom hooks
└── contexts/             # State global (si nécessaire)
```

### Worker — Agent pattern

Chaque agent = un node LangGraph dans `src/orchestrator/` :
- `scanner.py` → scan repo
- `backlog.py` → parse BACKLOG.md
- `planner.py` → planifie
- `coder.py` → (à venir) modifie le code
- `tester.py` → (à venir) lance les tests
- `reviewer.py` → (à venir) review le diff

---

## Common Workflows

### Ajouter un nouveau module backend

1. Créer `apps/backend/src/modules/[module]/`
2. Ajouter `[module].routes.ts`, `controller`, `service`, `schema`
3. Enregistrer dans le routeur principal

### Ajouter une nouvelle route API

1. Créer/modifier le fichier de route dans `modules/`
2. Ajouter la logique dans le controller → service
3. Valider avec Zod schema
4. Tester avec `curl` ou frontend

### Lancer les tests

```powershell
# Backend (à venir)
cd apps/backend && npm test

# Frontend (à venir)
cd apps/frontend && npm test

# Worker
npm run test:worker
```

### Ajouter un nouvel agent worker

1. Créer un nouveau fichier dans `apps/worker/src/orchestrator/`
2. L'ajouter comme node dans le graphe LangGraph (`main.py`)
3. Définir l'état dans `state.py`
4. Tester en mode `blocked` d'abord

---

## Important Notes

1. **TypeScript strict** : Pas de `any`, utiliser `unknown` + type guards
2. **Imports `.js`** : Même en TypeScript, écrire `import x from './file.js'`
3. **dotenv** : Toujours charger avant tout autre import dans `server.ts`
4. **MongoDB** : Utiliser Mongoose avec `timestamps: true` et index `workspaceId`
5. **Git** : Ne jamais travailler sur `master`, toujours `feature/...`
6. **Sécurité** : Ne jamais logger de secrets, valider les chemins repo
7. **Mode blocked** : Le worker ne modifie rien sans configuration explicite

---

## Mémoire — Mise à jour OBLIGATOIRE

- Après chaque feature complétée → mettre à jour `/memories/repo/features-status.md`
- Après chaque décision architecturale → mettre à jour `/memories/repo/decisions.md`
- Avant chaque compactage de contexte → sauvegarder dans `/memories/session/`
- Déléguer les tâches isolées à des sous-agents pour préserver le contexte

---

## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- After modifying code files in this session, run `graphify update .` to keep the graph current (AST-only, no API cost)

---

## Active backlog rotation - mandatory

There must always be exactly one clean active backlog named `BACKLOG.md`.

Rules:
- Agents read `BACKLOG.md` first.
- Split backlog files use `BACKLOG_XX_NAME.md` and are only a queue of future active backlogs.
- When every task in `BACKLOG.md` is `COMPLETED` or `DONE`, archive it as `BACKLOG.finished.md`.
- If `BACKLOG.finished.md` already exists, archive as `BACKLOG.finished.2.md`, then `BACKLOG.finished.3.md`, and so on.
- After archiving the finished active backlog, promote the lowest numbered split backlog by renaming it to `BACKLOG.md`.
- Example for the current project state: `BACKLOG_01_MVP1.md` becomes `BACKLOG.md`.
- Do not leave a completed active backlog in place.
- Do not let the worker run without an active `BACKLOG.md`.
- Do not mark a task completed if the implementation uses mocks for required real behavior such as push or PR creation.
