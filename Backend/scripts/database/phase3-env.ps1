# Dot-source from a terminal to select the workspace-portable Node runtime only
# for that terminal: . .\Backend\scripts\database\phase3-env.ps1
$phase3Root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$phase3Runtime = Get-Content -LiteralPath (Join-Path $phase3Root 'artifacts/phase3-preparation/runtime/manifest.json') -Raw | ConvertFrom-Json
if (-not (Test-Path -LiteralPath $phase3Runtime.exe)) { throw 'Verified portable Node runtime is missing' }
$phase3NodeDirectory = Split-Path -Parent $phase3Runtime.exe
$env:PATH = $phase3NodeDirectory + [IO.Path]::PathSeparator + $env:PATH
$env:BACKEND_INTERNAL_URL = 'http://127.0.0.1:3000'
node --version
# Does not start either app, connect to MySQL, change machine PATH or activate policy.
