param(
  [string]$BackupDir = "D:\Programming\Github\BloodLink\.qa-private\db-backups",
  [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
$PgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
$DbUrl = if ($env:BACKUP_DATABASE_URL) { $env:BACKUP_DATABASE_URL } else { $env:DATABASE_URL }

if (-not $DbUrl) {
  Write-Error "Set BACKUP_DATABASE_URL or DATABASE_URL before running backup_database.ps1"
  exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$Timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$DumpPath = Join-Path $BackupDir "bloodlink_$Timestamp.dump"

& $PgDump -Fc -f $DumpPath $DbUrl
if ($LASTEXITCODE -ne 0) {
  Remove-Item -Force -ErrorAction SilentlyContinue $DumpPath
  Write-Error "pg_dump failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

Get-ChildItem -Path $BackupDir -Filter "bloodlink_*.dump" |
  Where-Object { $_.LastWriteTimeUtc -lt (Get-Date).ToUniversalTime().AddDays(-$RetentionDays) } |
  Remove-Item -Force

Write-Host "[OK] Backup created: $DumpPath"
