---
description: "Plan and implement a new feature via the orchestrator agent. Analyzes scope, decomposes into sub-tasks, delegates to backend-dev/frontend-dev/mobile-dev/ai-specialist, validates via reviewer."
mode: "agent"
agent: "orchestrator"
---

# New Feature Request

## Feature Description
${input:feature_description:Describe the feature to implement}

## Instructions

You are receiving a new feature request. Follow the orchestrator workflow:

1. **Analyze** the feature description above
2. **Explore** the current codebase to understand what exists (use Explore agent)
3. **Decompose** into sub-tasks targeting backend, frontend, mobile, AI as needed
4. **Delegate** each sub-task to the appropriate specialized agent:
   - `backend-dev` — Models, routes, services, controllers
   - `frontend-dev` — React pages, components, hooks, CSS
   - `mobile-dev` — Expo screens, navigation, services
   - `ai-specialist` — Prompts, AI processing, BYOK, credits
   - `admin` — Admin panel, configuration
5. **Validate** the implementation via the `reviewer` agent
6. **Update** `/memories/repo/features-status.md` with the new feature

Start by reading `/memories/repo/features-status.md` and `/memories/repo/architecture.md` for context.
