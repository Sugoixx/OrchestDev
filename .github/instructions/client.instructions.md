---
applyTo: "apps/frontend/**"
---

# Frontend Instructions — OrchestDev

## Stack
React 19 + TypeScript strict + Vite 7 + CSS custom

## Module Structure
Each feature lives in `apps/frontend/src/modules/{feature}/`:
```
{feature}/
  pages/        → Route pages (ex: `DashboardPage.tsx`)
  components/   → Feature-specific components
  index.ts      → Exports
```

## Naming Conventions
- Components: PascalCase → `DashboardPage`, `JobCard`, `EventLog`
- Hooks: camelCase with `use` prefix → `useJobs`, `useEvents`
- Pages: PascalCase with `Page` suffix → `DashboardPage`, `SettingsPage`
- API functions: camelCase → `fetchJobs()`, `createJob()`

## Data Fetching
- Use native `fetch` API (pas de TanStack Query pour l'instant)
- API base: `import.meta.env.VITE_API_BASE` (fallback: `http://localhost:4311`)
- Type responses with interfaces

## State Management
- Local state with `useState` / `useReducer`
- Context API for global state (si nécessaire)
- Zustand à évaluer plus tard

## Styling
- CSS custom dans `src/styles.css` (pas de Tailwind pour l'instant)
- Mobile-first approach
- Dark mode par défaut (à venir)

## Routing
- Handled in `App.tsx` with React Router (à venir)
- Protected routes with auth guards (à venir)

## Environment Variables
- Defined in `apps/frontend/.env` (ou root `.env`)
- Access via `import.meta.env.VITE_*`
- Critical: `VITE_API_BASE`

## Build
- `npm run dev` → Vite dev server (port 5174)
- `npm run build` → production build
