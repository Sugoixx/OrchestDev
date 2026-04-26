# Test script to verify API connection and file upload
# Usage: .\scripts\test-api.ps1

$ErrorActionPreference = "Stop"

if (-not $env:ANTHROPIC_API_KEY) {
    Write-Error "ANTHROPIC_API_KEY is not set"
    exit 1
}

Write-Host "Testing API connection..." -ForegroundColor Cyan

# Test 1: List skills (GET request)
Write-Host "`nTest 1: Listing existing skills..." -ForegroundColor Yellow
$listResponse = & curl.exe -s -H "anthropic-version: 2023-06-01" -H "anthropic-beta: skills-2025-10-02" -H "X-Api-Key: $env:ANTHROPIC_API_KEY" "https://api.anthropic.com/v1/skills" 2>&1

if ($LASTEXITCODE -eq 0) {
    Write-Host "  SUCCESS" -ForegroundColor Green
    Write-Host "  Response: $listResponse" -ForegroundColor Gray
} else {
    Write-Host "  FAILED" -ForegroundColor Red
    Write-Host "  Response: $listResponse" -ForegroundColor Red
}

# Test 2: Try to create a simple skill with just SKILL.md
Write-Host "`nTest 2: Creating test skill..." -ForegroundColor Yellow

# Create a temp directory with a simple SKILL.md
$tempDir = Join-Path $env:TEMP "skill-test-$(Get-Random)"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
$testSkillMd = Join-Path $tempDir "SKILL.md"
@"
---
name: test-skill
description: A test skill for API verification
---
# Test Skill
This is a test.
"@ | Out-File $testSkillMd -Encoding UTF8

$originalLocation = Get-Location
try {
    Set-Location $tempDir
    
    $testSkillMdFullPath = (Get-Item $testSkillMd).FullName
    $createResponse = & curl.exe -s -X POST "https://api.anthropic.com/v1/skills" `
        -H "anthropic-version: 2023-06-01" `
        -H "anthropic-beta: skills-2025-10-02" `
        -H "X-Api-Key: $env:ANTHROPIC_API_KEY" `
        -F "display_title=test-skill" `
        -F "files[]=@${testSkillMdFullPath};filename=SKILL.md" 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  SUCCESS" -ForegroundColor Green
        Write-Host "  Response: $createResponse" -ForegroundColor Gray
        
        # Try to parse the skill ID
        $responseObj = $createResponse | ConvertFrom-Json -ErrorAction SilentlyContinue
        if ($responseObj -and $responseObj.id) {
            $testSkillId = $responseObj.id
            Write-Host "  Test Skill ID: $testSkillId" -ForegroundColor Green
            
            # Clean up - delete the test skill
            Write-Host "  Cleaning up test skill..." -ForegroundColor Gray
            $deleteResponse = & curl.exe -s -X DELETE "https://api.anthropic.com/v1/skills/$testSkillId" `
                -H "anthropic-version: 2023-06-01" `
                -H "anthropic-beta: skills-2025-10-02" `
                -H "X-Api-Key: $env:ANTHROPIC_API_KEY" 2>&1
            
            if ($LASTEXITCODE -eq 0) {
                Write-Host "  Test skill deleted" -ForegroundColor Green
            } else {
                Write-Host "  Warning: Failed to delete test skill: $deleteResponse" -ForegroundColor Yellow
            }
        }
    } else {
        Write-Host "  FAILED (exit code: $LASTEXITCODE)" -ForegroundColor Red
        Write-Host "  Response: $createResponse" -ForegroundColor Red
    }
}
finally {
    Set-Location $originalLocation
    Remove-Item $tempDir -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host "`n========== TEST COMPLETE ==========" -ForegroundColor Cyan
