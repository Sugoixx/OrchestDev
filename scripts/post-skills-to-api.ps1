# Script to POST all local skills to Claude API and capture skill IDs
# Usage: .\scripts\post-skills-to-api.ps1
# Make sure ANTHROPIC_API_KEY is set before running

$ErrorActionPreference = "Stop"

# Check for API key
if (-not $env:ANTHROPIC_API_KEY) {
    Write-Error "ANTHROPIC_API_KEY environment variable is not set. Please set it before running this script."
    Write-Host "Use: `$env:ANTHROPIC_API_KEY = 'your-key-here'" -ForegroundColor Yellow
    exit 1
}

$skillsDir = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\.agents\skills"
$mappingFile = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\scripts\skill-id-mapping.json"
$apiBase = "https://api.anthropic.com/v1/skills"

# Initialize mapping hashtable
$mapping = @{}

# Get all skill directories
$skillDirs = Get-ChildItem $skillsDir -Directory | Sort-Object Name

Write-Host "Found $($skillDirs.Count) skills to process..." -ForegroundColor Cyan

foreach ($skillDir in $skillDirs) {
    $skillName = $skillDir.Name
    Write-Host "`nProcessing: $skillName" -ForegroundColor Yellow
    
    # Get all files in the skill directory recursively
    $allFiles = Get-ChildItem $skillDir.FullName -Recurse -File
    
    # Read the SKILL.md to get display_title
    $skillMdPath = Join-Path $skillDir.FullName "SKILL.md"
    $displayTitle = $skillName
    
    if (Test-Path $skillMdPath) {
        $content = Get-Content $skillMdPath -Raw
        if ($content -match '^---\s*\r?\nname:\s*(.+?)\s*\r?\n') {
            $displayTitle = $Matches[1].Trim()
        }
    }
    
    Write-Host "  Display Title: $displayTitle" -ForegroundColor Gray
    Write-Host "  Files to upload: $($allFiles.Count)" -ForegroundColor Gray
    
    try {
        # Build the curl command with multiple -F flags for files
        $curlArgs = @(
            "-s",
            "-X", "POST",
            "$apiBase",
            "-H", "anthropic-version: 2023-06-01",
            "-H", "anthropic-beta: skills-2025-10-02",
            "-H", "X-Api-Key: $env:ANTHROPIC_API_KEY",
            "-F", "display_title=$displayTitle"
        )
        
        # Add all files (API expects 'files[]' with brackets for array)
        foreach ($file in $allFiles) {
            $curlArgs += "-F"
            $curlArgs += "files[]=@$($file.FullName)"
        }
        
        # Execute curl and capture response (use curl.exe to avoid PowerShell alias to Invoke-WebRequest)
        $response = & curl.exe @curlArgs 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  Response: $response" -ForegroundColor Gray
            
            # Parse the response to get the skill ID
            $responseObj = $response | ConvertFrom-Json -ErrorAction SilentlyContinue
            
            if ($responseObj -and $responseObj.id) {
                $skillId = $responseObj.id
                Write-Host "  Skill ID: $skillId" -ForegroundColor Green
                $mapping[$skillName] = @{
                    skill_id = $skillId
                    display_title = $displayTitle
                    local_path = $skillDir.FullName
                    files_count = $allFiles.Count
                    api_response = $responseObj
                }
            } else {
                Write-Host "  WARNING: No skill ID in response" -ForegroundColor Red
                $mapping[$skillName] = @{
                    skill_id = $null
                    display_title = $displayTitle
                    local_path = $skillDir.FullName
                    error = "No ID in response"
                    raw_response = $response
                }
            }
        } else {
            Write-Host "  ERROR: curl failed with exit code $LASTEXITCODE" -ForegroundColor Red
            Write-Host "  Response: $response" -ForegroundColor Red
            $mapping[$skillName] = @{
                skill_id = $null
                display_title = $displayTitle
                local_path = $skillDir.FullName
                error = "curl failed"
                raw_response = $response
            }
        }
    }
    catch {
        Write-Host "  ERROR: $_" -ForegroundColor Red
        $mapping[$skillName] = @{
            skill_id = $null
            display_title = $displayTitle
            local_path = $skillDir.FullName
            error = $_.Exception.Message
        }
    }
    
    # Small delay to avoid rate limiting
    Start-Sleep -Seconds 1
}

# Save mapping to JSON file
$mapping | ConvertTo-Json -Depth 10 | Out-File $mappingFile -Encoding UTF8

Write-Host "`n`n========== SUMMARY ==========" -ForegroundColor Cyan
Write-Host "Mapping saved to: $mappingFile" -ForegroundColor Green
$mapping.Keys | ForEach-Object {
    $entry = $mapping[$_]
    if ($entry.skill_id) {
        Write-Host "  $_ => $($entry.skill_id)" -ForegroundColor Green
    } else {
        Write-Host "  $_ => FAILED: $($entry.error)" -ForegroundColor Red
    }
}

$successCount = ($mapping.Values | Where-Object { $_.skill_id -ne $null }).Count
Write-Host "`nSuccessfully uploaded: $successCount / $($mapping.Count) skills" -ForegroundColor Cyan
