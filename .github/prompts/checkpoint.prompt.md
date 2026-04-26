---
description: "Save current progress to session memory and update repo memory. Use before ending a session or when context is getting large."
mode: "agent"
---

# Checkpoint — Save Progress

## Steps

1. **Summarize** what was accomplished in this session (features added/modified, files changed, decisions made)
2. **Save** to `/memories/session/progress.md`:
   - What was done
   - Current state (what's working, what's broken)
   - Next steps (what to do in the next session)
   - Any blockers or open questions
3. **Update** `/memories/repo/features-status.md` if any feature status changed
4. **Update** `/memories/repo/decisions.md` if any architectural decisions were made
5. **Confirm** the checkpoint was saved
