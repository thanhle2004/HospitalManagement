# Start the approved, prepared local apps. No migration, seeding or activation.
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$out = Join-Path $repo 'artifacts/phase3-preparation'
. (Join-Path $PSScriptRoot 'phase3-env.ps1')
$runtime = Get-Content -LiteralPath (Join-Path $out 'runtime/manifest.json') -Raw | ConvertFrom-Json
$verified = Get-Content -LiteralPath (Join-Path $out 'seed-verification.json') -Raw | ConvertFrom-Json
if ($verified.identity.uuid -cne 'c52c5602-ee86-11ef-9cba-60e32bf0b143' -or -not $verified.operationalEmpty -or $verified.policy.policyEnabled -or $verified.policy.expirationSchedulerEnabled) { throw 'Verified OFF-policy clean seed evidence required' }
$occupied = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in @(3000,3001) })
if ($occupied.Count) { throw 'Application port already occupied; do not stop an unknown process' }
$launched = @()
try {
  $env:NODE_ENV='development'
  $env:PORT='3000'
  $env:CORS_ORIGINS='http://localhost:3001,http://127.0.0.1:3001'
  $env:SWAGGER_ENABLED='false'
  $backend = Start-Process -FilePath $runtime.exe -ArgumentList @('dist/main.js') -WorkingDirectory (Join-Path $repo 'Backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $out 'backend.stdout.log') -RedirectStandardError (Join-Path $out 'backend.stderr.log') -PassThru
  $launched += $backend
  $env:NODE_ENV='production'
  $frontend = Start-Process -FilePath $runtime.exe -ArgumentList @('node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3001') -WorkingDirectory (Join-Path $repo 'Frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $out 'frontend.stdout.log') -RedirectStandardError (Join-Path $out 'frontend.stderr.log') -PassThru
  $launched += $frontend
  foreach($url in @('http://localhost:3000/','http://localhost:3001/scanner')) {
    $ready=$false
    for($attempt=0;$attempt -lt 240;$attempt++) {
      if($backend.HasExited -or $frontend.HasExited){throw 'Application process exited; inspect private startup logs'}
      & $runtime.exe -e "fetch(process.argv[1],{signal:AbortSignal.timeout(2000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" $url
      if($LASTEXITCODE -eq 0){$ready=$true;break}
      Start-Sleep -Milliseconds 500
    }
    if(-not $ready){throw "Application did not become ready: $url"}
  }
  @{node=$runtime.version;backendPid=$backend.Id;frontendPid=$frontend.Id;startedAt=[DateTime]::UtcNow.ToString('o');backend='http://localhost:3000';frontend='http://localhost:3001';lifecycleActivationPerformed=$false;frontendBinding='127.0.0.1'} | ConvertTo-Json | Tee-Object -FilePath (Join-Path $out 'application-processes.json')
} catch {
  foreach($process in $launched){if(-not $process.HasExited){Stop-Process -Id $process.Id}}
  throw
}
