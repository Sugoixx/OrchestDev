---
applyTo: "apps/backend/**"
---

# Backend Instructions — OrchestDev

## Stack
Node.js + TypeScript strict (ESM) + Mongoose + tsx (hot reload)

## Module Structure
Each feature lives in `apps/backend/src/modules/{feature}/`:
```
{feature}/
  {feature}.schema.ts    → Zod schemas (validation)
  {feature}.service.ts   → Business logic (pure functions, DB queries)
  {feature}.controller.ts → Request handlers (calls service, returns response)
  {feature}.routes.ts    → Express router (middleware chain + controller)
```

## Naming Conventions
- Controllers: `handle{Verb}{Noun}` → `handleCreateJob`, `handleGetJobs`
- Services: `{verb}{Noun}` → `createJob()`, `findJobById()`, `runWorker()`
- Schemas: `{Action}Schema` → `CreateJobSchema`, `UpdateJobSchema`
- Models: PascalCase singular → `Job`, `Event`, `Queue`
- Routes: kebab-case → `/api/jobs`, `/api/webhooks/github`

## Validation Pattern
Every route MUST have a Zod schema. Validate in controller before calling service:
```typescript
const data = MySchema.parse(req.body);
const result = await myService.doSomething(data);
```

## Middleware Chain
```typescript
router.post('/endpoint', requireAuth, handleEndpoint);
```
- `requireAuth` → verifies JWT (à venir)
- `requireMFA` → blocks if MFA enabled (à venir)

## Mongoose Patterns
- Always use `timestamps: true` on schemas
- Index frequently queried fields (ex: `workspaceId`)
- Use `lean()` for read-only queries
- Interfaces: `IJob`, `IJobDocument` (prefix with `I`)

## Error Handling
- Use `sendJson(response, status, body)` helper
- Never expose stack traces
- Log errors with Winston (à venir)

## Environment Variables
- Defined in `.env` (root), loaded via `dotenv`
- Access via `process.env.VAR_NAME`
- Critical: `PORT`, `GITHUB_WEBHOOK_SECRET`, `WORKER_COMMAND`

## Security
- Never log secrets or tokens
- Validate repo paths before filesystem access
- Verify GitHub webhook signatures
- AES-256-GCM for data at rest (à venir)
