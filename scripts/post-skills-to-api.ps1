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
        # Build the curl command - API requires SKILL.md to be in top-level folder
        # So we upload only SKILL.md first, then add other files as versions
        $curlArgs = @(
            "-s",
            "-X", "POST",
            "$apiBase",
            "-H", "anthropic-version: 2023-06-01",
            "-H", "anthropic-beta: skills-2025-10-02",
            "-H", "X-Api-Key: $env:ANTHROPIC_API_KEY",
            "-F", "display_title=$displayTitle"
        )
        
        # Upload only SKILL.md first (API requires it to be top-level)
        $skillMdFile = $allFiles | Where-Object { $_.Name -eq "SKILL.md" } | Select-Object -First 1
        if (-not $skillMdFile) {
            Write-Host "  ERROR: No SKILL.md found!" -ForegroundColor Red
            $mapping[$skillName] = @{
                skill_id = $null
                display_title = $displayTitle
                local_path = $skillDir.FullName
                error = "No SKILL.md found"
            }
            continue
        }
        
        # Upload SKILL.md - API requires it at top-level
        # Create a temp directory and copy SKILL.md there to ensure correct structure
        $tempDir = Join-Path $env:TEMP "skill-upload-$(Get-Random)"
        New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
        
        try {
            # Copy SKILL.md to temp dir at top level
            Copy-Item -Path $skillMdFile.FullName -Destination (Join-Path $tempDir "SKILL.md") -Force
            
            # Execute curl from the temp directory
            $originalLocation = Get-Location
            try {
                Set-Location $tempDir
                
                $curlArgs = @(
                    "-s",
                    "-X", "POST",
                    "$apiBase",
                    "-H", "anthropic-version: 2023-06-01",
                    "-H", "anthropic-beta: skills-2025-10-02",
                    "-H", "X-Api-Key: $env:ANTHROPIC_API_KEY",
                    "-F", "display_title=$displayTitle",
                    "-F", "files[]=@SKILL.md"
                )
                
                $response = & curl.exe @curlArgs 2>&1
            }
            finally {
                Set-Location $originalLocation
            }
        }
        finally {
            # Clean up temp dir
            Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        }
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  Response: $response" -ForegroundColor Gray
            
            # Parse the response to get the skill ID
            $responseObj = $response | ConvertFrom-Json -ErrorAction SilentlyContinue
            
            if ($responseObj -and $responseObj.id) {
                $skillId = $responseObj.id
                Write-Host "  Skill ID: $skillId" -ForegroundColor Green
                
                # Upload additional files (not SKILL.md) using versions API
                # Change to each file's directory so it's at top-level
                $otherFiles = $allFiles | Where-Object { $_.Name -ne "SKILL.md" }
                
                if ($otherFiles.Count -gt 0) {
                    Write-Host "  Uploading $($otherFiles.Count) additional files..." -ForegroundColor Gray
                    
                    foreach ($file in $otherFiles) {
                        $fileDir = $file.DirectoryName
                        $originalLocation2 = Get-Location
                        
                        try {
                            $versionArgs = @(
                                "-s",
                                "-X", "POST",
                                "$apiBase/$skillId/versions",
                                "-H", "anthropic-version: 2023-06-01",
                                "-H", "anthropic-beta: skills-2025-10-02",
                                "-H", "X-Api-Key: $env:ANTHROPIC_API_KEY",
                                "-F", "files[]=@$($file.FullName);filename=$($file.Name)"
                            )
                            
                            $versionResponse = & curl.exe @versionArgs 2>&1
                            
                            if ($LASTEXITCODE -eq 0) {
                                Write-Host "    Added: $($file.Name)" -ForegroundColor DarkGreen
                            } else {
                                Write-Host "    FAILED to add: $($file.Name)" -ForegroundColor Yellow
                                Write-Host "      Response: $versionResponse" -ForegroundColor DarkYellow
                            }
                        }
                        catch {
                            Write-Host "    ERROR adding $($file.Name): $_" -ForegroundColor Red
                        }
                    }
                }
                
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
