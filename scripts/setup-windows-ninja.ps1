$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$toolDirectory = Join-Path $projectDirectory '.native-tools\ninja-1.13.2'
$archivePath = Join-Path $toolDirectory 'ninja-win.zip'
$expectedHash = '07fc8261b42b20e71d1720b39068c2e14ffcee6396b76fb7a795fb460b78dc65'

New-Item -ItemType Directory -Path $toolDirectory -Force | Out-Null
Invoke-WebRequest -Uri 'https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip' -OutFile $archivePath
if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedHash) {
    throw 'La descarga de Ninja no coincide con la huella publicada. No se ejecutara.'
}
Expand-Archive -LiteralPath $archivePath -DestinationPath $toolDirectory -Force
& (Join-Path $toolDirectory 'ninja.exe') --version
if ($LASTEXITCODE -ne 0) { throw 'No se pudo comprobar Ninja.' }
