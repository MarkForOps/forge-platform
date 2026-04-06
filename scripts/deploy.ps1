#!/usr/bin/env pwsh
# =============================================================================
# Forge Platform — Full Deployment Script
# Run this in YOUR terminal (not through the AI agent) so Railway/Vercel
# can open browser tabs for OAuth.
#
# Usage:  pwsh scripts/deploy.ps1
# =============================================================================

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

Write-Host ""
Write-Host "🚀  Forge Platform Deployment" -ForegroundColor Cyan
Write-Host "=================================" -ForegroundColor Cyan
Write-Host ""

# ── 0. Prerequisites ──────────────────────────────────────────────────────────
Write-Host "Checking CLIs..." -ForegroundColor Gray
foreach ($cmd in @("railway", "vercel", "git")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "  ✗ $cmd not found. Run: npm install -g @railway/cli vercel" -ForegroundColor Red
        exit 1
    }
}
Write-Host "  ✓ railway, vercel, git found" -ForegroundColor Green

# ── 1. Collect env values ──────────────────────────────────────────────────────
Write-Host ""
Write-Host "📋  Environment variables" -ForegroundColor Yellow
Write-Host "   (press Enter to use the value from your .env file)"
Write-Host ""

$env_file = Join-Path $Root ".env"
function Get-EnvVal([string]$key) {
    if (Test-Path $env_file) {
        $line = Get-Content $env_file | Where-Object { $_ -match "^$key=" } | Select-Object -First 1
        if ($line) { return ($line -split "=", 2)[1].Trim() }
    }
    return ""
}

function Prompt-Val([string]$label, [string]$key, [string]$fallback = "", [bool]$secret = $false) {
    $existing = if ($fallback) { $fallback } else { Get-EnvVal $key }
    $display  = if ($existing -and -not $secret) { " [$existing]" } elseif ($existing -and $secret) { " [already set]" } else { "" }
    $val = Read-Host "  $label$display"
    if (-not $val -and $existing) { return $existing }
    if (-not $val) { Write-Host "  ✗ $label is required" -ForegroundColor Red; exit 1 }
    return $val
}

$DB_URL      = Prompt-Val "DATABASE_URL (Neon connection string)"   "DATABASE_URL"
$JWT_SECRET  = Prompt-Val "JWT_SECRET (32+ chars)"                  "JWT_SECRET"   "" $true
$OPENAI_KEY  = Prompt-Val "OPENAI_API_KEY"                          "OPENAI_API_KEY" "" $true
$STRIPE_KEY  = Read-Host  "  STRIPE_SECRET_KEY (optional, press Enter to skip)"
$REGION      = "us-east-2"

# ── 2. Railway login + project setup ──────────────────────────────────────────
Write-Host ""
Write-Host "🚂  Railway" -ForegroundColor Yellow

$linked = railway status 2>&1
if ($LASTEXITCODE -ne 0 -or $linked -match "not linked") {
    Write-Host "  Logging in to Railway (browser will open)..."
    railway login
    Write-Host ""
    Write-Host "  Creating Railway project 'forge-platform'..."
    Set-Location $Root
    railway init --name forge-platform
} else {
    Write-Host "  ✓ Already linked to a Railway project" -ForegroundColor Green
}

# ── 3. Set Railway env vars ────────────────────────────────────────────────────
Write-Host "  Setting environment variables..."
$vars = @{
    DATABASE_URL   = $DB_URL
    JWT_SECRET     = $JWT_SECRET
    NODE_ENV       = "production"
    PORT           = "3000"
}
if ($OPENAI_KEY) { $vars["OPENAI_API_KEY"]  = $OPENAI_KEY }
if ($STRIPE_KEY) { $vars["STRIPE_SECRET_KEY"] = $STRIPE_KEY }

foreach ($kv in $vars.GetEnumerator()) {
    railway variables set "$($kv.Key)=$($kv.Value)" 2>&1 | Out-Null
}
Write-Host "  ✓ Base env vars set" -ForegroundColor Green

# ── 4. Deploy API to Railway ──────────────────────────────────────────────────
Write-Host "  Deploying API (this takes ~3 minutes)..."
railway up --detach
if ($LASTEXITCODE -ne 0) { Write-Host "  ✗ Railway deploy failed" -ForegroundColor Red; exit 1 }

# Generate and capture the Railway public URL
Start-Sleep -Seconds 5
$domainOut = railway domain 2>&1
$RAILWAY_URL = ($domainOut | Select-String "https://[a-zA-Z0-9._-]+") |
    ForEach-Object { $_.Matches[0].Value } | Select-Object -First 1
if (-not $RAILWAY_URL) {
    Write-Host "  ⚠  Could not auto-detect Railway URL." -ForegroundColor Yellow
    Write-Host "     Open: https://railway.app → your project → Settings → Domains → Generate Domain" -ForegroundColor Gray
    $RAILWAY_URL = Read-Host "  Paste your Railway domain (e.g. https://forge-api.railway.app)"
}
Write-Host "  ✓ API deployed: $RAILWAY_URL" -ForegroundColor Green

# Set the self-referencing vars now that we have the URL
railway variables set "API_URL=$RAILWAY_URL" 2>&1 | Out-Null

# ── 5. Create Railway Volume for game files ────────────────────────────────────
Write-Host "  Creating persistent volume for game files..."
railway volume create --name game-builds --mount-path /data 2>&1
railway variables set "GAME_BUILDS_DIR=/data/game-builds" 2>&1 | Out-Null
Write-Host "  ✓ Volume created and GAME_BUILDS_DIR set" -ForegroundColor Green

# ── 6. Vercel frontend deployment ─────────────────────────────────────────────
Write-Host ""
Write-Host "▲  Vercel" -ForegroundColor Yellow
Write-Host "  Logging in to Vercel (browser will open)..."
vercel login

Write-Host "  Deploying frontend..."
Set-Location (Join-Path $Root "apps/web")

# Set the API URL env var before deploying
Write-Host $RAILWAY_URL | vercel env add VITE_API_URL production --force 2>&1 | Out-Null
railway variables set "FRONTEND_URL=$(vercel inspect --meta 2>&1 | Select-String 'Deployment' | Select-Object -First 1)" 2>&1 | Out-Null

$vercelOut = vercel --prod --yes 2>&1
if ($LASTEXITCODE -ne 0) { Write-Host "  ✗ Vercel deploy failed" -ForegroundColor Red; exit 1 }

# Vercel prints the production URL on the last line
$VERCEL_URL = ($vercelOut | Select-String "https://[a-zA-Z0-9._-]+\.vercel\.app") |
    ForEach-Object { $_.Matches[0].Value } | Select-Object -Last 1
if (-not $VERCEL_URL) {
    Write-Host "  ⚠  Could not auto-detect Vercel URL." -ForegroundColor Yellow
    $VERCEL_URL = Read-Host "  Paste your Vercel production URL (e.g. https://forge.vercel.app)"
}
Write-Host "  ✓ Frontend deployed: $VERCEL_URL" -ForegroundColor Green

# Update Railway with the real frontend URL
railway variables set "FRONTEND_URL=$VERCEL_URL" 2>&1 | Out-Null
Write-Host "  ✓ FRONTEND_URL updated in Railway" -ForegroundColor Green

Set-Location $Root

# ── 7. Smoke test ──────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "🔍  Smoke tests" -ForegroundColor Yellow
Start-Sleep -Seconds 10  # Give Railway a moment to restart with new vars

$health = Invoke-RestMethod "$RAILWAY_URL/health" -ErrorAction SilentlyContinue
if ($health.status -eq "ok") {
    Write-Host "  ✓ /health → ok ($($health.ts))" -ForegroundColor Green
} else {
    Write-Host "  ✗ /health check failed — check Railway logs" -ForegroundColor Red
}

# ── 8. Done ───────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "🎉  Deployment complete!" -ForegroundColor Green
Write-Host ""
Write-Host "   API:      $RAILWAY_URL" -ForegroundColor Cyan
Write-Host "   Frontend: $VERCEL_URL" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Next steps:" -ForegroundColor Gray
Write-Host "   1. Add your OpenAI key in Settings if not set above" -ForegroundColor Gray
Write-Host "   2. For Stripe: set STRIPE_SECRET_KEY in Railway dashboard" -ForegroundColor Gray
Write-Host "   3. Share your game: $VERCEL_URL/play/<project-id>" -ForegroundColor Gray
Write-Host ""
