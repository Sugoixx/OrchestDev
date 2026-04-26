# Script ULTRA-MINIMAL - POST skills avec curl direct
# Usage: .\scripts\post-skills-ultra.ps1

$ErrorActionPreference = "Stop"
$apiBase = "https://api.anthropic.com/v1/skills"
$skillsDir = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\.agents\skills"
$mappingFile = "C:\Users\julie\OneDrive\Documents\LISTES\WORKSPACE\APP_SUIVI_WORKSPACE\scripts\skill-id-mapping.json"

if (-not $env:ANTHROPIC_API_KEY) { Write-Error "ANTHROPIC_API_KEY manquant"; exit 1 }

$mapping = @{}
$skillDirs = Get-ChildItem $skillsDir -Directory | Sort-Object Name

Write-Host "Found $($skillDirs.Count) skills..." -ForegroundColor Cyan

foreach ($skillDir in $skillDirs) {
    $skillName = $skillDir.Name
    Write-Host "`nProcessing: $skillName" -ForegroundColor Yellow
    
    $skillMdPath = Join-Path $skillDir.FullName "SKILL.md"
    if (-not (Test-Path $skillMdPath)) {
        Write-Host "  SKIP: No SKILL.md" -ForegroundColor Yellow
        $mapping[$skillName] = @{ skill_id = $null; error = "No SKILL.md" }
        continue
    }
    
    # Lire le contenu
    $content = Get-Content $skillMdPath -Raw
    
    # Extraire le display_title
    $displayTitle = $skillName
    if ($content -match '(?m)^---\s*\r?\nname:\s*(.+?)\s*\r?\n') {
        $displayTitle = $Matches[1].Trim()
    }
    
    Write-Host "  Title: $displayTitle" -ForegroundColor Gray
    
    Write-Host "  Sending..." -ForegroundColor Gray
    
    try {
        # Construire le JSON via ConvertTo-Json et écrire dans un fichier temp
        $payload = [ordered]@{
            name  = $displayTitle
            files = @(@{ path = "SKILL.md"; content = $content })
        } | ConvertTo-Json -Depth 5 -Compress
        
        $tmpFile = [System.IO.Path]::GetTempFileName()
        [System.IO.File]::WriteAllText($tmpFile, $payload, [System.Text.Encoding]::UTF8)
        
        $response = curl.exe -s -X POST "$apiBase" `
            -H "anthropic-version: 2023-06-01" `
            -H "anthropic-beta: skills-2025-10-02" `
            -H "X-Api-Key: $env:ANTHROPIC_API_KEY" `
            -H "Content-Type: application/json" `
            -d "@$tmpFile" 2>&1
        
        Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue
        
        Write-Host "  Response: $response" -ForegroundColor Gray
        
        $responseObj = $response | ConvertFrom-Json -ErrorAction SilentlyContinue
        
        if ($responseObj -and $responseObj.id) {
            Write-Host "  SUCCESS: $($responseObj.id)" -ForegroundColor Green
            $mapping[$skillName] = @{ skill_id = $responseObj.id; display_title = $displayTitle }
        } else {
            Write-Host "  FAILED" -ForegroundColor Red
            $mapping[$skillName] = @{ skill_id = $null; error = "No ID"; raw = $response }
        }
    } catch {
        Write-Host "  ERROR: $_" -ForegroundColor Red
        $mapping[$skillName] = @{ skill_id = $null; error = $_.Exception.Message }
    }
}

# Sauvegarder
$mapping | ConvertTo-Json -Depth 10 | Set-Content -Path $mappingFile
Write-Host "`n========== DONE ==========" -ForegroundColor Cyan
$success = ($mapping.Values | Where-Object { $_.skill_id -ne $null } | Measure-Object).Count
Write-Host "Success: $success / $($mapping.Count)" -ForegroundColor Green
