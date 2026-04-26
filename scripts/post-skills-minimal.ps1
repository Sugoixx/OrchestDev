# Script MINIMAL - POST skills to API avec UNIQUEMENT SKILL.md
# Usage: .\scripts\post-skills-minimal.ps1

$ErrorActionPreference = "Stop"
$apiBase = "https://api.anthropic.com/v1/skills"
$skillsDir = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\.agents\skills"
$mappingFile = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\scripts\skill-id-mapping.json"

if (-not $env:ANTHROPIC_API_KEY) { Write-Error "ANTHROPIC_API_KEY manquant"; exit 1 }

$mapping = @{}
$skillDirs = Get-ChildItem $skillsDir -Directory | Sort-Object Name

Write-Host "Found $($skillDirs.Count) skills - Uploading SKILL.md ONLY..." -ForegroundColor Cyan

foreach ($skillDir in $skillDirs) {
    $skillName = $skillDir.Name
    Write-Host "`nProcessing: $skillName" -ForegroundColor Yellow
    
    $skillMdPath = Join-Path $skillDir.FullName "SKILL.md"
    if (-not (Test-Path $skillMdPath)) {
        Write-Host "  SKIP: No SKILL.md" -ForegroundColor Yellow
        $mapping[$skillName] = @{ skill_id = $null; error = "No SKILL.md" }
        continue
    }
    
    Write-Host "Lire le display_title depuis le frontmatter" -ForegroundColor Yellow
    # Lire le display_title depuis le frontmatter
    $content = Get-Content $skillMdPath -Raw
    $displayTitle = $skillName
    if ($content -match '(?m)^---\s*\r?\nname:\s*(.+?)\s*\r?\n') {
        $displayTitle = $Matches[1].Trim()
    }
    
    Write-Host " Construire le payload JSON minimal" -ForegroundColor Gray
    # Construire le payload JSON minimal
    $payload = @{
        name = $displayTitle
        files = @(
            @{
                path = "SKILL.md"
                content = $content
            }
        )
    } | ConvertTo-Json -Depth 10
    
    Write-Host "  Uploading: $displayTitle" -ForegroundColor Gray
    
    try {
        # Use curl.exe for reliability
        $tempPayload = Join-Path $env:TEMP "payload-$(Get-Random).json"
        $payload | Set-Content -Path $tempPayload -Encoding UTF8
        
        $response = curl.exe -s -X POST "$apiBase" `
            -H "anthropic-version: 2023-06-01" `
            -H "anthropic-beta: skills-2025-10-02" `
            -H "X-Api-Key: $env:ANTHROPIC_API_KEY" `
            -H "Content-Type: application/json" `
            -d "@$tempPayload" 2>&1
        
        Remove-Item -Path $tempPayload -Force -ErrorAction SilentlyContinue
        
        if ($response -and $response.id) {
            Write-Host "  SUCCESS: $($response.id)" -ForegroundColor Green
            $mapping[$skillName] = @{ skill_id = $response.id; display_title = $displayTitle }
        } else {
            Write-Host "  FAILED: No ID" -ForegroundColor Red
            $mapping[$skillName] = @{ skill_id = $null; error = "No ID" }
        }
    } catch {
        $errorMsg = $_.Exception.Message
        if ($_.Exception.Response) {
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $errorDetail = $reader.ReadToEnd()
                $errorMsg = $errorDetail
            } catch {}
        }
        Write-Host "  ERROR: $errorMsg" -ForegroundColor Red
        $mapping[$skillName] = @{ skill_id = $null; error = $errorMsg }
    }
}

# Sauvegarder le mapping
$mapping | ConvertTo-Json -Depth 10 | Set-Content -Path $mappingFile
Write-Host "`n========== DONE ==========" -ForegroundColor Cyan
$success = ($mapping.Values | Where-Object { $_.skill_id -ne $null } | Measure-Object).Count
Write-Host "Success: $success / $($mapping.Count)" -ForegroundColor Green
