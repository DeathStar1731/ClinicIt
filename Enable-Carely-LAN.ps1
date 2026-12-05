$ErrorActionPreference = 'Stop'
$ruleName = 'Carely booking site (Private LAN, TCP 4174)'
Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4174 -Profile Private -RemoteAddress LocalSubnet | Out-Null
Write-Host 'Carely is allowed on this PC''s Private network only (local subnet, TCP 4174).'
