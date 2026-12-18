# Fixes the import paths after the components were moved into sub-folders
# (Dashboard/, Login/, RepairLog/, StatusControl/, Tickets/).
# Run from the project root (the folder that contains "frontend"):
#   powershell -ExecutionPolicy Bypass -File .\fix-imports.ps1
# Safe to run more than once.

$ErrorActionPreference = "Stop"

$src = Join-Path (Get-Location) "frontend\src"
if (-not (Test-Path $src)) {
    throw "Run this from the project root (the folder that contains 'frontend')."
}

$utf8 = New-Object System.Text.UTF8Encoding($false)

# 1) The newest NewTicket / TicketsList may sit next to the moved (older) copies: move them in
$newer = @(
    @{ File = "NewTicket.jsx";   Marker = "enqueueTicket" },
    @{ File = "TicketsList.jsx"; Marker = "PendingTickets" }
)

foreach ($item in $newer) {
    $rootCopy  = Join-Path $src ("components\" + $item.File)
    $movedCopy = Join-Path $src ("components\Tickets\" + $item.File)

    if (-not (Test-Path $rootCopy)) { continue }

    $text = [IO.File]::ReadAllText($rootCopy)

    if ($text.Contains($item.Marker) -and (Test-Path (Split-Path $movedCopy))) {
        Copy-Item $rootCopy $movedCopy -Force
        Remove-Item $rootCopy
        Write-Host "moved the newest $($item.File) into components\Tickets"
    }
    else {
        Write-Host "WARNING: components\$($item.File) is not the newest version. Left in place, check it by hand." -ForegroundColor Yellow
    }
}

# 2) Import paths: file (under frontend\src), old text, new text
$fixes = @(
    @("App.jsx", 'from "./components/Dashboard"',   'from "./components/Dashboard/Dashboard"'),
    @("App.jsx", 'from "./components/NewTicket"',   'from "./components/Tickets/NewTicket"'),
    @("App.jsx", 'from "./components/TicketsList"', 'from "./components/Tickets/TicketsList"'),
    @("App.jsx", 'from "./components/TicketDetail"','from "./components/Tickets/TicketDetail"'),
    @("App.jsx", 'from "./components/Login"',       'from "./components/Login/Login"'),
    

    @("components\Dashboard\Dashboard.jsx", 'from "./StatCard"',    'from "../StatCard"'),
    @("components\Dashboard\Dashboard.jsx", 'from "./TicketTable"', 'from "../Tickets/TicketTable"'),
    @("components\Dashboard\Dashboard.jsx", 'from "../api"',        'from "../../api"'),

    @("components\Login\Login.jsx", 'from "../auth/authContext"', 'from "../../auth/authContext"'),

    @("components\RepairLog\RepairLog.jsx", 'from "../api"', 'from "../../api"'),

    @("components\StatusControl\StatusControl.jsx", 'from "../api"',              'from "../../api"'),
    @("components\StatusControl\StatusControl.jsx", 'from "../auth/authContext"', 'from "../../auth/authContext"'),

    @("components\Tickets\NewTicket.jsx", 'from "../api"',              'from "../../api"'),
    @("components\Tickets\NewTicket.jsx", 'from "../offline/queue"',    'from "../../offline/queue"'),
    @("components\Tickets\NewTicket.jsx", 'from "../auth/authContext"', 'from "../../auth/authContext"'),

    @("components\Tickets\TicketDetail.jsx", 'from "./RepairLog"',       'from "../RepairLog/RepairLog"'),
    @("components\Tickets\TicketDetail.jsx", 'from "./StatusControl"',   'from "../StatusControl/StatusControl"'),
    @("components\Tickets\TicketDetail.jsx", 'from "./AttachmentsPanel"','from "../AttachmentsPanel"'),
    @("components\Tickets\TicketDetail.jsx", 'from "../api"',            'from "../../api"'),
    @("components\Tickets\TicketDetail.jsx", 'from "../auth/authContext"','from "../../auth/authContext"'),

    @("components\Tickets\TicketsList.jsx", 'from "../api"',              'from "../../api"'),
    @("components\Tickets\TicketsList.jsx", 'from "../auth/authContext"', 'from "../../auth/authContext"'),
    @("components\Tickets\TicketsList.jsx", 'from "./PendingTickets"',    'from "../PendingTickets"')
)

$fixed = 0
$already = 0

foreach ($fix in $fixes) {
    $path = Join-Path $src $fix[0]

    if (-not (Test-Path $path)) {
        Write-Host "MISSING FILE: $($fix[0])" -ForegroundColor Red
        continue
    }

    $text = [IO.File]::ReadAllText($path)

    if ($text.Contains($fix[1])) {
        [IO.File]::WriteAllText($path, $text.Replace($fix[1], $fix[2]), $utf8)
        Write-Host "fixed: $($fix[0])  $($fix[1])  ->  $($fix[2])"
        $fixed++
    }
    elseif ($text.Contains($fix[2])) {
        $already++
    }
    else {
        Write-Host "NOT FOUND in $($fix[0]): $($fix[1])" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "$fixed import(s) fixed, $already already correct."

# 3) Check every relative import in frontend\src: does the file exist, with exactly the same letter case?
# (Windows ignores upper/lower case, but Render runs Linux, which does not.)
function Test-ExactCasePath([string]$fullPath, [string]$root) {
    $relative = $fullPath.Substring($root.Length).TrimStart('\')
    $current = $root

    foreach ($part in $relative.Split('\')) {
        $names = Get-ChildItem -LiteralPath $current -Force -Name
        if ($names -cnotcontains $part) { return $false }
        $current = Join-Path $current $part
    }

    return $true
}

$srcRoot = (Resolve-Path $src).Path
$problems = @()

Get-ChildItem $srcRoot -Recurse -Include *.js, *.jsx | ForEach-Object {
    $file = $_
    $content = [IO.File]::ReadAllText($file.FullName)

    foreach ($match in [regex]::Matches($content, 'from\s+"(\.[^"]+)"')) {
        $relativeImport = $match.Groups[1].Value
        $basePath = [IO.Path]::GetFullPath((Join-Path $file.DirectoryName ($relativeImport -replace '/', '\')))

        $candidates = @(
            $basePath,
            "$basePath.js",
            "$basePath.jsx",
            (Join-Path $basePath "index.js"),
            (Join-Path $basePath "index.jsx")
        )

        $found = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1

        if (-not $found) {
            $problems += "$($file.Name): cannot find '$relativeImport'"
        }
        elseif (-not (Test-ExactCasePath $found $srcRoot)) {
            $problems += "$($file.Name): '$relativeImport' differs in upper/lower case from the real file name (breaks on Render)"
        }
    }
}

if ($problems.Count -eq 0) {
    Write-Host "All imports resolve correctly." -ForegroundColor Green
    Write-Host "Next:  cd frontend ; npm run build"
}
else {
    Write-Host "Problems found:" -ForegroundColor Red
    $problems | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
}
