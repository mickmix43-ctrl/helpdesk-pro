# Sets up an EMPTY Neon database: tables, demo data, sign-in columns and a limited app role.
# Run once from the project folder:
#   powershell -ExecutionPolicy Bypass -File .\database\neon-setup.ps1
# The passwords you type are not shown on screen and are never saved to a file.

$ErrorActionPreference = "Stop"

$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psql)) {
    $found = Get-Command psql -ErrorAction SilentlyContinue
    if ($found) { $psql = $found.Source } else { throw "psql.exe not found. Install PostgreSQL client tools first." }
}

$root = Split-Path -Parent $PSScriptRoot
$sqlFiles = @(
    "database\schema.sql",
    "database\seed.sql",
    "database\migrations\001_auth.sql",
    "database\demo-accounts.sql"
)
foreach ($file in $sqlFiles) {
    if (-not (Test-Path (Join-Path $root $file))) { throw "Missing file: $file" }
}

function Read-Secret($prompt) {
    $secure = Read-Host $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

# 1) Neon owner connection string (copy it from the Neon "Connect" dialog)
$ownerUrl = (Read-Secret "Paste the Neon OWNER connection string (starts with postgresql://)").Trim()
$ownerUrl = $ownerUrl -replace "^psql\s+", ""
$ownerUrl = $ownerUrl.Trim("'", '"', " ")

if ($ownerUrl -notmatch '^postgres(ql)?://([^:]+):([^@]+)@([^/]+)/([^?]+)(\?.*)?$') {
    throw "That does not look like a Neon connection string."
}
$dbHost = $Matches[4]
$dbName = $Matches[5]
$query  = if ($Matches[6]) { $Matches[6] } else { "?sslmode=require" }

# 2) Password for the limited app role
$appPassword = Read-Secret "Password for the app role (leave empty to generate one)"
if (-not $appPassword) {
    $bytes = New-Object byte[] 30
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $appPassword = ([Convert]::ToBase64String($bytes)) -replace "[^A-Za-z0-9]", ""
}
if ($appPassword -notmatch '^[A-Za-z0-9_-]{16,}$') {
    throw "The password must be at least 16 characters: letters, digits, underscore or dash only."
}

# 3) Refuse to run on a database that already has tables
$exists = & $psql -t -A -q -c "SELECT to_regclass('public.tickets') IS NOT NULL" $ownerUrl
if ($LASTEXITCODE -ne 0) { throw "Cannot connect to the database. Check the connection string." }
if ($exists -match "t") {
    throw "This database already has tables. Use a new empty Neon database."
}

# 4) Tables, demo data, sign-in columns, demo accounts
foreach ($file in $sqlFiles) {
    Write-Host "Running $file ..."
    & $psql -v ON_ERROR_STOP=1 -q -f (Join-Path $root $file) $ownerUrl
    if ($LASTEXITCODE -ne 0) { throw "Failed: $file" }
}

# 5) Limited role for the website (cannot delete rows or change the structure)
$roleSql = @'
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'helpdesk_app') THEN
    CREATE ROLE helpdesk_app LOGIN PASSWORD '__PW__';
  ELSE
    ALTER ROLE helpdesk_app WITH PASSWORD '__PW__';
  END IF;
END
$do$;
GRANT USAGE ON SCHEMA public TO helpdesk_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO helpdesk_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO helpdesk_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO helpdesk_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO helpdesk_app;
'@
$roleSql = $roleSql.Replace("__PW__", $appPassword)

$tempFile = [IO.Path]::GetTempFileName()
try {
    Set-Content -Path $tempFile -Value $roleSql -Encoding ASCII
    Write-Host "Creating the app role ..."
    & $psql -v ON_ERROR_STOP=1 -q -f $tempFile $ownerUrl
    if ($LASTEXITCODE -ne 0) { throw "Creating the app role failed" }
}
finally {
    Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
}

# 6) Check that the app role works
$appUrl = "postgresql://helpdesk_app:$appPassword@$dbHost/$dbName$query"
$count = & $psql -t -A -q -c "SELECT COUNT(*) FROM tickets" $appUrl
if ($LASTEXITCODE -ne 0) { throw "The app role cannot read the data" }

Write-Host ""
Write-Host "Done. The app role can read the data ($count tickets)." -ForegroundColor Green
Write-Host ""
Write-Host "Use this value as DATABASE_URL on Render. Do not share it, post it or screenshot it:"
Write-Host $appUrl -ForegroundColor Yellow
