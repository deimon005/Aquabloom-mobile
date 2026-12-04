param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [Parameter(Mandatory)] [string] $Apk,
  [Parameter(Mandatory)] [ValidateSet('preview', 'android-qa')] [string] $Profile,
  [Parameter(Mandatory)] [ValidatePattern('^[0-9a-f]{40}$')] [string] $Commit,
  [Parameter(Mandatory)] [uri] $BuildUrl
)

$ErrorActionPreference = 'Stop'
$package = if ($Profile -eq 'preview') { 'com.aquabloom.mobile' } else { 'com.aquabloom.mobile.qa' }
if (-not $BuildUrl.IsAbsoluteUri -or $BuildUrl.Scheme -ne 'https') {
  throw 'La URL del build debe ser HTTPS.'
}

$artifact = Get-Item -LiteralPath $Apk
if ($artifact.PSIsContainer -or $artifact.Extension -ne '.apk') {
  throw 'Indica el archivo APK exacto descargado del build.'
}

function Read-AndroidValue {
  $result = & $Adb -s $Serial shell @args
  if ($LASTEXITCODE -ne 0) {
    throw "Falló ADB al consultar $($args[0]) en $Serial."
  }
  return ($result -join "`n").Trim()
}

if ((Read-AndroidValue getprop sys.boot_completed) -ne '1') {
  throw 'Android todavía está arrancando.'
}

$installedPaths = (Read-AndroidValue pm path $package) -split "\r?\n"
if ($installedPaths.Count -ne 1 -or $installedPaths[0] -notmatch '^package:(/[a-zA-Z0-9_./~+=-]+/base\.apk)$') {
  throw "Se requiere el APK monolítico de $package instalado en $Serial."
}
$installedApk = $Matches[1]
$localHash = (Get-FileHash -LiteralPath $artifact.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
$installedHash = ((Read-AndroidValue sha256sum $installedApk) -split '\s+')[0]
if ($installedHash -ne $localHash) {
  throw "El SHA-256 instalado no coincide con el archivo de $Profile."
}

[ordered]@{
  verifiedAtUtc = [DateTime]::UtcNow.ToString('o')
  sourceCommit = $Commit.ToLowerInvariant()
  buildUrl = $BuildUrl.AbsoluteUri
  profile = $Profile
  package = $package
  apkFile = $artifact.Name
  apkBytes = $artifact.Length
  localSha256 = $localHash
  installedSha256 = $installedHash
  serial = $Serial
  deviceModel = (Read-AndroidValue getprop ro.product.model)
  androidVersion = (Read-AndroidValue getprop ro.build.version.release)
  androidApi = (Read-AndroidValue getprop ro.build.version.sdk)
  androidAbi = (Read-AndroidValue getprop ro.product.cpu.abi)
} | ConvertTo-Json
