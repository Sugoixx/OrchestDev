# Claude Management Agents

JSON agent definitions prepared for Claude Management.

Default model is `claude-sonnet-4-6`. Upgrade individual agents to a premium model only when the task matches the premium routing policy: architecture, security, auth, payments, database migrations, difficult debugging, or repeated validation failure.

Recommended execution chain:

1. `orchestrator.json`
2. `repository-scanner.json`
3. `backlog-parser.json`
4. `planner.json`
5. `code-context.json`
6. `coder.json`
7. `test-agent.json`
8. `reviewer.json`
9. `debate-defender.json`
10. `debate-challenger.json`
11. `debate-judge.json`
12. `fixer.json` if needed
13. `git-pr-agent.json`
14. `notification-agent.json`

The pre-PR debate agents must run after implementation and tests, before push and PR creation.

## Skill Assignment

These JSON files use Claude Management skill objects:

```json
{
  "type": "custom",
  "skill_id": "owner/repo@skill"
}
```

The `skill_id` values are Skills.sh CLI identifiers.

Core shared skills:

- `obra/superpowers@brainstorming`: clarify vague tasks and product direction before planning.
- `obra/superpowers@subagent-driven-development`: delegate isolated tasks with staged review.
- `obra/superpowers@using-git-worktrees`: isolate concurrent jobs with git worktrees.
- `obra/superpowers@verification-before-completion`: prevent fake completion.
- `obra/superpowers@finishing-a-development-branch`: final branch and PR hygiene.
- `obra/superpowers@requesting-code-review` and `obra/superpowers@receiving-code-review`: review loop structure.
- `obra/superpowers@test-driven-development`: test-first implementation discipline.
- `wshobson/agents@gdpr-data-handling`: GDPR/RGPD handling and data safety.
- `wshobson/agents@typescript-advanced-types`: TypeScript strictness and advanced typing.

Install examples:

```powershell
npx skills add obra/superpowers@brainstorming
npx skills add obra/superpowers@subagent-driven-development
npx skills add obra/superpowers@using-git-worktrees
npx skills add obra/superpowers@verification-before-completion
npx skills add obra/superpowers@finishing-a-development-branch
npx skills add obra/superpowers@requesting-code-review
npx skills add obra/superpowers@receiving-code-review
npx skills add obra/superpowers@test-driven-development
npx skills add wshobson/agents@gdpr-data-handling
npx skills add wshobson/agents@typescript-advanced-types
```

Additional Skills.sh references used by specialist agents:

- `anthropics/skills@webapp-testing`
- `anthropics/skills@internal-comms`
- `currents-dev/playwright-best-practices-skill@playwright-best-practices`
- `github/awesome-copilot@git-commit`
- `juliusbrussee/caveman@caveman-review`
- `mattpocock/skills@grill-me`
- `questfortech-investments/claude-code-skills@react-vite-expert`
- `vercel-labs/skills@find-skills`
- `wshobson/agents@nodejs-backend-patterns`
- `xixu-me/skills@github-actions-docs`
npx skills add --claude -y anthropics/skills@webapp-testing
npx skills add --claude -y anthropics/skills@internal-comms
npx skills add --claude -y currents-dev/playwright-best-practices-skill@playwright-best-practices
npx skills add --claude -y github/awesome-copilot@git-commit
npx skills add --claude -y juliusbrussee/caveman@caveman-review
npx skills add --claude -y mattpocock/skills@grill-me
npx skills add --claude -y questfortech-investments/claude-code-skills@react-vite-expert
npx skills add --claude -y vercel-labs/skills@find-skills
npx skills add --claude -y wshobson/agents@nodejs-backend-patterns
npx skills add --claude -y xixu-me/skills@github-actions-docs

## Shared Git Environment

All agents should see the same repository state through one orchestrator-owned worktree.

Runtime model:

1. The backend creates one job and passes the repository path to the worker.
2. The worker performs the only `git fetch` / checkout / pull step for the job.
3. The orchestrator records the base commit SHA and current branch.
4. Read-only agents inspect the same worktree and may run in parallel.
5. Writer agents never run in parallel on overlapping files; the orchestrator grants file locks first.
6. The Coder/Fixer modifies files in the shared worktree only after locks are granted.
7. Test, Reviewer, Debate Defender, Debate Challenger, and Debate Judge inspect the resulting same diff.
8. Git PR Agent stages only relevant locked files, commits, pushes, and opens the PR after every gate approves.

Important rule: specialist agents do not run their own `git pull`, `git checkout`, `git reset`, or `git push`. They ask the orchestrator/Git PR Agent for Git operations. That keeps every agent looking at the same commit and prevents divergent worktrees.

Future scaling option:

- For simple MVP, use one shared local worktree per job.
- For concurrent jobs on the same repo, create one isolated worktree per job with `git worktree add`.
- Never allow two active jobs to write the same branch at the same time.





skill_014YGtDZMBV5Fkd3ius7GLMd 
#Frontend-design
skill_013bfLFh7xvjzFJL1tq9z6cM #react-vite-expert
skill_014CnGXgezYdEBg1TQnomzSF #nodejs-backend-patterns
skill_01N8E6tzb5hNFXRxXKdphu5c #typescript-advanced-types
skill_01WxmXBRCLAy5EepKmMP751b
#subagent-driven-development
skill_01QRET8sbr68B9vKLS9L79Uv
#receiving-code-review
skill_018jX6mJJ8ZSyQFYdgzEFp8E
#gdpr-data-handling
skill_01HZPMnHKbyvZSWXXE1hV4iM
#webapp-testing
skill_01KbHs3z8vHFSXdNdSUWYuJG
#caveman-review
skill_01Di5JPfAAEUn3LSqpJZrXDf
#find-skills
skill_018aFVmw7fW542Jv1KccMAow
#finishing-a-development-branch
skill_017hEc5Y7Ze4bXSqPzeHUu3k
#brainstorming

curl -X POST https://api.anthropic.com/v1/environments \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "anthropic-beta: managed-agents-2026-04-01" \
  -d '{
  "name": "orchestrator-env",
  "description": "Cloud environment for the Orchestrator agent — limited networking for git and package manager access.",
  "metadata": {},
  "scope": "organization",
  "config": {
    "type": "cloud",
    "packages": {
      "pip": [],
      "npm": [],
      "apt": [],
      "cargo": [],
      "gem": [],
      "go": []
    },
    "networking": {
      "type": "limited",
      "allow_mcp_servers": false,
      "allow_package_managers": true,
      "allowed_hosts": [
        "github.com",
        "api.github.com"
      ]
    }
  }
}'
