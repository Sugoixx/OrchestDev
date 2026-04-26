# Script to update agent JSON files with new skill IDs from the mapping file
# Usage: .\scripts\update-agents-with-skill-ids.ps1

$ErrorActionPreference = "Stop"

$mappingFile = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\scripts\skill-id-mapping.json"
$agentsDir = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\claude-management-agents"

# Load the mapping
if (-not (Test-Path $mappingFile)) {
    Write-Error "Mapping file not found: $mappingFile. Run post-skills-to-api.ps1 first."
    exit 1
}

$mapping = Get-Content $mappingFile -Raw | ConvertFrom-Json -AsHashtable

Write-Host "Loaded mapping for $($mapping.Keys.Count) skills" -ForegroundColor Cyan

# Build reverse mapping: local skill name => API skill ID
# The mapping file has keys like "brainstorming" with skill_id field

$skillNameToApiId = @{}
foreach ($key in $mapping.Keys) {
    $entry = $mapping[$key]
    if ($entry.skill_id) {
        $skillNameToApiId[$key] = $entry.skill_id
    }
}

Write-Host "API IDs available for $($skillNameToApiId.Keys.Count) skills" -ForegroundColor Gray

# Get all agent JSON files
$agentFiles = Get-ChildItem "$agentsDir\*.json" | Where-Object { $_.Name -ne "package.json" }

$updatedCount = 0
$skippedCount = 0
$replacedCount = 0

foreach ($agentFile in $agentFiles) {
    Write-Host "`nProcessing: $($agentFile.Name)" -ForegroundColor Yellow
    
    $agent = Get-Content $agentFile.FullName -Raw | ConvertFrom-Json
    $modified = $false
    
    if ($agent.skills -and $agent.skills.Count -gt 0) {
        foreach ($skill in $agent.skills) {
            if ($skill.type -eq "custom" -and $skill.skill_id) {
                $oldSkillId = $skill.skill_id
                
                # Parse the skill_id to find the local skill name
                # Format is typically "owner/repo@skill-name" or "skill-name"
                # We need to match it to our local skill names
                
                # Extract the skill name from the skill_id (after @ or the whole thing)
                $skillName = $null
                if ($oldSkillId -match '@(.+)$') {
                    # Format: owner/repo@skill-name
                    $skillName = $Matches[1]
                } elseif ($oldSkillId -match '/([^/]+)$') {
                    # Format: owner/repo (use repo name)
                    $skillName = $Matches[1]
                } else {
                    # Maybe it's already just the skill name
                    $skillName = $oldSkillId
                }
                
                # Try to find matching local skill
                if ($skillName -and $skillNameToApiId.ContainsKey($skillName)) {
                    $newSkillId = $skillNameToApiId[$skillName]
                    Write-Host "  Replacing: $oldSkillId => $newSkillId" -ForegroundColor Green
                    $skill.skill_id = $newSkillId
                    $modified = $true
                    $replacedCount++
                } else {
                    Write-Host "  SKIPPED (no mapping for): $oldSkillId" -ForegroundColor Gray
                    $skippedCount++
                }
            }
        }
        
        if ($modified) {
            $agent | ConvertTo-Json -Depth 10 | Out-File $agentFile.FullName -Encoding UTF8
            Write-Host "  Updated!" -ForegroundColor Green
            $updatedCount++
        } else {
            Write-Host "  No changes needed" -ForegroundColor Gray
        }
    }
}

Write-Host "`n========== SUMMARY ==========" -ForegroundColor Cyan
Write-Host "Agent files updated: $updatedCount" -ForegroundColor Green
Write-Host "Skills replaced: $replacedCount" -ForegroundColor Green
Write-Host "Skills skipped: $skippedCount" -ForegroundColor Yellow
