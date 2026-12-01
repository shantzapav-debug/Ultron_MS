# Ultron_MS — on-demand weekly invest email (dashboard blast)
$ErrorActionPreference = "Stop"
$host.UI.RawUI.WindowTitle = "Ultron_MS — Weekly email"

$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
  [System.Environment]::GetEnvironmentVariable("Path", "User")

$project = Split-Path -Parent $PSScriptRoot
Set-Location $project

Write-Host ""
Write-Host " Ultron_MS — Market Share weekly dashboard" -ForegroundColor Cyan
Write-Host " Emailing shantzapav@gmail.com + svittalar@gmail.com ..."
Write-Host ""

$message = @"
Send the Ultron_MS weekly invest DASHBOARD email now to all EMAIL_TO recipients.

Gather with tools:
1) search-indian-ipos
2) growwmcp if available
3) get-stock-performance for IDEA/VI, NIFTYBEES.NS (Nifty BeES / Nippon), BANKBEES.NS, and any other useful listed names
4) research-company on up to 3 stock/IPO candidates if needed

Then call send-email ONCE with a rich dashboard object (HTML purchase dashboard):
- Mix ETF/index ideas (Nifty, Nippon BeES, etc.) AND stocks/IPOs — never IPO-only
- Each purchaseIdea needs whyPurchase, metrics, risks, action consider|watch|skip
- Holdings pulse + nextWeek checklist
Subject like: Ultron_MS weekly dashboard — what to buy / watch (today's date)

Do not place trades. If SMTP fails, say so clearly.
"@

try {
  npx --yes "@grok/agent-sdk@0.6.0" run --dir . --message $message
  Write-Host ""
  Write-Host " Finished. Check both inboxes (and spam)." -ForegroundColor Green
}
catch {
  Write-Host ""
  Write-Host " Failed: $_" -ForegroundColor Red
}

Write-Host ""
Read-Host "Press Enter to close"
