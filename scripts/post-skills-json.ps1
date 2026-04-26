# Script to POST all local skills to Claude API using JSON payload
# API expects: { "name": "...", "files": [{"path": "SKILL.md", "content": "..."}] }
# Usage: .\scripts\post-skills-json.ps1

$ErrorActionPreference = "Stop"

if (-not $env:ANTHROPIC_API_KEY) {
    Write-Error "ANTHROPIC_API_KEY environment variable is not set."
    exit 1
}

$skillsDir = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\.agents\skills"
$mappingFile = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\scripts\skill-id-mapping.json"
$apiBase = "https://api.anthropic.com/v1/skills"

$mapping = @{}
$skillDirs = Get-ChildItem $skillsDir -Directory | Sort-Object Name

Write-Host "Found $($skillDirs.Count) skills to process (JSON format)..." -ForegroundColor Cyan

foreach ($skillDir in $skillDirs) {
    $skillName = $skillDir.Name
    Write-Host "`nProcessing: $skillName" -ForegroundColor Yellow
    
    $allFiles = Get-ChildItem $skillDir.FullName -Recurse -File
    $skillMdPath = Join-Path $skillDir.FullName "SKILL.md"
    $displayTitle = $skillName
    
    if (Test-Path $skillMdPath) {
        $content = Get-Content $skillMdPath -Raw
        if ($content -match '(?m)^---\s*\r?\nname:\s*(.+?)\s*\r?\n') {
            $displayTitle = $Matches[1].Trim()
        }
    }
    
    Write-Host "  Display Title: $displayTitle" -ForegroundColor Gray
    Write-Host "  Files: $($allFiles.Count)" -ForegroundColor Gray
    
    try {
        # Build files array for JSON payload - ONLY SKILL.md as required by API
        $filesArray = @()
        
        # Only include SKILL.md at root level
        if (Test-Path $skillMdPath) {
            $skillContent = Get-Content $skillMdPath -Raw -ErrorAction SilentlyContinue
            if ($null -ne $skillContent) {
                $fileObj = @{
                    path = "SKILL.md"  # Must be exactly at root, no subfolder
                    content = $skillContent
                }
                $filesArray += $fileObj
                Write-Host "  Adding SKILL.md only (API requirement)" -ForegroundColor Gray
            }
        }
        
        # Build JSON payload
        $payload = @{
            name = $displayTitle
            files = $filesArray
        } | ConvertTo-Json -Depth 10
        
        Write-Host "  Sending JSON payload ($($payload.Length) bytes)..." -ForegroundColor Gray
        
        # Send request using Invoke-RestMethod
        $headers = @{
            "anthropic-version" = "2023-06-01"
            "anthropic-beta" = "skills-2025-10-02"
            "X-Api-Key" = $env:ANTHROPIC_API_KEY
            "Content-Type" = "application/json"
        }
        
        $response = Invoke-RestMethod -Uri $apiBase -Method POST -Headers $headers -Body $payload
        
        if ($response -and $response.id) {
            $skillId = $response.id
            Write-Host "  SUCCESS - Skill ID: $skillId" -ForegroundColor Green
            
            $mapping[$skillName] = @{
                skill_id = $skillId
                display_title = $displayTitle
            }
        } else {
            Write-Host "  FAILED - No skill ID in response" -ForegroundColor Red
            $mapping[$skillName] = @{
                skill_id = $null
                display_title = $displayTitle
                error = "No ID in response"
                raw_response = $response
            }
        }
    } catch {
        $errorMessage = $_.Exception.Message
        if ($_.Exception.Response) {
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $errorBody = $reader.ReadToEnd()
                $errorMessage = $errorBody
            } catch {}
        }
        Write-Host "  ERROR: $errorMessage" -ForegroundColor Red
        $mapping[$skillName] = @{
            skill_id = $null
            display_title = $displayTitle
            error = $errorMessage
        }
    }
}

Write-Host "`nSaving skill ID mapping..." -ForegroundColor Cyan
$mapping | ConvertTo-Json -Depth 10 | Set-Content -Path $mappingFile
Write-Host "  Mapping file: $mappingFile" -ForegroundColor Green

$successCount = ($mapping.Values | Where-Object { $_.skill_id -ne $null } | Measure-Object).Count
Write-Host "`n========== SUMMARY ==========" -ForegroundColor Cyan
Write-Host "Successfully uploaded: $successCount / $($mapping.Count)" -ForegroundColor Green

if ($successCount -eq $mapping.Count) {
    Write-Host "All skills uploaded successfully!" -ForegroundColor Green
    exit 0
}
