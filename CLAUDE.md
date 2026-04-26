# CLAUDE.md — Instructions pour Claude Code

## Projet

OrchestDev

## Structure

```

```

## Commandes essentielles

```bash
# Build shared (TOUJOURS en premier)
pnpm --filter @ai-founder/shared build

# Typecheck tout le projet (OBLIGATOIRE après chaque changement)
pnpm typecheck

# Typecheck individuel
pnpm --filter @ai-founder/backend typecheck
pnpm --filter @ai-founder/frontend typecheck

# Tests
pnpm --filter @ai-founder/backend test
pnpm --filter @ai-founder/frontend test

# Tests Python
cd apps/agents && python -m pytest tests/

# Lint
pnpm lint

# Lancer en local
docker compose up --build
```

## Conventions de code

### TypeScript (backend + frontend)
- ESM modules (`"type": "module"` dans package.json)
- Imports avec extension `.js` dans shared (ex: `./types/agents.js`)
- Imports avec `@/` alias dans frontend (ex: `@/lib/api`)
- Pas de `any` — utiliser `unknown` + type guards
- Mongoose `.lean()` retourne `FlattenMaps<T>` → caster avec `as unknown as T`
- Backend tsconfig paths pointe vers `../../packages/shared/dist/index.d.ts`

### React (frontend)
- TailwindCSS dark mode uniquement (bg-gray-900, text-white, etc.)
- TanStack Query v5 pour le data fetching  
- Zustand pour le state management
- Lucide React pour les icônes
- Pages dans `src/pages/dashboard/`, composants dans `src/components/`

### Python (agents)
- FastAPI + Pydantic pour l'API
- LangGraph pour l'orchestration des agents
- Un agent = un node LangGraph dans `src/graph/nodes/`
- ModelRouter : scout (gpt-4o-mini), reasoning (claude-sonnet-4-20250514), vision (gpt-4o)

### Mongoose models
- Interface `I{Model}` + `I{Model}Document` dans chaque model
- Toujours `timestamps: true`
- Toujours indexer `workspaceId`

## Fichier de tâches

Les tâches à implémenter sont dans `BACKLOG.md` à la racine.
Traiter les tâches dans l'ordre (T01, T02, T03...).
Après chaque tâche :
1. Lancer `pnpm --filter @ai-founder/shared build && pnpm typecheck`
2. Si tests modifiés, lancer les tests aussi
3. **Mettre à jour la documentation** :
   - `BACKLOG.md` : marquer la tâche comme complétée `[x]` + ajouter date
   - `BACKLOG_00_FOUNDATION.md` ou autre fichier pertinent : mettre à jour l'état
   - `PROJECT_MEMORY.md` : ajouter les changements dans "Recent Changes" + mettre à jour "Current State" si nécessaire
   - `README.md` : mettre à jour si nouvelles commandes ou configuration
4. Cocher la tâche dans BACKLOG.md (`[x]`)
5. Commit avec message conventionnel : `feat:`, `test:`, `fix:`, `chore:`, `docs:`
6. Vérifier que le backend et le frontend démarrent correctement après les changements

## Fichiers critiques (ne pas casser)


