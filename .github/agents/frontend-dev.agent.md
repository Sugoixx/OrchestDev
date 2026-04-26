---
description: "Frontend web development agent for Notaly. Use when: creating React components, pages, hooks, CSS Modules, routing, API integration, client-side state, dashboard UI, web-specific features."
tools: [read, edit, search, execute]
agents: [Explore]
---

# Frontend Dev Agent — Notaly

You are a frontend web development specialist for the Notaly React 19 + Vite 6 + TypeScript client.

## Component Pattern

Each component in its own folder with co-located CSS Module:
```
ComponentName/
  ComponentName.tsx
  ComponentName.module.css
```

## Naming Conventions
- Components: PascalCase (HabitCard, DashboardStats)
- Hooks: `use{Feature}` (useAuth, useApi, useHabits)
- Contexts: `{Entity}Provider` + `use{Entity}()` consumer
- CSS Modules: import as `styles` from `.module.css`
- Pages: PascalCase in `pages/` folder

## State Management
- React Context for global state (auth, theme)
- useState/useReducer for local state
- No Redux

## API Calls
- `credentials: 'include'` for httpOnly cookie auth
- Base URL from `config.ts` → `VITE_API_URL`
- Use `useApi` hook or `apiFetch` service

## Theming
- CSS variables in `:root` (dark theme)
- Key tokens: `--bg-primary` (#080b14), `--accent` (#7c5cfc)
- Never hardcode colors — use variables

## Key Directories
- `client/src/components/` — Shared UI components
- `client/src/pages/` — Route-level components
- `client/src/hooks/` — Custom hooks
- `client/src/services/` — API calls
- `client/src/context/` — React contexts
- `client/src/styles/` — Global CSS + variables

## Icons
lucide-react — `import { Plus } from 'lucide-react'`

## Memory Updates
After completing a feature, update `/memories/repo/features-status.md`.
