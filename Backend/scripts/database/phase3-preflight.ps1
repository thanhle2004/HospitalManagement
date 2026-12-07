[CmdletBinding()]
param([switch]$Backup)
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$out = Join-Path $repo 'artifacts/phase3-preparation'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$url = $env:DATABASE_URL
$source = 'process DATABASE_URL'
if (-not $url) {
  $line = Get-Content -LiteralPath (Join-Path $repo 'Backend/.env') | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
  if (-not $line) { throw 'No application DATABASE_URL found' }
  $url = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
  $source = 'Backend/.env'
}
$uri = [Uri]$url
if ($uri.Scheme -ne 'mysql' -or $uri.Host -notin @('localhost', '127.0.0.1', '::1')) { throw 'Not an explicitly local MySQL target; stop for review' }
$port = if ($uri.Port -gt 0) { $uri.Port } else { 3306 }
$db = [Uri]::UnescapeDataString($uri.AbsolutePath.Trim('/'))
if (-not $db -or $db -in @('mysql','sys','performance_schema','information_schema')) { throw 'Invalid application schema' }
$parts = $uri.UserInfo -split ':', 2
if ($parts.Count -ne 2) { throw 'Unsupported connection credentials' }
$mysql = (Get-Command mysql -ErrorAction Stop).Source
$dump = (Get-Command mysqldump -ErrorAction Stop).Source
$argsDb = @('--no-defaults','--protocol=TCP',"--host=$($uri.Host)","--port=$port", "--user=$([Uri]::UnescapeDataString($parts[0]))", "--database=$db", '--default-character-set=utf8mb4')
$priorPwd = $env:MYSQL_PWD
$env:MYSQL_PWD = [Uri]::UnescapeDataString($parts[1])
function Read-Sql([string]$sql) {
  $rows = & $mysql @argsDb --batch --raw --skip-column-names "--execute=$sql"
  if ($LASTEXITCODE -ne 0) { throw 'Read-only database query failed' }
  return $rows
}
try {
  $identity = Read-Sql "SELECT JSON_OBJECT('database',DATABASE(),'hostname',@@hostname,'port',@@port,'serverUuid',@@server_uuid,'serverId',@@server_id,'version',@@version,'readOnly',@@read_only,'datadir',@@datadir,'account',CURRENT_USER());" | ConvertFrom-Json
  if ($identity.database -cne $db -or [int]$identity.port -ne $port) { throw 'Target identity mismatch' }
  $tables = @(Read-Sql "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;")
  $counts = [ordered]@{}
  foreach ($table in $tables) {
    $quoted = [char]96 + $table.Replace('`','``') + [char]96
    $counts[$table] = [long](Read-Sql "SELECT COUNT(*) FROM $quoted;")
  }
  $details = [ordered]@{}
  $details.engines = @(Read-Sql "SELECT JSON_OBJECT('table',TABLE_NAME,'engine',ENGINE) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE();" | ForEach-Object { $_ | ConvertFrom-Json })
  if ($tables -contains '_prisma_migrations') { $details.migrations = @(Read-Sql 'SELECT JSON_OBJECT(''name'',migration_name,''finished'',finished_at,''rolledBack'',rolled_back_at,''checksum'',checksum) FROM _prisma_migrations ORDER BY started_at;' | ForEach-Object { $_ | ConvertFrom-Json }) }
  if ($tables -contains 'patients') {
    $details.patients = @(Read-Sql "SELECT JSON_OBJECT('id',id,'name',full_name,'phone',phone,'simulationRunId',simulation_run_id,'hasIdentity',identity_number IS NOT NULL,'hasAddress',address IS NOT NULL) FROM patients ORDER BY created_at;" | ForEach-Object { $_ | ConvertFrom-Json })
  }
  if ($tables -contains 'users') { $details.users = @(Read-Sql "SELECT JSON_OBJECT('id',id,'email',email,'role',role,'status',status) FROM users;" | ForEach-Object { $_ | ConvertFrom-Json }) }
  if ($tables -contains 'patient_sessions') { $details.patientSessions = @(Read-Sql "SELECT JSON_OBJECT('patientId',patient_id,'expiresAt',expires_at,'revokedAt',revoked_at) FROM patient_sessions;" | ForEach-Object { $_ | ConvertFrom-Json }) }
  if ($tables -contains 'simulation_runs') { $details.runs = @(Read-Sql "SELECT JSON_OBJECT('id',id,'name',name,'status',status,'summaryAvailable',summary IS NOT NULL,'config',config) FROM simulation_runs;" | ForEach-Object { $_ | ConvertFrom-Json }) }
  if ($tables -contains 'lifecycle_policy_config') { $details.lifecycle = @(Read-Sql 'SELECT JSON_OBJECT(''id'',id,''deadlineSeconds'',check_in_deadline_seconds,''policyEnabled'',policy_enabled,''schedulerEnabled'',expiration_scheduler_enabled,''version'',version) FROM lifecycle_policy_config;' | ForEach-Object { $_ | ConvertFrom-Json }) }
  $details.services = @(Read-Sql "SELECT JSON_OBJECT('id',id,'code',code,'name',name) FROM flows;" | ForEach-Object { $_ | ConvertFrom-Json })
  $details.roomTypes = @(Read-Sql "SELECT JSON_OBJECT('id',id,'name',name,'seconds',avg_process_time) FROM room_types;" | ForEach-Object { $_ | ConvertFrom-Json })
  $details.rooms = @(Read-Sql "SELECT JSON_OBJECT('id',id,'number',room_number,'name',name,'type',room_type_id,'status',status) FROM rooms;" | ForEach-Object { $_ | ConvertFrom-Json })
  $details.objects = @(Read-Sql "SELECT JSON_OBJECT('kind','routine','name',ROUTINE_NAME) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE() UNION ALL SELECT JSON_OBJECT('kind','trigger','name',TRIGGER_NAME) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() UNION ALL SELECT JSON_OBJECT('kind','event','name',EVENT_NAME) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE();" | ForEach-Object { $_ | ConvertFrom-Json })
  $report = [ordered]@{ createdAt=[DateTime]::UtcNow.ToString('o'); source=$source; configuredHost=$uri.Host; configuredPort=$port; identity=$identity; counts=$counts; details=$details }
  $report | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath (Join-Path $out 'private-inventory.json') -Encoding utf8
  if ($Backup) {
    if (@($details.engines | Where-Object { $_.engine -and $_.engine -ne 'InnoDB' }).Count) { throw 'Non-InnoDB tables require separate backup consistency review' }
    $backupPath = Join-Path $out ("pre-reset-{0}.sql" -f [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss'))
    if (Test-Path -LiteralPath $backupPath) { throw 'Backup path already exists; refusing to overwrite it' }
    $dumpArgs = $argsDb | Where-Object { $_ -notlike '--database=*' }
    & $dump @dumpArgs --single-transaction --quick --routines --triggers --events --hex-blob --no-tablespaces --set-gtid-purged=OFF "--result-file=$backupPath" $db
    if ($LASTEXITCODE -ne 0) { throw 'Backup failed; no reset allowed' }
    $file = Get-Item -LiteralPath $backupPath
    if ($file.Length -le 0) { throw 'Empty backup' }
    $after = Read-Sql 'SELECT @@server_uuid;'
    if ($after -ne $identity.serverUuid) { throw 'Server identity changed during backup' }
    $manifest = [ordered]@{ identity=$identity; path=$file.FullName; bytes=$file.Length; sha256=(Get-FileHash -LiteralPath $backupPath -Algorithm SHA256).Hash; createdAt=[DateTime]::UtcNow.ToString('o'); counts=$counts }
    $manifest | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'backup-manifest.json') -Encoding utf8
    $report.backup = $manifest
  }
  [pscustomobject]@{ source=$source; configuredHost=$uri.Host; configuredPort=$port; identity=$identity; counts=$counts; backup=$report.backup; inventoryPath=(Join-Path $out 'private-inventory.json') } | ConvertTo-Json -Depth 8
} finally { if ($null -eq $priorPwd) { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue } else { $env:MYSQL_PWD=$priorPwd } }
