# Ensure Windows Firewall allows ZKTeco Cloud/ADMS → Device Agent on TCP 17890
# Run elevated (Administrator) PowerShell:
#   .\installer\open-firewall.ps1

param(
  [int]$Port = 17890,
  [string]$RuleName = "SyncOps Device Agent ADMS 17890"
)

$ErrorActionPreference = "Stop"

$existing = Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
if ($existing) {
  Remove-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
}

New-NetFirewallRule `
  -DisplayName $RuleName `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort $Port `
  -Action Allow `
  -Profile Any `
  -Description "Allow ZKTeco ADMS/Cloud Server push to SyncOps Device Agent" | Out-Null

Write-Host "Firewall rule OK: $RuleName (TCP $Port, Profile=Any)"
Write-Host "Device Cloud Server must be:"
# Prefer 192.168.1.x, then any 192.168.x / 10.x / 172.16-31.x — never APIPA 169.254.x
$candidates = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object {
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*' -and
    (
      $_.IPAddress -like '192.168.*' -or
      $_.IPAddress -like '10.*' -or
      ($_.IPAddress -match '^172\.(1[6-9]|2[0-9]|3[0-1])\.')
    )
  } |
  Sort-Object {
    if ($_.IPAddress -like '192.168.1.*') { 0 }
    elseif ($_.IPAddress -like '192.168.*') { 1 }
    elseif ($_.IPAddress -like '10.*') { 2 }
    else { 3 }
  }
$ip = $candidates | Select-Object -First 1 -ExpandProperty IPAddress
Write-Host "  Server Address = $ip"
Write-Host "  Server Port    = $Port"
Write-Host "  Proxy          = OFF"
Write-Host "  Mode           = ADMS"
