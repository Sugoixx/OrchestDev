# Master script to upload all skills and update agent files
# Usage: .\scripts\run-all.ps1

$ErrorActionPreference = "Stop"

Write-Host "========== Claude API Skill Upload ==========" -ForegroundColor Cyan
Write-Host ""

# Check for API key
if (-not $env:ANTHROPIC_API_KEY) {
    Write-Host "ANTHROPIC_API_KEY is not set." -ForegroundColor Yellow
    $apiKey = Read-Host "Enter your Anthropic API key (sk-ant-...)"
    
    if (-not $apiKey) {
        Write-Error "No API key provided. Exiting."
        exit 1
    }
    
    $env:ANTHROPIC_API_KEY = $apiKey
}

# Verify curl.exe exists
try {
    $curlVersion = & curl.exe --version 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "curl.exe not found or not working"
    }
    Write-Host "curl.exe found: $($curlVersion[0])" -ForegroundColor Green
}
catch {
    Write-Error "curl.exe is not available. Please install curl or add it to PATH."
    exit 1
}

# Get the scripts directory (where this script is located)
$scriptsDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# Step 1: Upload skills to API
Write-Host "`n========== Step 1: Uploading skills to API ==========" -ForegroundColor Cyan
$scriptPath = Join-Path $scriptsDir "post-skills-to-api-final.ps1"
& $scriptPath

if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to upload skills. Check the error messages above."
    exit 1
}

# Step 2: Update agent files
Write-Host "`n========== Step 2: Updating agent files ==========" -ForegroundColor Cyan
$scriptPath2 = Join-Path $scriptsDir "update-agents-with-skill-ids.ps1"
& $scriptPath2

if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to update agent files. Check the error messages above."
    exit 1
}

Write-Host "`n========== DONE! ==========" -ForegroundColor Green
Write-Host "All skills uploaded and agent files updated." -ForegroundColor Green
Write-Host "`nNext steps:" -ForegroundColor Yellow
Write-Host "  1. Review the changes: git diff claude-management-agents/" -ForegroundColor Gray
Write-Host "  2. Commit: git add claude-management-agents/*.json scripts/skill-id-mapping.json" -ForegroundColor Gray
Write-Host "  3. Commit: git commit -m 'feat: update agent skills with API skill IDs'" -ForegroundColor Gray
