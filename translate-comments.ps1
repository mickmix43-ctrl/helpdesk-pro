# Replaces the remaining Thai code comments with English ones in frontend\src.
# Run from the project root:  powershell -ExecutionPolicy Bypass -File .\translate-comments.ps1
$ErrorActionPreference = "Stop"

$src = Join-Path (Get-Location) "frontend\src"
if (-not (Test-Path $src)) { throw "Run this from the project root (the folder that contains 'frontend')." }

$utf8 = New-Object System.Text.UTF8Encoding($false)

# file name, Thai text, English text
$pairs = @(
    @("Dashboard.jsx", '// สถานะที่ถือว่า "งานจบแล้ว" (ไม่นับเป็น Urgent ที่ต้องรีบทำ)', '// Statuses that mean "finished" (not counted as urgent work)'),
    @("Dashboard.jsx", '// โหลด Ticket จาก Backend (ข้อมูลชุดเดียวกับหน้า Tickets)', '// Load tickets from the backend (same data as the Tickets page)'),
    @("Dashboard.jsx", '// โหลดใหม่เงียบ ๆ ทุก 30 วินาที และเมื่อกลับมาที่หน้าต่าง/แท็บนี้', '// Reload quietly every 30 seconds and when the user returns to this window or tab'),
    @("Dashboard.jsx", '// Ticket ล่าสุด 10 ใบ (API เรียงจากใหม่ไปเก่าอยู่แล้ว) + ค้นหา', '// Latest 10 tickets (the API already sorts newest first) + search'),

    @("TicketDetail.jsx", '// เปลี่ยนสถานะผ่าน StatusControl: อัปเดตหน้าจอทันที แล้วโหลดข้อมูลจริงซ้ำ', '// Status changed in StatusControl: update the screen at once, then reload the real data'),
    @("TicketDetail.jsx", '// บันทึกจากฟอร์ม RepairLog (ฟอร์มนี้เปลี่ยนสถานะได้ด้วย): โหลด ticket ซ้ำ', '// Saved from the repair log form: reload the ticket'),

    @("TicketsList.jsx", '// โหลด Ticket จาก Backend', '// Load tickets from the backend'),
    @("TicketsList.jsx", '// refreshKey      = กดปุ่ม Refresh เอง (แสดง spinner)', '// refreshKey      = the user pressed Refresh (shows a spinner)'),
    @("TicketsList.jsx", '// autoRefreshKey  = โหลดเงียบ ๆ เบื้องหลัง (ไม่กระพริบหน้าจอ)', '// autoRefreshKey  = quiet background reload (no flicker)'),
    @("TicketsList.jsx", '// โหลดใหม่อัตโนมัติ: ทุก 30 วินาที และเมื่อกลับมาที่หน้าต่าง/แท็บนี้', '// Reload automatically: every 30 seconds and when the user returns to this window or tab'),
    @("TicketsList.jsx", '// ค้นหา Ticket', '// Search tickets'),
    @("TicketsList.jsx", '// สี Priority', '// Priority colours'),
    @("TicketsList.jsx", '// สี Status', '// Status colours')
)

$changed = 0

foreach ($pair in $pairs) {
    $files = Get-ChildItem $src -Recurse -Filter $pair[0]

    foreach ($file in $files) {
        $text = [IO.File]::ReadAllText($file.FullName)

        if ($text.Contains($pair[1])) {
            [IO.File]::WriteAllText($file.FullName, $text.Replace($pair[1], $pair[2]), $utf8)
            $changed++
        }
    }
}

Write-Host "$changed comment(s) translated."

# Whatever is left (files that were not in the list above)
$thai = [regex]'[\u0E00-\u0E7F]'
$left = @()

Get-ChildItem $src -Recurse -Include *.js, *.jsx | ForEach-Object {
    $file = $_
    $number = 0

    foreach ($line in [IO.File]::ReadAllLines($file.FullName)) {
        $number++
        if ($thai.IsMatch($line)) { $left += "$($file.Name):$($number): $($line.Trim())" }
    }
}

if ($left.Count -eq 0) {
    Write-Host "No Thai text left in frontend\src." -ForegroundColor Green
}
else {
    Write-Host "Still Thai (translate these by hand):" -ForegroundColor Yellow
    $left | ForEach-Object { Write-Host "  $_" }
}
