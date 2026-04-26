# Scripts for Claude API Skill Management

This folder contains scripts to manage local skills and update agent configurations.

## Prerequisites

1. **Anthropic API Key**: You need an API key with access to the Claude API beta skills endpoints.

   Set it in PowerShell:
   ```powershell
   $env:ANTHROPIC_API_KEY = "your-api-key-here"
   ```

2. **curl**: The scripts use `curl` which is built into Windows 10/11.

## Scripts

### 1. `post-skills-to-api.ps1`

Uploads all local skills from `.agents/skills/` to the Claude API.

**What it does:**
- Reads all skill directories from `.agents/skills/`
- Extracts the `display_title` from each SKILL.md frontmatter
- Uploads all files in each skill directory to the API
- Captures the returned `skill_id` (format: `skill_01JAbcdefghijklmnopqrstuvw`)
- Saves the mapping to `scripts/skill-id-mapping.json`

**Usage:**
```powershell
$env:ANTHROPIC_API_KEY = "sk-ant-..."
.\scripts\post-skills-to-api.ps1
```

**Output:**
- Console summary showing each skill and its new ID
- `scripts/skill-id-mapping.json` with full mapping

### 2. `update-agents-with-skill-ids.ps1`

Updates all agent JSON files in `claude-management-agents/` to use the new API skill IDs.

**What it does:**
- Reads the mapping file created by `post-skills-to-api.ps1`
- For each agent JSON file, replaces old `skill_id` values with new API IDs
- Only updates skills that have a mapping (local skills)
- Leaves remote skills (like `obra/superpowers@*`) unchanged

**Usage:**
```powershell
.\scripts\update-agents-with-skill-ids.ps1
```

**Note:** Remote skills from `obra/superpowers`, `anthropics/skills`, etc. are NOT uploaded (they're already hosted on Skills.sh). Only local skills from `.agents/skills/` get new IDs.

### 3. `skill-id-mapping.json`

The mapping file that links local skill names to API skill IDs.

**Format:**
```json
{
  "brainstorming": {
    "skill_id": "skill_01JAbcdefghijklmnopqrstuvw",
    "display_title": "brainstorming",
    "local_path": "...",
    "files_count": 8
  }
}
```

## Workflow

1. Set your API key:
   ```powershell
   $env:ANTHROPIC_API_KEY = "sk-ant-..."
   ```

2. Upload all skills:
   ```powershell
   .\scripts\post-skills-to-api.ps1
   ```

3. Verify the mapping file looks correct:
   ```powershell
   Get-Content .\scripts\skill-id-mapping.json
   ```

4. Update all agent files:
   ```powershell
   .\scripts\update-agents-with-skill-ids.ps1
   ```

5. Commit the changes:
   ```powershell
   git add claude-management-agents/*.json scripts/skill-id-mapping.json
   git commit -m "feat: update agent skills with API skill IDs"
   ```

## Troubleshooting

**"ANTHROPIC_API_KEY environment variable is not set"**
- Make sure you set the environment variable before running the script
- In PowerShell: `$env:ANTHROPIC_API_KEY = "your-key"`

**"curl failed" / No skill ID in response**
- Check your API key has permission to access the beta skills API
- Check the API response in the mapping file under `raw_response`
- The beta header required is: `anthropic-beta: skills-2025-10-02`

**Some skills not updated**
- Only local skills in `.agents/skills/` are uploaded
- Remote skills (obra/superpowers, etc.) are kept as-is
- Check `skill-id-mapping.json` for failed uploads

## Manual Mapping

If the API is not accessible, you can manually edit `skill-id-mapping.json` and replace the `PLACEHOLDER_skill_XX_*` values with real skill IDs after uploading via the web interface at https://claude.ai/.
