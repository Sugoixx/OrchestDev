---
applyTo: "apps/mobile/**"
---

# Mobile Instructions — OrchestDev

## Stack
React Native + TypeScript strict + React Navigation

## Project Structure
Each feature lives in `apps/mobile/src/modules/{feature}/`:
```
{feature}/
  components/   → Mobile-specific components
  screens/      → Screen components (full page)
  hooks/        → Feature-specific hooks
  index.ts      → Exports
```

## Naming Conventions
- Screens: PascalCase with `Screen` suffix → `DashboardScreen`, `JobsScreen`
- Components: PascalCase → `JobCard`, `EventList`
- Hooks: camelCase with `use` prefix → `useJobs`, `useEvents`

## Navigation
- React Navigation v7+
- Stack navigator for main flow
- Tab navigator for bottom tabs (à venir)
- Deep linking support (à venir)

## Styling
- StyleSheet.create() for styles
- Mobile-first: touch targets ≥ 44px
- SafeAreaView for notches
- Dark mode support (à venir)

## State Management
- Context API for global state
- Zustand à évaluer
- React Query pour data fetching (à venir)

## Storage
- AsyncStorage for local persistence
- SecureStore for sensitive data (tokens)
- SQLite pour offline support (à venir)

## Environment Variables
- Defined in `apps/mobile/.env`
- Access via `process.env.EXPO_PUBLIC_*`
- Critical: `EXPO_PUBLIC_API_BASE`

## Build
- `npm run android` → Android build
- `npm run ios` → iOS build (Mac only)
- `npm run web` → Web build
