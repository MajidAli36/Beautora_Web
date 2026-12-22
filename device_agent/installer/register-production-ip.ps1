# Register salon production IP + beautora.app on the installed Device Agent service.
# Run as Administrator.

param(
  [string]$InstallDir = "$env:ProgramFiles\SyncOps\DeviceAgent",
  [string]$ServiceName = "SyncOpsDeviceAgent",
  [string]$AppUrl = "http://158.220.110.8"
)

$ErrorActionPreference = "Stop"

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]$identity
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Run this script as Administrator."
}

$origins = @(
  "https://www.beautora.app",
  "https://beautora.app",
  "http://158.220.110.8",
  "https://158.220.110.8",
  "http://localhost:3000",
  "https://localhost:3000"
)

function Update-AgentJson([string]$path, [string]$url) {
  if (-not (Test-Path $path)) { return }
  $json = Get-Content $path -Raw | ConvertFrom-Json
  if (-not $json.DeviceAgent) {
    $json | Add-Member -NotePropertyName DeviceAgent -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $da = $json.DeviceAgent
  $da | Add-Member -NotePropertyName AllowedOrigins -NotePropertyValue $origins -Force
  if (-not $da.Beautora) {
    $da | Add-Member -NotePropertyName Beautora -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $da.Beautora | Add-Member -NotePropertyName AppUrl -NotePropertyValue $url -Force
  $da.Beautora | Add-Member -NotePropertyName AttendanceSyncEnabled -NotePropertyValue $true -Force
  if (-not $json.SyncOpsCloud) {
    $json | Add-Member -NotePropertyName SyncOpsCloud -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $json.SyncOpsCloud | Add-Member -NotePropertyName BaseUrl -NotePropertyValue "https://www.beautora.app" -Force
  $json | ConvertTo-Json -Depth 12 | Set-Content -Path $path -Encoding UTF8
  Write-Host "Updated $path"
}

$cloudUrl = $AppUrl.Trim().TrimEnd("/")
if (-not $cloudUrl) { $cloudUrl = "http://158.220.110.8" }

Write-Host "Stopping $ServiceName ..."
$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -eq "Running") {
  Stop-Service $ServiceName -Force
  Start-Sleep -Seconds 2
}

Update-AgentJson (Join-Path $InstallDir "appsettings.json") $cloudUrl
Update-AgentJson (Join-Path $InstallDir "appsettings.Production.json") $cloudUrl

[Environment]::SetEnvironmentVariable("ASPNETCORE_ENVIRONMENT", "Production", "Machine")
[Environment]::SetEnvironmentVariable("BEAUTORA_APP_URL", $cloudUrl, "Machine")

# Service-specific env overrides machine env. The installed agent reads this first.
$svcKey = "HKLM:\SYSTEM\CurrentControlSet\Services\$ServiceName"
if (Test-Path $svcKey) {
  New-ItemProperty -Path $svcKey -Name Environment -PropertyType MultiString -Force -Value @(
    "ASPNETCORE_ENVIRONMENT=Production",
    "BEAUTORA_APP_URL=$cloudUrl"
  ) | Out-Null
  Write-Host "Updated service environment BEAUTORA_APP_URL=$cloudUrl"
}

Write-Host "Starting $ServiceName ..."
Start-Service $ServiceName
Start-Sleep -Seconds 3
$svc = Get-Service $ServiceName
Write-Host "Service status: $($svc.Status)"
Write-Host "Cloud AppUrl  : $cloudUrl"
Write-Host "Also allowed  : https://www.beautora.app"
