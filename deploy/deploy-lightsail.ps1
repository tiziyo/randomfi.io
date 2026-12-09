<#
.SYNOPSIS
    Builds and deploys Randomfi to an Apache web root (/var/www/html/randomfi)
    without modifying other hosted sites on the same server.
.EXAMPLE
    .\deploy\deploy-lightsail.ps1 -ServerIp "<SERVER_IP>" -SshUser "admin" -KeyPath ".\your-key.pem"
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$ServerIp,

    [string]$SshUser = "admin",

    [Parameter(Mandatory = $true)]
    [string]$KeyPath,

    [string]$RemoteWebRoot = "/var/www/html/randomfi"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $KeyPath)) {
    throw "SSH key not found at: $KeyPath"
}

$RepoRoot = Resolve-Path "$PSScriptRoot\.."
$FrontendDir = Join-Path $RepoRoot "frontend"
$DistDir = Join-Path $FrontendDir "dist"
$LocalHtmlDir = Join-Path $RepoRoot "html\randomfi"

Write-Host "1/3 Building Randomfi frontend..." -ForegroundColor Cyan
Push-Location $FrontendDir
try {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
    Pop-Location
}

Write-Host "2/3 Syncing local html/randomfi..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $LocalHtmlDir | Out-Null
Remove-Item -Path "$LocalHtmlDir\assets" -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item -Path "$DistDir\*" -Destination $LocalHtmlDir -Recurse -Force

Write-Host "3/3 Uploading to ${SshUser}@${ServerIp}:${RemoteWebRoot}..." -ForegroundColor Cyan
$RemoteTarget = "${SshUser}@${ServerIp}"
ssh -i $KeyPath -o BatchMode=yes $RemoteTarget "mkdir -p $RemoteWebRoot && rm -rf ${RemoteWebRoot}/assets"
if ($LASTEXITCODE -ne 0) { throw "Remote directory preparation failed." }

$FilesToUpload = @("$LocalHtmlDir\*")
if (Test-Path "$LocalHtmlDir\.htaccess") {
    $FilesToUpload += "$LocalHtmlDir\.htaccess"
}
scp -i $KeyPath -o BatchMode=yes -r $FilesToUpload "${RemoteTarget}:${RemoteWebRoot}/"
if ($LASTEXITCODE -ne 0) { throw "SCP upload failed." }

ssh -i $KeyPath -o BatchMode=yes $RemoteTarget "sudo chown -R ${SshUser}:www-data $RemoteWebRoot && sudo chmod -R u=rwX,g=rX,o=rX $RemoteWebRoot"
if ($LASTEXITCODE -ne 0) { throw "Permission fix failed." }

Write-Host "Deployment complete: https://randomfi.io" -ForegroundColor Green
