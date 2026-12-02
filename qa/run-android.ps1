param(
    [Parameter(Mandatory = $true)][ValidateSet('Seed', 'RecoverOffline', 'Upgrade')][string]$Phase,
    [Parameter(Mandatory = $true)][string]$EvidenceDirectory,
    [string]$Serial = 'emulator-5580',
    [string]$Apk,
    [string]$Adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
)
$ErrorActionPreference = 'Stop'
if ($Serial -notmatch '^emulator-\d+$') { throw 'Este ensayo solo admite un emulador.' }
$package = 'com.aquabloom.mobile.joseqa'
New-Item -ItemType Directory -Path $EvidenceDirectory -Force | Out-Null
function Invoke-Adb {
    param([string[]]$Arguments)
    $result = & $Adb -s $Serial @Arguments 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Falló adb en el ensayo QA: $result" }
    return $result
}
if ($Phase -ne 'RecoverOffline') {
    if (-not $Apk -or -not (Test-Path -LiteralPath $Apk)) { throw 'Falta el APK de QA.' }
    # Validate the application ID before touching any installed package.
    $sdk = Split-Path (Split-Path $Adb)
    $aapt = Join-Path $sdk 'build-tools\36.0.0\aapt2.exe'
    $badging = & $aapt dump badging $Apk
    if ($LASTEXITCODE -ne 0 -or $badging[0] -notmatch "name='$([regex]::Escape($package))'") {
        throw 'El APK no corresponde al paquete aislado de QA.'
    }
    $badging[0] | Set-Content (Join-Path $EvidenceDirectory "$Phase-package.txt")
    Invoke-Adb -Arguments @('install', '-r', $Apk) | Set-Content (Join-Path $EvidenceDirectory "$Phase-install.txt")
    if ($Phase -eq 'Seed') {
        # This package contains only disposable records created by this test.
        Invoke-Adb -Arguments @('shell', 'pm', 'clear', $package) | Out-Null
    }
    Get-FileHash -Algorithm SHA256 -LiteralPath $Apk | Select-Object Hash | ConvertTo-Json | Set-Content (Join-Path $EvidenceDirectory "$Phase-apk-sha256.json")
}
try {
    Invoke-Adb -Arguments @('shell', 'am', 'force-stop', $package) | Out-Null
    $reportName = switch ($Phase) { 'Seed' { 'seed' } 'RecoverOffline' { 'restart-offline' } 'Upgrade' { 'apk-upgrade' } }
    $outputName = $reportName
    if ($Phase -eq 'RecoverOffline') {
        $nativeState = (Invoke-Adb -Arguments @('shell', 'run-as', $package, 'cat', 'files/jose-qa-state.json') | Out-String) | ConvertFrom-Json
        if ($nativeState.phase -ne 'seeded') { $reportName = 'apk-upgrade' }
    }
    Invoke-Adb -Arguments @('shell', 'run-as', $package, 'rm', '-f', "files/jose-qa-$reportName.json") | Out-Null
    if ($Phase -eq 'Seed' -or $Phase -eq 'RecoverOffline') {
        Invoke-Adb -Arguments @('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable') | Out-Null
    } else {
        Invoke-Adb -Arguments @('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable') | Out-Null
    }
    Invoke-Adb -Arguments @('shell', 'monkey', '-p', $package, '-c', 'android.intent.category.LAUNCHER', '1') | Out-Null
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    $report = $null
    do {
        Start-Sleep -Seconds 2
        $raw = & $Adb -s $Serial shell run-as $package cat "files/jose-qa-$reportName.json" 2>$null
        if ($LASTEXITCODE -eq 0) {
            try { $report = ($raw -join "`n") | ConvertFrom-Json } catch { $report = $null }
        }
    } until (($report -and ($report.checks.name -contains 'Sesión: inicio, restauración SecureStore, renovación rechazada y cierre')) -or [DateTime]::UtcNow -gt $deadline)
    if (-not $report -or -not ($report.checks.name -contains 'Sesión: inicio, restauración SecureStore, renovación rechazada y cierre')) {
        throw 'No se obtuvo el informe nativo completo.'
    }
    $report | Add-Member -NotePropertyName execution -NotePropertyValue $Phase
    $report | Add-Member -NotePropertyName collectedAtHostUtc -NotePropertyValue ([DateTime]::UtcNow.ToString('o'))
    $report | ConvertTo-Json -Depth 10 | Set-Content (Join-Path $EvidenceDirectory "native-$outputName.json")
    Invoke-Adb -Arguments @('shell', 'settings', 'get', 'global', 'airplane_mode_on') | Set-Content (Join-Path $EvidenceDirectory "$Phase-airplane-mode.txt")
    Invoke-Adb -Arguments @('shell', 'getprop', 'ro.build.version.release') | Set-Content (Join-Path $EvidenceDirectory 'android-version.txt')
    Invoke-Adb -Arguments @('shell', 'screencap', '-p', "/sdcard/jose-qa-$reportName.png") | Out-Null
    Invoke-Adb -Arguments @('pull', "/sdcard/jose-qa-$reportName.png", (Join-Path $EvidenceDirectory "native-$outputName.png")) | Out-Null
    $failed = @($report.checks | Where-Object { -not $_.passed })
    $report.checks | Select-Object name, passed | Format-Table -AutoSize
    if ($failed.Count -gt 0) { throw "Fallaron $($failed.Count) comprobaciones nativas." }
} finally {
    Invoke-Adb -Arguments @('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable') | Out-Null
}
