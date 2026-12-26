<#
.SYNOPSIS
  Mengunduh, memverifikasi SHA-256, dan menjalankan installer Money Tracker terbaru dari GitHub Releases.

.EXAMPLE
  irm https://raw.githubusercontent.com/4theenth/money-tracker-reimbursment/main/scripts/install.ps1 | iex

.EXAMPLE
  .\install.ps1 -Silent
#>
param(
  [switch]$Silent
)

$ErrorActionPreference = 'Stop'
$Repo = '4theenth/money-tracker-reimbursment'
$ApiUrl = "https://api.github.com/repos/$Repo/releases/latest"
$Headers = @{
  'Accept'     = 'application/vnd.github+json'
  'User-Agent' = 'Money-Tracker-Installer-Script'
}

Write-Host '=== Money Tracker Desktop Installer ===' -ForegroundColor Cyan
Write-Host "Mengecek rilis terbaru dari github.com/$Repo ..."

try {
  $release = Invoke-RestMethod -Uri $ApiUrl -Headers $Headers -Method Get
} catch {
  Write-Error "Gagal mengambil informasi rilis terbaru dari GitHub. Pastikan koneksi internet aktif dan repositori memiliki rilis publik.`nDetail: $_"
  exit 1
}

$exeAsset = $release.assets | Where-Object { $_.name -like 'Money-Tracker-Setup-*.exe' } | Select-Object -First 1
if (-not $exeAsset) {
  Write-Error "File installer Money-Tracker-Setup-*.exe tidak ditemukan pada rilis $($release.tag_name)."
  exit 1
}

$checksumAsset = $release.assets | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1
$tempDir = Join-Path $env:TEMP 'MoneyTrackerInstall'
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

$installerPath = Join-Path $tempDir $exeAsset.name
Write-Host "Versi ditemukan: $($release.tag_name) ($($exeAsset.name))" -ForegroundColor Green
Write-Host 'Mengunduh installer...'
Invoke-WebRequest -Uri $exeAsset.browser_download_url -OutFile $installerPath -UseBasicParsing

if ($checksumAsset) {
  $checksumPath = Join-Path $tempDir 'SHA256SUMS.txt'
  Invoke-WebRequest -Uri $checksumAsset.browser_download_url -OutFile $checksumPath -UseBasicParsing

  $expectedLine = Get-Content $checksumPath | Where-Object { $_ -match [regex]::Escape($exeAsset.name) } | Select-Object -First 1
  if ($expectedLine) {
    $expectedHash = ($expectedLine -split '\s+')[0].Trim().ToLower()
    $actualHash = (Get-FileHash -Path $installerPath -Algorithm SHA256).Hash.ToLower()

    if ($actualHash -ne $expectedHash) {
      Remove-Item $installerPath -Force -ErrorAction SilentlyContinue
      Write-Error "Verifikasi SHA-256 GAGAL!`nDiharapkan: $expectedHash`nDidapat   : $actualHash"
      exit 1
    }
    Write-Host "Verifikasi SHA-256 berhasil ($actualHash)" -ForegroundColor Green
  }
}

Write-Host ''
Write-Host 'Catatan:' -ForegroundColor Yellow
Write-Host '- Data keuangan lokal Anda di %APPDATA%\Money Tracker tetap aman saat memperbarui versi.'
Write-Host '- Jika Windows SmartScreen muncul, pilih "More info" -> "Run anyway".'
Write-Host ''
Write-Host "Menjalankan installer $($exeAsset.name)..."

if ($Silent) {
  Start-Process -FilePath $installerPath -ArgumentList '/S' -Wait
  Write-Host 'Instalasi selesai.' -ForegroundColor Green
} else {
  Start-Process -FilePath $installerPath
}
