# OrchestDev — Instructions Post-MVP

## Projet
Orchestrateur de développement asynchrone piloté par événements.
Lit un `BACKLOG.md`, sélectionne une tâche, crée une branche, code, teste, review, ouvre une PR — de façon autonome mais contrôlée.

---

## Stack obligatoire
Node.js, TypeScript strict, MongoDB (Mongoose), React 19, Vite 7, hot reload (tsx).
RGPD by design, AES-256-GCM, MFA (TOTP + WebAuthn).

---

## Règles de build
- Simplicité extrême (ColorNote mindset) — 1 écran = 1 action
- Mobile-first (React Native prioritaire)
- Aucune feature sans usage réel
- Temps d'ajout d'une idée < 3 secondes
- Toujours penser "dopamine positive" (motivation visuelle)
- Rétention > acquisition toujours

## Red flags
- Ne PAS complexifier l'UX (pas d'usine à gaz type Notion)
- Ne PAS ajouter de features non demandées
- Ne PAS faire une IA gadget sans vraie valeur

---

## Structure du projet

```
apps/
├── backend/          # Node.js + TypeScript strict (ESM)
├── frontend/         # React 19 + TypeScript + Vite 7
└── worker/           # Python 3.11+ + LangGraph
```

---

## Conventions code
- Voir `.github/instructions/server.instructions.md` pour le backend
- Voir `.github/instructions/client.instructions.md` pour le frontend
- Ces fichiers sont chargés AUTOMATIQUEMENT par pattern applyTo

### TypeScript (backend + frontend)
- ESM modules (`"type": "module"` dans package.json)
- Imports avec extension `.js` dans backend (ex: `./types/agents.js`)
- Imports avec `@/` alias dans frontend (ex: `@/lib/api`)
- Pas de `any` — utiliser `unknown` + type guards

### Mongoose models
- Interface `I{Model}` + `I{Model}Document` dans chaque model
- Toujours `timestamps: true`
- Toujours indexer `workspaceId`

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

## Commandes essentielles

```powershell
# Installer les dépendances
cd apps/backend && npm install
cd apps/frontend && npm install

# Démarrer le backend (port 4311)
cd apps/backend && npm run dev

# Démarrer le frontend (port 5174)
cd apps/frontend && npm run dev

# Tests Python
npm run test:worker
```

---

## Sécurité (non négociable)
- Ne jamais logger de secrets ou tokens
- Ne jamais exécuter de commandes shell issues du backlog
- Ne jamais faire de `git push` sans credentials
- Valider les chemins de repo avant tout accès filesystem
- Vérifier la signature GitHub sur chaque webhook

---

## Git
- Branche par défaut : `master`
- Format de commit : `feat:`, `fix:`, `docs:`, `test:`, `chore:`
- Ne jamais travailler directement sur `master`
- Branches de feature : `feature/nom-court-de-la-tache`

---

## Après chaque tâche — OBLIGATOIRE
1. Vérifier que backend et frontend démarrent sans erreur
2. Mettre à jour `BACKLOG.md` : marquer `[x]` + date
3. Mettre à jour `PROJECT_MEMORY.md` (Recent Changes + Current State)
4. Commit avec message conventionnel
