# Owner explicitly authorized this exact target in the current chat.
# This script never activates lifecycle flags or runs the legacy seed.
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$out = Join-Path $repo 'artifacts/phase3-preparation'
$expectedUuid = 'c52c5602-ee86-11ef-9cba-60e32bf0b143'
$expectedHash = '5E5D48370BD7821483762FC2FCBF353286AC77FDD1D0B27AAD29B59FE87C8F61'
$manifest = Get-Content -LiteralPath (Join-Path $out 'backup-manifest.json') -Raw | ConvertFrom-Json
if ($manifest.identity.database -cne 'hospital_management' -or $manifest.identity.serverUuid -cne $expectedUuid -or $manifest.sha256 -cne $expectedHash) { throw 'Approved backup manifest differs' }
if ((Get-Item -LiteralPath $manifest.path).Length -ne 4260622 -or (Get-FileHash -LiteralPath $manifest.path -Algorithm SHA256).Hash -cne $expectedHash) { throw 'Approved SQL backup invalid' }
$url = $env:DATABASE_URL
if (-not $url) {
  $line = Get-Content -LiteralPath (Join-Path $repo 'Backend/.env') | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
  $url = ($line -split '=',2)[1].Trim().Trim('"').Trim("'")
}
$uri = [Uri]$url
if ($uri.Scheme -cne 'mysql' -or $uri.Host -cne 'localhost' -or $uri.Port -ne 3306 -or $uri.AbsolutePath -cne '/hospital_management') { throw 'Configured endpoint differs from owner authorization' }
$parts = $uri.UserInfo -split ':',2
$priorPwd = $env:MYSQL_PWD
$priorUrl = $env:DATABASE_URL
$runtime = Get-Content -LiteralPath (Join-Path $out 'runtime/manifest.json') -Raw | ConvertFrom-Json
$mysql = (Get-Command mysql -ErrorAction Stop).Source
$connection = @('--no-defaults','--protocol=TCP','--host=localhost','--port=3306',"--user=$([Uri]::UnescapeDataString($parts[0]))",'--database=hospital_management','--batch','--raw','--skip-column-names')
function Read-Target([string]$sql) {
  $result = & $mysql @connection "--execute=$sql"
  if ($LASTEXITCODE -ne 0) { throw 'Target reverification failed' }
  return $result
}
try {
  $env:MYSQL_PWD = [Uri]::UnescapeDataString($parts[1])
  $identity = Read-Target "SELECT JSON_OBJECT('database',DATABASE(),'hostname',@@hostname,'port',@@port,'uuid',@@server_uuid,'version',@@version);" | ConvertFrom-Json
  if ($identity.database -cne 'hospital_management' -or $identity.hostname -cne 'ChillingCat' -or $identity.port -ne 3306 -or $identity.uuid -cne $expectedUuid -or $identity.version -cne '8.0.41') { throw 'LIVE IDENTITY DIFFERS: no reset performed' }
  $tables = @(Read-Target "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;")
  if ($tables.Count -ne 34) { throw 'Inventory changed since approved backup' }
  foreach ($table in $tables) {
    $quoted = [char]96 + $table.Replace('`','``') + [char]96
    $count = [long](Read-Target "SELECT COUNT(*) FROM $quoted;")
    if ($null -eq $manifest.counts.$table -or $count -ne $manifest.counts.$table) { throw "Inventory changed: $table; no reset performed" }
  }
  $identity | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'immediate-reset-identity.json') -Encoding utf8
  Copy-Item -LiteralPath (Join-Path $out 'private-inventory.json') -Destination (Join-Path $out 'private-before-reset-inventory.json')
  # Pin the exact verified URL for Prisma; do not let another .env choose a target.
  $env:DATABASE_URL = $url
  $env:PATH = (Split-Path -Parent $runtime.exe) + [IO.Path]::PathSeparator + $env:PATH
  $env:PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION = 'I explicitly authorize resetting and recreating ONLY hospital_management on localhost:3306, ChillingCat, MySQL 8.0.41, server UUID c52c5602-ee86-11ef-9cba-60e32bf0b143, deleting all existing records, applying all official Prisma migrations, and generating Prisma Client. Keep lifecycle flags OFF.'
  Push-Location (Join-Path $repo 'Backend')
  try {
    & $runtime.exe node_modules/prisma/build/index.js migrate reset --force --skip-seed --skip-generate *> (Join-Path $out 'reset-migrations.log')
    if ($LASTEXITCODE -ne 0) { throw 'Authorized reset/migrations failed; inspect private reset-migrations.log' }
    & $runtime.exe node_modules/prisma/build/index.js generate *> (Join-Path $out 'prisma-generate.log')
    if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed' }
    & $runtime.exe node_modules/prisma/build/index.js migrate status *> (Join-Path $out 'migration-status.log')
    if ($LASTEXITCODE -ne 0) { throw 'Migration status failed' }
    & $runtime.exe node_modules/prisma/build/index.js migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code *> (Join-Path $out 'schema-diff.log')
    if ($LASTEXITCODE -ne 0) { throw 'Database/schema compatibility check failed' }
  } finally { Pop-Location }
  @{ target=$identity; backupSha256=$expectedHash; reset=$true; officialMigrationsApplied=$true; prismaGenerated=$true; schemaDiffEmpty=$true; legacySeedSkipped=$true; lifecycleActivationPerformed=$false; completedAt=[DateTime]::UtcNow.ToString('o') } | ConvertTo-Json -Depth 5 | Tee-Object -FilePath (Join-Path $out 'reset-result.json')
} finally {
  if ($null -eq $priorPwd) { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue } else { $env:MYSQL_PWD=$priorPwd }
  if ($null -eq $priorUrl) { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue } else { $env:DATABASE_URL=$priorUrl }
}
