# Creates a database role that may ONLY be used to reset the demo data (for the GitHub Action).
# Run once:  powershell -ExecutionPolicy Bypass -File .\database\neon-reset-role.ps1

$ErrorActionPreference = "Stop"

$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psql)) {
    $found = Get-Command psql -ErrorAction SilentlyContinue
    if ($found) { $psql = $found.Source } else { throw "psql.exe not found." }
}

$secure = Read-Host "Paste the Neon OWNER connection string (not shown while typing)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $ownerUrl = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

$ownerUrl = $ownerUrl.Trim() -replace "^psql\s+", ""
$ownerUrl = $ownerUrl.Trim("'", '"', " ")

if ($ownerUrl -notmatch '^postgres(ql)?://([^:]+):([^@]+)@([^/]+)/([^?]+)(\?.*)?$') {
    throw "That does not look like a Neon connection string."
}
$dbHost = $Matches[4]
$dbName = $Matches[5]
$query  = if ($Matches[6]) { $Matches[6] } else { "?sslmode=require" }

$bytes = New-Object byte[] 30
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = ([Convert]::ToBase64String($bytes)) -replace "[^A-Za-z0-9]", ""

$sql = @'
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'helpdesk_reset') THEN
    CREATE ROLE helpdesk_reset LOGIN PASSWORD '__PW__';
  ELSE
    ALTER ROLE helpdesk_reset WITH PASSWORD '__PW__';
  END IF;
END
$do$;
GRANT USAGE ON SCHEMA public TO helpdesk_reset;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public TO helpdesk_reset;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO helpdesk_reset;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON TABLES TO helpdesk_reset;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO helpdesk_reset;
'@
$sql = $sql.Replace("__PW__", $password)

$tempFile = [IO.Path]::GetTempFileName()
try {
    Set-Content -Path $tempFile -Value $sql -Encoding ASCII
    & $psql -v ON_ERROR_STOP=1 -q -f $tempFile $ownerUrl
    if ($LASTEXITCODE -ne 0) { throw "Creating the role failed" }
}
finally {
    Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Done. Save this as the GitHub secret RESET_DATABASE_URL. Do not share or screenshot it:" -ForegroundColor Green
Write-Host "postgresql://helpdesk_reset:$password@$dbHost/$dbName$query" -ForegroundColor Yellow
