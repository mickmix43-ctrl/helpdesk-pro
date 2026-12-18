# Applies one migration file to the Neon database (as the owner).
#   powershell -ExecutionPolicy Bypass -File .\database\neon-migrate.ps1 -File .\database\migrations\002_attachments.sql
param(
    [Parameter(Mandatory = $true)][string]$File
)

$ErrorActionPreference = "Stop"

$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psql)) {
    $found = Get-Command psql -ErrorAction SilentlyContinue
    if ($found) { $psql = $found.Source } else { throw "psql.exe not found." }
}
if (-not (Test-Path $File)) { throw "File not found: $File" }

$secure = Read-Host "Paste the Neon OWNER connection string (not shown while typing)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $ownerUrl = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

$ownerUrl = $ownerUrl.Trim() -replace "^psql\s+", ""
$ownerUrl = $ownerUrl.Trim("'", '"', " ")

Write-Host "Applying $File ..."
& $psql -v ON_ERROR_STOP=1 -q -f $File $ownerUrl
if ($LASTEXITCODE -ne 0) { throw "Migration failed." }

Write-Host "Done." -ForegroundColor Green
