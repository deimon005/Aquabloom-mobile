param(
  [string] $Adb = '',
  [string] $Serial = '',
  [string] $ApkV1 = '',
  [string] $ApkV2 = '',
  [string] $ApkV3Inspect = '',
  [string] $ApkSourceCommitV1 = '',
  [string] $ApkSourceCommitV2 = '',
  [string] $ApkSourceCommitV3Inspect = '',
  [string] $ApkSourceUrlV1 = '',
  [string] $ApkSourceUrlV2 = '',
  [string] $ApkSourceUrlV3Inspect = '',
  [string] $ApkBuildUrlV1 = '',
  [string] $ApkBuildUrlV2 = '',
  [string] $ApkBuildUrlV3Inspect = '',
  [string] $EvidenceDir = 'test-results/android-offline-drafts',
  [switch] $CleanInstall,
  [switch] $TestHarness
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$package = 'com.aquabloom.mobile.qa'
$qaAccountAEmail = 'franco@example.test'
$qaAccountAId = '33333333-3333-4333-8333-333333333333'
$qaAccountBEmail = 'session-expiry-qa@example.test'
$qaAccountBId = '44444444-4444-4444-8444-444444444444'
$qaPassword = 'fixture-password'
$qaLakeId = '11111111-1111-4111-8111-111111111111'
$qaLakeName = 'Panguipulli (prueba QA)'
$dumpPath = '/sdcard/aquabloom-offline-qa-' + [guid]::NewGuid().ToString('N') + '.xml'
$networkTouched = $false
$mockLocationEnabled = $false
$repoRoot = Split-Path -Parent $PSScriptRoot

New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null
$EvidenceDirAbs = (Resolve-Path $EvidenceDir).Path

function Invoke-Adb {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $Adb -s $Serial @args 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prev
  }
  if ($code -ne 0) {
    throw "Falló ADB ($($args -join ' ')). Código: $code. Salida: $($output -join ' ')"
  }
  return @($output | ForEach-Object { "$_" })
}

function Invoke-AdbQuiet {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $Adb -s $Serial @args 2>&1
    return [pscustomobject]@{
      ExitCode = $LASTEXITCODE
      Lines = @($output | ForEach-Object { "$_" })
    }
  } finally {
    $ErrorActionPreference = $prev
  }
}

function Invoke-DeviceShell {
  return Invoke-Adb shell @args
}

function Get-FileSha256([string] $Path) {
  return (Get-FileHash -Algorithm SHA256 $Path).Hash.ToLower()
}

function Get-FatalCrashSummary([string[]] $Lines, [string] $TargetPackage) {
  $processByPid = @{}
  foreach ($line in $Lines) {
    if ($line -match 'Start proc\s+(\d+):([^/\s]+)') {
      $processByPid[$Matches[1]] = $Matches[2]
    }
    if ($line -match 'Process:\s*([^,]+),\s*PID:\s*(\d+)') {
      $processByPid[$Matches[2]] = $Matches[1].Trim()
    }
  }

  $incidents = @()
  for ($index = 0; $index -lt $Lines.Count; $index++) {
    if ($Lines[$index] -notmatch 'FATAL EXCEPTION') { continue }

    $header = $Lines[$index]
    $processId = if ($header -match 'AndroidRuntime\(\s*(\d+)\)') {
      $Matches[1]
    } elseif ($header -match '\bPID:\s*(\d+)') {
      $Matches[1]
    } else {
      $null
    }
    $block = [System.Collections.Generic.List[string]]::new()
    $block.Add($header)
    for ($next = $index + 1; $next -lt $Lines.Count; $next++) {
      if ($Lines[$next] -match 'FATAL EXCEPTION') { break }
      $block.Add($Lines[$next])
      if ($Lines[$next] -match "Couldn't report crash") { break }
    }

    $process = if ($processId -and $processByPid.ContainsKey($processId)) {
      [string]$processByPid[$processId]
    } else {
      $null
    }
    $blockText = $block -join "`n"
    $classification = if ($process -eq $TargetPackage) {
      'app'
    } elseif ($process -and $process -ne $TargetPackage) {
      'harness_or_system'
    } elseif ($blockText -match 'UiAutomationService|com\.android\.commands\.uiautomator') {
      'harness_or_system'
    } else {
      'unattributed'
    }
    $incidents += [ordered]@{
      pid = $processId
      process = $process
      classification = $classification
      summary = (($block | Where-Object { $_ -match 'FATAL EXCEPTION|java\.[\w.]+Exception|Process:' } | Select-Object -First 3) -join ' | ')
    }
  }

  return [ordered]@{
    appCount = @($incidents | Where-Object classification -eq 'app').Count
    harnessOrSystemCount = @($incidents | Where-Object classification -eq 'harness_or_system').Count
    unattributedCount = @($incidents | Where-Object classification -eq 'unattributed').Count
    incidents = $incidents
  }
}

function Write-Utf8Lf([string] $Path, [string] $Content) {
  $normalized = $Content.Replace("`r`n", "`n").Replace("`r", "`n")
  [System.IO.File]::WriteAllText($Path, $normalized, [System.Text.UTF8Encoding]::new($false))
}

function Get-Aqu349Status(
  [bool] $CorePassed,
  [int] $LogCaptureExitCode,
  [int] $AppFatalCount,
  [int] $UnattributedFatalCount
) {
  if (
    $CorePassed -and
    $LogCaptureExitCode -eq 0 -and
    $AppFatalCount -eq 0 -and
    $UnattributedFatalCount -eq 0
  ) {
    return 'passed'
  }

  return 'partial'
}

if ($TestHarness) {
  $appLog = @(
    '12-04 12:28:00.000 I/ActivityManager( 713): Start proc 9001:com.aquabloom.mobile.qa/u0a271 for top-activity',
    '12-04 12:28:01.000 E/AndroidRuntime( 9001): FATAL EXCEPTION: main',
    '12-04 12:28:01.000 E/AndroidRuntime( 9001): PID: 9001',
    '12-04 12:28:01.000 E/AndroidRuntime( 9001): java.lang.IllegalStateException: app crash'
  )
  $harnessLog = @(
    '12-04 12:28:02.000 E/AndroidRuntime( 9002): FATAL EXCEPTION: main',
    '12-04 12:28:02.000 E/AndroidRuntime( 9002): PID: 9002',
    '12-04 12:28:02.000 E/AndroidRuntime( 9002): java.lang.IllegalStateException: UiAutomationService failed'
  )
  $unknownLog = @(
    '12-04 12:28:03.000 E/AndroidRuntime( 9003): FATAL EXCEPTION: main',
    '12-04 12:28:03.000 E/AndroidRuntime( 9003): java.lang.IllegalStateException: unknown'
  )
  $appSummary = Get-FatalCrashSummary $appLog 'com.aquabloom.mobile.qa'
  $harnessSummary = Get-FatalCrashSummary $harnessLog 'com.aquabloom.mobile.qa'
  $unknownSummary = Get-FatalCrashSummary $unknownLog 'com.aquabloom.mobile.qa'

  if ($appSummary.appCount -ne 1 -or $appSummary.incidents[0].pid -ne '9001') {
    throw 'Harness test failed: app exception was not attributed by PID.'
  }
  if ($harnessSummary.harnessOrSystemCount -ne 1) {
    throw 'Harness test failed: UiAutomationService exception was not separated.'
  }
  if ($unknownSummary.unattributedCount -ne 1) {
    throw 'Harness test failed: unknown exception was not marked unattributed.'
  }
  if ((Get-Aqu349Status $true 1 0 0) -ne 'partial') {
    throw 'Harness test failed: AQU-349 passed despite ADB logcat failure.'
  }
  if ((Get-Aqu349Status $true 0 0 0) -ne 'passed') {
    throw 'Harness test failed: a valid clean capture should pass AQU-349.'
  }

  Write-Output 'Android QA harness tests passed.'
  exit 0
}

if ([string]::IsNullOrWhiteSpace($Adb) -or [string]::IsNullOrWhiteSpace($Serial)) {
  throw 'Both -Adb and -Serial are required unless -TestHarness is specified.'
}

function Get-InstalledApkInfo {
  $pmPath = ((Invoke-DeviceShell pm path $package) -join "`n").Trim()
  if ($pmPath -notmatch 'package:([^\r\n]+)') {
    throw "El paquete $package no está instalado en $Serial."
  }
  $remoteApk = $Matches[1].Trim()
  $shaLine = ((Invoke-DeviceShell sha256sum $remoteApk) -join '').Trim()
  $sha = $shaLine.Split(' ')[0].Trim().ToLower()
  $pkgDump = (Invoke-DeviceShell dumpsys package $package) -join "`n"
  $verCode = if ($pkgDump -match 'versionCode=(\d+)') { [int]$Matches[1] } else { $null }
  $verName = if ($pkgDump -match 'versionName=([^\r\n\s]+)') { $Matches[1] } else { $null }
  $debuggable = $pkgDump -match 'flags=\[[^\]]*DEBUGGABLE'
  return [ordered]@{
    package = $package
    remotePath = $remoteApk
    sha256 = $sha
    versionCode = $verCode
    versionName = $verName
    debuggable = $debuggable
  }
}

function Grant-QaPermissions {
  Invoke-DeviceShell pm grant $package android.permission.CAMERA | Out-Null
  Invoke-DeviceShell pm grant $package android.permission.ACCESS_FINE_LOCATION | Out-Null
  Invoke-DeviceShell pm grant $package android.permission.ACCESS_COARSE_LOCATION | Out-Null
}

function Set-AirplaneMode([bool] $Enabled) {
  $script:networkTouched = $true
  $mode = if ($Enabled) { 'enable' } else { 'disable' }
  $netState = if ($Enabled) { 'disable' } else { 'enable' }
  Invoke-DeviceShell cmd connectivity airplane-mode $mode | Out-Null
  Invoke-DeviceShell svc wifi $netState | Out-Null
  Invoke-DeviceShell svc data $netState | Out-Null
  Start-Sleep -Seconds 2
  $actual = ((Invoke-DeviceShell settings get global airplane_mode_on) -join '').Trim()
  $expected = if ($Enabled) { '1' } else { '0' }
  if ($actual -ne $expected) {
    throw "airplane_mode_on esperado=$expected, observado=$actual"
  }
  return $actual
}

function Get-UiNodes {
  $res = Invoke-AdbQuiet shell uiautomator dump $dumpPath
  $dump = $res.Lines -join "`n"
  if ($res.ExitCode -ne 0 -or $dump -notmatch 'dumped to') {
    return @()
  }
  $localDump = Join-Path ([System.IO.Path]::GetTempPath()) ("aquabloom-dump-$PID.xml")
  try {
    $pullRes = Invoke-AdbQuiet pull $dumpPath $localDump
    if ($pullRes.ExitCode -ne 0 -or -not (Test-Path $localDump)) {
      return @()
    }
    $raw = [System.IO.File]::ReadAllText($localDump, [System.Text.UTF8Encoding]::new($false))
    if (-not $raw -or $raw -notmatch '<hierarchy') {
      return @()
    }
    [xml]$xml = $raw
    return @($xml.SelectNodes('//node'))
  } catch {
    return @()
  } finally {
    if (Test-Path $localDump) { Remove-Item -Force $localDump -ErrorAction SilentlyContinue }
  }
}

function Wait-UiNode(
  [scriptblock] $Match,
  [string] $Control = 'control esperado',
  [int] $Attempts = 12
) {
  for ($i = 1; $i -le $Attempts; $i++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  throw "No apareció en Android: $Control."
}

function Write-Step([string] $Message) {
  [Console]::Error.WriteLine("[QA-ANDROID $(Get-Date -Format 'HH:mm:ss')] $Message")
}

function Scroll-ToTop {
  # Swipe at X=95 (past Android edge-back gesture zone and outside LakeMap [153..929])
  for ($i = 0; $i -lt 4; $i++) {
    Invoke-DeviceShell input swipe 95 500 95 2150 260 | Out-Null
    Start-Sleep -Milliseconds 450
  }
}

function Find-UiNodeWithScroll(
  [scriptblock] $Match,
  [string] $Control,
  [int] $MaxDown = 5,
  [switch] $FromTop
) {
  # Always check current viewport first before sending any scroll gestures.
  $immediate = Get-UiNodes | Where-Object $Match | Select-Object -First 1
  if ($immediate) { return $immediate }

  if ($FromTop) { Scroll-ToTop }
  for ($step = 0; $step -le $MaxDown; $step++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    if ($step -lt $MaxDown) {
      Invoke-DeviceShell input swipe 95 1750 95 750 320 | Out-Null
      Start-Sleep -Milliseconds 650
    }
  }
  Scroll-ToTop
  for ($step = 0; $step -le $MaxDown; $step++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    if ($step -lt $MaxDown) {
      Invoke-DeviceShell input swipe 95 1750 95 750 320 | Out-Null
      Start-Sleep -Milliseconds 650
    }
  }
  throw "No apareció en Android tras desplazar: $Control."
}

function Tap-UiNode($Node) {
  if ($Node.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw "Coordenadas inválidas: $($Node.bounds)"
  }
  $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
  Invoke-DeviceShell input tap $x $y | Out-Null
}

function Hide-KeyboardIfShown {
  if (((Invoke-DeviceShell dumpsys input_method) -join "`n") -match 'mInputShown=true') {
    Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
    Start-Sleep -Milliseconds 400
  }
}

function Set-EditTextValue($Node, [string] $Value) {
  Tap-UiNode $Node
  Start-Sleep -Milliseconds 350
  # Select all and delete existing text cleanly on Android API 37
  Invoke-AdbQuiet shell input keycombination 113 29 | Out-Null
  Invoke-DeviceShell input keyevent KEYCODE_DEL | Out-Null
  Start-Sleep -Milliseconds 200
  # Fallback clear in case keycombination was ignored
  $current = Get-UiNodes | Where-Object {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $Node.'content-desc'
  } | Select-Object -First 1
  if ($current -and $current.text -and $current.text.Length -gt 0 -and $current.text -ne $Value) {
    Invoke-DeviceShell input keyevent KEYCODE_MOVE_END | Out-Null
    for ($k = 0; $k -lt [Math]::Min($current.text.Length + 4, 60); $k++) {
      Invoke-DeviceShell input keyevent KEYCODE_DEL | Out-Null
    }
  }
  Invoke-DeviceShell input text $Value | Out-Null
  Start-Sleep -Milliseconds 300
  Hide-KeyboardIfShown
}

function Save-DeviceScreenshot([string] $Name) {
  $remote = "/sdcard/aquabloom-shot-" + [guid]::NewGuid().ToString('N') + '.png'
  $local = Join-Path $EvidenceDirAbs "$Name.png"
  try {
    Invoke-DeviceShell screencap -p $remote | Out-Null
    Invoke-Adb pull $remote $local | Out-Null
  } finally {
    & $Adb -s $Serial shell rm -f $remote | Out-Null
  }
  return [ordered]@{
    name = "$Name.png"
    path = $local
    sizeBytes = (Get-Item $local).Length
    sha256 = Get-FileSha256 $local
  }
}

function Get-AppProcessId {
  $pidText = ((Invoke-DeviceShell pidof $package) -join '').Trim()
  if ($pidText -notmatch '^\d+$') {
    throw "No se encontró un proceso único de $package (valor: '$pidText')."
  }
  return $pidText
}

function Open-QaDeepLink([string] $Route) {
  $start = (Invoke-DeviceShell am start -W -a android.intent.action.VIEW -d "aquabloom-qa:///$Route" $package) -join "`n"
  if ($start -notmatch 'Status:\s*ok') {
    throw "No se pudo abrir aquabloom-qa:///$Route. Salida: $start"
  }
  Start-Sleep -Seconds 2
}

function Sign-OutIfSignedIn {
  Open-QaDeepLink 'profile'
  $node = Wait-UiNode {
    ($_.clickable -eq 'true' -and $_.'content-desc' -eq 'Cerrar sesión') -or
    ($_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Correo electrónico')
  } 'perfil o formulario de acceso' 15
  if ($node.'content-desc' -eq 'Cerrar sesión') {
    Tap-UiNode $node
    Wait-UiNode {
      $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Correo electrónico'
    } 'formulario tras cerrar sesión' 12 | Out-Null
  }
}

function Confirm-SignedInProfile([string] $Email) {
  $landed = Wait-UiNode {
    ($_.clickable -eq 'true' -and $_.'content-desc' -eq 'Cerrar sesión') -or
    $_.text -eq 'Panel general'
  } "confirmación de acceso ($Email)" 15
  if ($landed.'content-desc' -ne 'Cerrar sesión') {
    Open-QaDeepLink 'profile'
    Wait-UiNode {
      $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Cerrar sesión'
    } "botón Cerrar sesión en perfil ($Email)" 15 | Out-Null
  }
  Wait-UiNode { $_.text -eq $Email } "correo autenticado en perfil ($Email)" 10 | Out-Null
}

function Sign-InAccount([string] $Email, [switch] $WaitForRenewedExpiringSession) {
  Sign-OutIfSignedIn
  $emailField = Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Correo electrónico'
  } 'campo Correo electrónico' 12
  Set-EditTextValue $emailField $Email
  $passField = Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Contraseña'
  } 'campo Contraseña' 12
  Set-EditTextValue $passField $qaPassword
  $submit = Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Iniciar sesión'
  } 'botón Iniciar sesión' 12
  Tap-UiNode $submit
  Confirm-SignedInProfile $Email

  if ($WaitForRenewedExpiringSession) {
    # Account B starts with a 20s expiring token in androidQaFetch.ts; stay on
    # /profile so Supabase auto-refresh clears the expired token and redirects
    # to /login, then sign in once more to obtain the 3600s renewed session.
    Start-Sleep -Seconds 21
    $reloginField = Wait-UiNode {
      $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Correo electrónico'
    } 'expiración inicial de cuenta B (login esperado)' 30
    Set-EditTextValue $reloginField $Email
    $passField2 = Wait-UiNode {
      $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Contraseña'
    } 'campo Contraseña (renovación cuenta B)' 12
    Set-EditTextValue $passField2 $qaPassword
    $submit2 = Wait-UiNode {
      $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Iniciar sesión'
    } 'botón Iniciar sesión (renovación cuenta B)' 12
    Tap-UiNode $submit2
    Confirm-SignedInProfile $Email
  }
}

function Capture-VirtualCameraPhoto([switch] $Replace) {
  $targetLabel = if ($Replace) { 'Reemplazar fotografía' } else { 'Tomar fotografía' }
  $camBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and ($_.'content-desc' -eq $targetLabel -or $_.'content-desc' -like '*fotografía*')
  } $targetLabel 6
  Tap-UiNode $camBtn
  $shutter = Wait-UiNode {
    $_.'resource-id' -eq 'com.android.camera2:id/shutter_button' -or $_.'content-desc' -eq 'Shutter'
  } 'obturador de cámara virtual' 15
  Start-Sleep -Milliseconds 600
  Tap-UiNode $shutter
  $done = Wait-UiNode {
    $_.'resource-id' -eq 'com.android.camera2:id/done_button' -or $_.'content-desc' -eq 'Done'
  } 'botón Done de cámara virtual' 15
  Tap-UiNode $done
  Wait-UiNode {
    $_.text -eq 'Una fotografía seleccionada. Al reemplazarla conservamos la anterior si cancelas.' -or
    $_.'content-desc' -eq 'Vista previa de la fotografía de terreno'
  } 'vista previa de fotografía capturada' 15 | Out-Null
}

function Enable-MockLocationProviders {
  $script:mockLocationEnabled = $true
  Invoke-AdbQuiet shell appops set com.android.shell android:mock_location allow | Out-Null
  foreach ($provider in @('fused', 'gps')) {
    Invoke-AdbQuiet shell cmd location providers add-test-provider $provider | Out-Null
    Invoke-AdbQuiet shell cmd location providers set-test-provider-enabled $provider true | Out-Null
  }
}

function Push-MockLocation {
  foreach ($provider in @('fused', 'gps')) {
    Invoke-AdbQuiet shell cmd location providers set-test-provider-location $provider --location -39.64,-72.33 --accuracy 5.0 | Out-Null
  }
  Invoke-AdbQuiet emu geo fix -72.33 -39.64 | Out-Null
}

function Capture-EmulatorLocation {
  Enable-MockLocationProviders
  Push-MockLocation
  $locBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and ($_.'content-desc' -eq 'Capturar ubicación' -or $_.'content-desc' -eq 'Actualizar ubicación')
  } 'botón Capturar ubicación' 6
  Tap-UiNode $locBtn
  Start-Sleep -Milliseconds 700
  # Dismiss Google Play Services Location Accuracy dialog if shown on a fresh AVD
  $turnOn = Get-UiNodes | Where-Object { $_.text -eq 'Turn on' -and $_.clickable -eq 'true' } | Select-Object -First 1
  if ($turnOn) {
    Tap-UiNode $turnOn
    Start-Sleep -Seconds 1
  }
  Push-MockLocation
  for ($attempt = 1; $attempt -le 12; $attempt++) {
    $found = Get-UiNodes | Where-Object { $_.text -like 'Latitud: -39.64*Longitud: -72.3*' } | Select-Object -First 1
    if ($found) { return }
    Push-MockLocation
    Start-Sleep -Seconds 1
  }
  throw 'No apareció en Android: coordenadas -39.64 / -72.33.'
}

function Save-CurrentDraft {
  Start-Sleep -Seconds 2
  $saveBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Guardar borrador local'
  } 'botón Guardar borrador local' 6
  Tap-UiNode $saveBtn
  Start-Sleep -Seconds 3
  Scroll-ToTop
  $savedNode = $null
  for ($attempt = 1; $attempt -le 12; $attempt++) {
    $savedNode = Get-UiNodes | Where-Object {
      $_.text -eq 'Guardado local · Pendiente de envío'
    } | Select-Object -First 1
    if ($savedNode) { return }
    if ($attempt -eq 3 -or $attempt -eq 6) { Scroll-ToTop }
    Start-Sleep -Seconds 1
  }
  throw 'No apareció en Android: estado Guardado local · Pendiente de envío.'
}

function Get-ListedDraftLabels {
  $listBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Ver borradores guardados'
  } 'botón Ver borradores guardados' 4 -FromTop
  Tap-UiNode $listBtn
  Start-Sleep -Seconds 1
  $nodes = Get-UiNodes
  $empty = $nodes | Where-Object { $_.text -eq 'No tienes borradores guardados en este lago.' } | Select-Object -First 1
  if ($empty) { return @() }
  $draftBtns = @($nodes | Where-Object {
    $_.clickable -eq 'true' -and $_.'content-desc' -like 'Abrir borrador del *'
  })
  return @($draftBtns | ForEach-Object { $_.'content-desc' })
}

function Pull-AndInspectSqliteDb([string] $Tag) {
  Invoke-DeviceShell am force-stop $package | Out-Null
  Start-Sleep -Seconds 1
  $localDb = Join-Path $EvidenceDirAbs "pulled-$Tag.db"
  $listRes = Invoke-AdbQuiet shell run-as $package ls files/SQLite
  if ($listRes.ExitCode -ne 0) {
    throw "run-as falló al listar files/SQLite: $($listRes.Lines -join ' ')"
  }
  # Pull main db and optional wal/shm without nested shell quoting
  foreach ($ext in @('', '-wal', '-shm')) {
    $remoteName = "files/SQLite/aquabloom-observation-form-v1.db$ext"
    $checkRes = Invoke-AdbQuiet shell run-as $package ls $remoteName
    if ($checkRes.ExitCode -eq 0) {
      $b64Res = Invoke-AdbQuiet shell run-as $package base64 $remoteName
      if ($b64Res.ExitCode -ne 0) {
        throw "Falló base64 sobre ${remoteName}: $($b64Res.Lines -join ' ')"
      }
      $b64 = ($b64Res.Lines -join '') -replace '\s+', ''
      [IO.File]::WriteAllBytes("$localDb$ext", [Convert]::FromBase64String($b64))
    }
  }
  $jsonRaw = (& node (Join-Path $repoRoot 'qa\inspect-android-drafts-db.mjs') $localDb) -join "`n"
  if ($LASTEXITCODE -ne 0) {
    throw "Falló la inspección SQLite de $localDb"
  }
  $parsed = $jsonRaw | ConvertFrom-Json
  # Remove temporary sqlite copies after extracting sanitized JSON
  foreach ($ext in @('', '-wal', '-shm')) {
    if (Test-Path "$localDb$ext") { Remove-Item -Force "$localDb$ext" }
  }
  return $parsed
}

function Get-ManagedPhotoFiles {
  $res = Invoke-AdbQuiet shell run-as $package find files/observation-photos-v1 -type f
  $items = @()
  foreach ($line in $res.Lines) {
    $rel = $line.Trim()
    if (-not $rel -or $rel -notlike 'files/observation-photos-v1/*') { continue }
    $statRes = Invoke-AdbQuiet shell run-as $package stat -c %s $rel
    $shaRes = Invoke-AdbQuiet shell run-as $package sha256sum $rel
    $stat = ($statRes.Lines -join '').Trim()
    $sha = (($shaRes.Lines -join '').Split(' ')[0]).Trim().ToLower()
    $items += [ordered]@{
      relativePath = $rel
      sizeBytes = [int]$stat
      sha256 = $sha
    }
  }
  return $items
}

$report = [ordered]@{
  group = 'AQU-315, AQU-316, AQU-325, AQU-326, AQU-327, AQU-328, AQU-337, AQU-349, AQU-350, AQU-351, AQU-352'
  executedAtUtc = [DateTime]::UtcNow.ToString('o')
  runnerCommit = ((git -C $repoRoot rev-parse HEAD) -join '').Trim()
  apkSourceCommits = [ordered]@{
    v1 = $ApkSourceCommitV1
    v2 = $ApkSourceCommitV2
    v3Inspect = $ApkSourceCommitV3Inspect
  }
  apkSourceUrls = [ordered]@{
    v1 = $ApkSourceUrlV1
    v2 = $ApkSourceUrlV2
    v3Inspect = $ApkSourceUrlV3Inspect
  }
  apkBuildUrls = [ordered]@{
    v1 = $ApkBuildUrlV1
    v2 = $ApkBuildUrlV2
    v3Inspect = $ApkBuildUrlV3Inspect
  }
  device = [ordered]@{
    serial = $Serial
    model = ((Invoke-DeviceShell getprop ro.product.model) -join '').Trim()
    androidRelease = ((Invoke-DeviceShell getprop ro.build.version.release) -join '').Trim()
    androidApi = ((Invoke-DeviceShell getprop ro.build.version.sdk) -join '').Trim()
    abi = ((Invoke-DeviceShell getprop ro.product.cpu.abi) -join '').Trim()
    buildType = ((Invoke-DeviceShell getprop ro.build.type) -join '').Trim()
    fingerprint = ((Invoke-DeviceShell getprop ro.build.fingerprint) -join '').Trim()
  }
  apks = [ordered]@{}
  screenshots = @()
  checks = [ordered]@{}
}

try {
  # Ensure awake screen, clean network state, clear stale processes, & fresh logcat before starting
  Invoke-AdbQuiet shell svc power stayon true | Out-Null
  Invoke-AdbQuiet shell input keyevent KEYCODE_WAKEUP | Out-Null
  Invoke-AdbQuiet shell wm dismiss-keyguard | Out-Null
  Invoke-AdbQuiet shell am force-stop com.android.camera2 | Out-Null
  Invoke-AdbQuiet shell am force-stop com.aquabloom.mobile | Out-Null
  Invoke-AdbQuiet shell am force-stop $package | Out-Null
  Set-AirplaneMode $false | Out-Null
  Invoke-AdbQuiet logcat -c | Out-Null
  Write-Step 'Starting Phase A: install/verify APK v1 and sign in Account A'

  # Step 0: Install APK v1 if provided
  if ($ApkV1) {
    if ($CleanInstall) {
      Invoke-AdbQuiet uninstall $package | Out-Null
    }
    Invoke-Adb install -r $ApkV1 | Out-Null
    Grant-QaPermissions
    $installedV1 = Get-InstalledApkInfo
    $hostV1Sha = Get-FileSha256 $ApkV1
    if ($installedV1.sha256 -ne $hostV1Sha) {
      throw "SHA-256 de APK v1 instalado ($($installedV1.sha256)) no coincide con el archivo ($hostV1Sha)."
    }
    $report.apks['v1'] = $installedV1
    $report.apks['v1']['sourceCommit'] = $ApkSourceCommitV1
    $report.apks['v1']['sourceUrl'] = $ApkSourceUrlV1
    $report.apks['v1']['buildUrl'] = $ApkBuildUrlV1
  } else {
    Grant-QaPermissions
    $report.apks['v1'] = Get-InstalledApkInfo
  }

  # Warm Account A & lake catalog cache while online
  Sign-InAccount -Email $qaAccountAEmail
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  Wait-UiNode { $_.text -like "*$qaLakeName*" -or $_.'content-desc' -like "*$qaLakeName*" } 'Panguipulli QA en observaciones' 15 | Out-Null

  # =========================================================================
  # PHASE A: Unmodified Release APK v1 (AQU-315, 316, 325, 327, 328, 337, 349)
  # =========================================================================

  # 1. AQU-315 + AQU-325: Enable Airplane Mode, capture GPS + photo, save twice without duplication
  Write-Step 'AQU-315 / AQU-325: enabling airplane mode and creating first offline draft with GPS + photo'
  $airplaneOn = Set-AirplaneMode $true
  $noteNode = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno' 4 -FromTop
  Set-EditTextValue $noteNode 'QA315-V1-INICIAL'
  Capture-EmulatorLocation
  Capture-VirtualCameraPhoto
  Save-CurrentDraft
  $report.screenshots += Save-DeviceScreenshot '01-aqu315-325-guardado-offline-1'

  # Save second time on same draft (update in place, no duplication)
  $noteNode2 = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno (segundo guardado)' 4 -FromTop
  Set-EditTextValue $noteNode2 'QA315-V1-ACTUALIZADO'
  Save-CurrentDraft
  $draftsAfterDoubleSave = @(Get-ListedDraftLabels)
  if ($draftsAfterDoubleSave.Count -ne 1 -or ($draftsAfterDoubleSave[0] -notlike '*QA315-V1-ACTUALIZADO*')) {
    throw "AQU-315 fallo: se esperaba 1 borrador actualizado, observado: $($draftsAfterDoubleSave -join ' | ')"
  }
  $report.screenshots += Save-DeviceScreenshot '02-aqu315-doble-guardado-sin-duplicar'
  $report.checks['AQU-315'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    airplaneModeOn = $airplaneOn
    draftCountAfterSecondSave = $draftsAfterDoubleSave.Count
    listedDraft = $draftsAfterDoubleSave[0]
  }
  Write-Step 'AQU-315 PASSED'

  # 2. AQU-316 + AQU-325: Cold restart in airplane mode -> verify fields, photo, location, pending status
  Write-Step 'AQU-316 / AQU-325: cold force-stop & restart in airplane mode'
  $pidBefore = Get-AppProcessId
  Invoke-DeviceShell am force-stop $package | Out-Null
  Start-Sleep -Seconds 1
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  $pidAfter = Get-AppProcessId
  if ($pidAfter -eq $pidBefore) {
    throw "El reinicio en frío no generó un PID distinto ($pidBefore == $pidAfter)."
  }
  Find-UiNodeWithScroll { $_.text -eq 'Guardado local · Pendiente de envío' } 'estado pendiente tras reinicio offline' 4 -FromTop | Out-Null
  Find-UiNodeWithScroll { $_.text -eq 'QA315-V1-ACTUALIZADO' } 'nota recuperada tras reinicio offline' 4 | Out-Null
  Find-UiNodeWithScroll { $_.text -like 'Latitud: -39.64*Longitud: -72.3*' } 'ubicación recuperada tras reinicio offline' 5 | Out-Null
  Find-UiNodeWithScroll {
    $_.text -eq 'Una fotografía seleccionada. Al reemplazarla conservamos la anterior si cancelas.'
  } 'fotografía recuperada tras reinicio offline' 5 | Out-Null
  $report.screenshots += Save-DeviceScreenshot '03-aqu316-325-recuperado-tras-reinicio-avion'
  $report.checks['AQU-316'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    pidBeforeRestart = $pidBefore
    pidAfterRestart = $pidAfter
    recoveredAccount = $qaAccountAEmail
    recoveredLake = $qaLakeName
    recoveredNote = 'QA315-V1-ACTUALIZADO'
  }
  $report.checks['AQU-325'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    airplaneModeOn = ((Invoke-DeviceShell settings get global airplane_mode_on) -join '').Trim()
    pidBeforeRestart = $pidBefore
    pidAfterRestart = $pidAfter
    fieldsRecovered = $true
    photoRecovered = $true
    locationRecovered = $true
    pendingStatusRecovered = $true
  }

  # 3. AQU-328: Second draft + edit + photo replacement + cancel delete + selective delete
  Write-Step 'AQU-328: second draft, edit + photo replace, cancel delete, selective delete'
  $newBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Nuevo borrador'
  } 'botón Nuevo borrador' 4 -FromTop
  Tap-UiNode $newBtn
  Start-Sleep -Seconds 1
  $noteNode3 = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno (segundo borrador)' 4 -FromTop
  Set-EditTextValue $noteNode3 'QA328-DESCARTABLE'
  Capture-VirtualCameraPhoto
  Save-CurrentDraft
  $draftsTwo = @(Get-ListedDraftLabels)
  if ($draftsTwo.Count -ne 2) {
    throw "AQU-328 fallo: se esperaban 2 borradores, observado $($draftsTwo.Count)."
  }

  # Edit second draft + replace photo
  $noteNode4 = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno (edición QA328)' 4 -FromTop
  Set-EditTextValue $noteNode4 'QA328-EDITADO'
  Capture-VirtualCameraPhoto -Replace
  Save-CurrentDraft
  $draftsAfterEdit = @(Get-ListedDraftLabels)
  if ($draftsAfterEdit.Count -ne 2 -or -not ($draftsAfterEdit -match 'QA328-EDITADO') -or -not ($draftsAfterEdit -match 'QA315-V1-ACTUALIZADO')) {
    throw "AQU-328 fallo tras editar: $($draftsAfterEdit -join ' | ')"
  }

  # Cancel deletion first, verify preserved
  $delBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Eliminar borrador'
  } 'botón Eliminar borrador' 6
  Tap-UiNode $delBtn
  $keepBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Conservar borrador'
  } 'botón Conservar borrador' 4
  Tap-UiNode $keepBtn
  Start-Sleep -Milliseconds 500
  $delBtn2 = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Eliminar borrador'
  } 'botón Eliminar borrador tras cancelar' 6
  Tap-UiNode $delBtn2
  $confirmDelBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Confirmar eliminación'
  } 'botón Confirmar eliminación' 4
  Tap-UiNode $confirmDelBtn
  Find-UiNodeWithScroll {
    $_.text -eq 'Borrador y fotografías locales eliminados.'
  } 'aviso de borrador eliminado' 4 -FromTop | Out-Null

  $draftsAfterDelete = @(Get-ListedDraftLabels)
  if ($draftsAfterDelete.Count -ne 1 -or ($draftsAfterDelete[0] -notlike '*QA315-V1-ACTUALIZADO*')) {
    throw "AQU-328 fallo tras eliminación selectiva: $($draftsAfterDelete -join ' | ')"
  }
  $report.screenshots += Save-DeviceScreenshot '04-aqu328-eliminacion-selectiva'
  $report.checks['AQU-328'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    draftCountBeforeDelete = $draftsAfterEdit.Count
    cancelDeletePreservedDraft = $true
    draftCountAfterSelectiveDelete = $draftsAfterDelete.Count
    remainingDraft = $draftsAfterDelete[0]
  }
  Write-Step 'AQU-328 PASSED'

  # 4. AQU-337: Offline unsaved edit -> reconnect network -> unsaved fields/photo/location preserved & saved without duplicating
  Write-Step 'AQU-337: unsaved offline edit -> reconnect -> verify preserved & save'
  $openPrimaryBtn = Find-UiNodeWithScroll {
    $_.clickable -eq 'true' -and $_.'content-desc' -like '*QA315-V1-ACTUALIZADO*'
  } 'botón abrir borrador principal' 4 -FromTop
  Tap-UiNode $openPrimaryBtn
  Start-Sleep -Seconds 1
  $noteNode5 = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno (AQU-337 offline)' 4 -FromTop
  Set-EditTextValue $noteNode5 'QA337-EDICION-RECONEXION'
  Find-UiNodeWithScroll { $_.text -eq 'En edición · Cambios sin guardar' } 'estado cambios sin guardar antes de reconectar' 4 -FromTop | Out-Null

  # Reconnect while editing unsaved draft
  Set-AirplaneMode $false | Out-Null
  Start-Sleep -Seconds 4
  Find-UiNodeWithScroll { $_.text -eq 'QA337-EDICION-RECONEXION' } 'nota sin guardar tras reconexión' 4 -FromTop | Out-Null
  Find-UiNodeWithScroll { $_.text -like 'Latitud: -39.64*Longitud: -72.3*' } 'ubicación intacta tras reconexión' 5 | Out-Null
  Find-UiNodeWithScroll {
    $_.text -eq 'Una fotografía seleccionada. Al reemplazarla conservamos la anterior si cancelas.'
  } 'fotografía intacta tras reconexión' 5 | Out-Null
  Save-CurrentDraft
  $draftsAfterReconnect = @(Get-ListedDraftLabels)
  if ($draftsAfterReconnect.Count -ne 1 -or ($draftsAfterReconnect[0] -notlike '*QA337-EDICION-RECONEXION*')) {
    throw "AQU-337 fallo tras guardar en reconexión: $($draftsAfterReconnect -join ' | ')"
  }
  $report.screenshots += Save-DeviceScreenshot '05-aqu337-reconexion-conservada'
  $report.checks['AQU-337'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    unsavedEditPreservedAcrossReconnect = $true
    photoAndLocationPreserved = $true
    draftCountAfterSave = $draftsAfterReconnect.Count
    savedNote = 'QA337-EDICION-RECONEXION'
  }
  Write-Step 'AQU-337 PASSED'

  # 5. AQU-327: Switch Account A -> Account B (verify isolation + own draft) -> Account A (verify recovery)
  Write-Step 'AQU-327: switching Account A -> Account B -> Account A'
  Sign-InAccount -Email $qaAccountBEmail -WaitForRenewedExpiringSession
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  Wait-UiNode { $_.text -like "*$qaLakeName*" -or $_.'content-desc' -like "*$qaLakeName*" } 'observaciones cuenta B' 15 | Out-Null
  $draftsAccountBInitial = @(Get-ListedDraftLabels)
  if ($draftsAccountBInitial.Count -ne 0) {
    throw "AQU-327 fallo: Cuenta B vio borradores ajenos: $($draftsAccountBInitial -join ' | ')"
  }
  $report.screenshots += Save-DeviceScreenshot '06-aqu327-cuenta-b-aislada'

  # Save Account B's own draft with photo
  $noteNodeB = Find-UiNodeWithScroll {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno (cuenta B)' 4 -FromTop
  Set-EditTextValue $noteNodeB 'QA327-CUENTA-B'
  Capture-VirtualCameraPhoto
  Save-CurrentDraft
  $draftsAccountB = @(Get-ListedDraftLabels)
  if ($draftsAccountB.Count -ne 1 -or ($draftsAccountB[0] -notlike '*QA327-CUENTA-B*')) {
    throw "AQU-327 fallo: Cuenta B no guardó su propio borrador."
  }

  # Return to Account A and verify isolation + recovery
  Sign-InAccount -Email $qaAccountAEmail
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  Find-UiNodeWithScroll { $_.text -eq 'QA337-EDICION-RECONEXION' } 'borrador de cuenta A recuperado' 4 -FromTop | Out-Null
  $draftsAccountAReturn = @(Get-ListedDraftLabels)
  if ($draftsAccountAReturn.Count -ne 1 -or ($draftsAccountAReturn[0] -notlike '*QA337-EDICION-RECONEXION*')) {
    throw "AQU-327 fallo al volver a Cuenta A: $($draftsAccountAReturn -join ' | ')"
  }
  $report.screenshots += Save-DeviceScreenshot '07-aqu327-cuenta-a-recuperada'
  $report.checks['AQU-327'] = [ordered]@{
    status = 'passed'
    apk = 'v1-release'
    accountA = $qaAccountAEmail
    accountB = $qaAccountBEmail
    accountBInitialDraftCount = $draftsAccountBInitial.Count
    accountBCreatedOwnDraft = $true
    accountARecoveredOwnDraftCount = $draftsAccountAReturn.Count
  }
  Write-Step 'AQU-327 PASSED'

  # =========================================================================
  # PHASE B: Real In-Place APK Upgrade v1 -> v2 (AQU-350, AQU-351, AQU-349)
  # =========================================================================
  if ($ApkV2) {
    Write-Step 'Phase B (AQU-350 / AQU-351): upgrading APK v1 -> v2 via adb install -r in airplane mode'
    Set-AirplaneMode $true | Out-Null
    Invoke-Adb install -r $ApkV2 | Out-Null
    $installedV2 = Get-InstalledApkInfo
    $hostV2Sha = Get-FileSha256 $ApkV2
    if ($installedV2.sha256 -ne $hostV2Sha -or $installedV2.versionCode -le $report.apks['v1'].versionCode) {
      throw "AQU-350 fallo: APK v2 no coincide o versionCode no incrementó."
    }
    $report.apks['v2'] = $installedV2
    $report.apks['v2']['sourceCommit'] = $ApkSourceCommitV2
    $report.apks['v2']['sourceUrl'] = $ApkSourceUrlV2
    $report.apks['v2']['buildUrl'] = $ApkBuildUrlV2

    # Open in airplane mode after v1 -> v2 upgrade as Account A
    Open-QaDeepLink "lakes/$qaLakeId/observations"
    Find-UiNodeWithScroll { $_.text -eq 'Guardado local · Pendiente de envío' } 'estado pendiente tras upgrade v2' 4 -FromTop | Out-Null
    Find-UiNodeWithScroll { $_.text -eq 'QA337-EDICION-RECONEXION' } 'nota de cuenta A tras upgrade v2' 4 | Out-Null
    Find-UiNodeWithScroll { $_.text -like 'Latitud: -39.64*Longitud: -72.3*' } 'ubicación de cuenta A tras upgrade v2' 5 | Out-Null
    Find-UiNodeWithScroll {
      $_.text -eq 'Una fotografía seleccionada. Al reemplazarla conservamos la anterior si cancelas.'
    } 'fotografía de cuenta A tras upgrade v2' 5 | Out-Null
    $report.screenshots += Save-DeviceScreenshot '08-aqu350-upgrade-v2-recuperado-avion'

    # AQU-351: Repeat account switch isolation after upgrade (v2)
    Set-AirplaneMode $false | Out-Null
    Sign-InAccount -Email $qaAccountBEmail -WaitForRenewedExpiringSession
    Open-QaDeepLink "lakes/$qaLakeId/observations"
    Find-UiNodeWithScroll { $_.text -eq 'QA327-CUENTA-B' } 'borrador de cuenta B tras upgrade v2' 4 -FromTop | Out-Null
    $draftsBPostUpgrade = @(Get-ListedDraftLabels)
    if ($draftsBPostUpgrade.Count -ne 1 -or ($draftsBPostUpgrade[0] -notlike '*QA327-CUENTA-B*')) {
      throw "AQU-351 fallo: Cuenta B tras upgrade vio: $($draftsBPostUpgrade -join ' | ')"
    }
    Sign-InAccount -Email $qaAccountAEmail
    Open-QaDeepLink "lakes/$qaLakeId/observations"
    Find-UiNodeWithScroll { $_.text -eq 'QA337-EDICION-RECONEXION' } 'regreso a cuenta A tras upgrade v2' 4 -FromTop | Out-Null
    $draftsAPostUpgrade = @(Get-ListedDraftLabels)
    if ($draftsAPostUpgrade.Count -ne 1 -or ($draftsAPostUpgrade[0] -notlike '*QA337-EDICION-RECONEXION*')) {
      throw "AQU-351 fallo al regresar a Cuenta A tras upgrade: $($draftsAPostUpgrade -join ' | ')"
    }
    $report.screenshots += Save-DeviceScreenshot '09-aqu351-post-upgrade-aislamiento'
    Write-Step 'AQU-350 & AQU-351 PASSED'

    $report.checks['AQU-350'] = [ordered]@{
      status = 'passed'
      fromVersionCode = $report.apks['v1'].versionCode
      toVersionCode = $installedV2.versionCode
      upgradeMethod = 'adb install -r'
      verifiedOfflineAfterUpgrade = $true
      accountAPreserved = $true
      accountBPreserved = $true
    }
    $report.checks['AQU-351'] = [ordered]@{
      status = 'passed'
      apk = 'v2-release'
      accountBDraftCountPostUpgrade = $draftsBPostUpgrade.Count
      accountADraftCountPostUpgrade = $draftsAPostUpgrade.Count
      isolationVerifiedPostUpgrade = $true
    }
  } else {
    $report.checks['AQU-350'] = [ordered]@{ status = 'skipped_no_apk_v2' }
    $report.checks['AQU-351'] = [ordered]@{ status = 'skipped_no_apk_v2' }
  }

  # =========================================================================
  # PHASE C: Debuggable QA Inspection Build v3 (SQLite Audit + AQU-326)
  # =========================================================================
  if ($ApkV3Inspect) {
    Write-Step 'Phase C (SQLite audit + AQU-326): installing v3-inspect, auditing DB, deleting photo on disk & replacing'
    Invoke-Adb install -r $ApkV3Inspect | Out-Null
    $installedV3 = Get-InstalledApkInfo
    $hostV3Sha = Get-FileSha256 $ApkV3Inspect
    if ($installedV3.sha256 -ne $hostV3Sha -or -not $installedV3.debuggable) {
      throw "APK v3-inspect no coincide o no es debuggable."
    }
    $report.apks['v3Inspect'] = $installedV3
    $report.apks['v3Inspect']['sourceCommit'] = $ApkSourceCommitV3Inspect
    $report.apks['v3Inspect']['sourceUrl'] = $ApkSourceUrlV3Inspect
    $report.apks['v3Inspect']['buildUrl'] = $ApkBuildUrlV3Inspect

    # Audit SQLite DB + managed photo files preserved from v1 -> v2 -> v3
    $dbBefore = Pull-AndInspectSqliteDb 'before-aqu326'
    $photosBefore = @(Get-ManagedPhotoFiles)
    $rowA = $dbBefore.rows | Where-Object { $_.ownerId -eq $qaAccountAId } | Select-Object -First 1
    $rowB = $dbBefore.rows | Where-Object { $_.ownerId -eq $qaAccountBId } | Select-Object -First 1
    if ($dbBefore.userVersion -ne 2 -or $dbBefore.rowCount -ne 2 -or -not $rowA -or -not $rowB) {
      throw "Estado SQLite inesperado antes de AQU-326: $($dbBefore | ConvertTo-Json -Compress)"
    }
    if ($photosBefore.Count -ne 2) {
      throw "Se esperaban exactamente 2 fotos administradas en disco (sin huérfanos de AQU-328), observado: $($photosBefore.Count)"
    }
    $report.checks['sqliteAuditPostUpgrade'] = [ordered]@{
      status = 'passed'
      apk = 'v3-inspect (datos preservados desde v1->v2)'
      userVersion = $dbBefore.userVersion
      totalRows = $dbBefore.rowCount
      managedPhotoFilesOnDisk = $photosBefore.Count
      accountADraftUuid = $rowA.id
      accountBDraftUuid = $rowB.id
      orphanDeletedDraftFilesFound = 0
      photos = $photosBefore
    }

    # AQU-326: Physically delete Account A's managed photo file on Android disk
    $expectedRelA = if ($rowA.photoUri -match '(files/observation-photos-v1/.+)$') { $Matches[1] } else { '' }
    $photoAFile = $photosBefore | Where-Object { $_.relativePath -eq $expectedRelA } | Select-Object -First 1
    if (-not $photoAFile) {
      throw "No se encontró el archivo de foto administrada para el borrador $($rowA.id) (esperado: $expectedRelA)."
    }
    Invoke-AdbQuiet shell run-as $package rm -f $photoAFile.relativePath | Out-Null
    $goneRes = Invoke-AdbQuiet shell run-as $package ls $photoAFile.relativePath
    if ($goneRes.ExitCode -eq 0) {
      throw "No se pudo eliminar la foto administrada para simular AQU-326."
    }

    # Reopen app as Account A and verify missing photo UI warning + preserved fields + replacement
    Open-QaDeepLink "lakes/$qaLakeId/observations"
    Find-UiNodeWithScroll { $_.text -eq 'QA337-EDICION-RECONEXION' } 'nota conservada con foto faltante (AQU-326)' 4 -FromTop | Out-Null
    Find-UiNodeWithScroll { $_.text -like 'Latitud: -39.64*Longitud: -72.3*' } 'ubicación conservada con foto faltante (AQU-326)' 5 | Out-Null
    Find-UiNodeWithScroll {
      $_.text -eq 'La fotografía no está disponible para vista previa. Reemplázala antes de completar la observación.'
    } 'alerta de fotografía faltante (AQU-326)' 6 | Out-Null
    $finalizeBtn = Find-UiNodeWithScroll {
      $_.'content-desc' -eq 'Finalizar observación'
    } 'botón Finalizar observación deshabilitado' 4
    $finalizeDisabled = ($finalizeBtn.enabled -eq 'false' -or $finalizeBtn.clickable -eq 'false')
    $report.screenshots += Save-DeviceScreenshot '10-aqu326-foto-faltante-campos-conservados'

    # Replace photo via emulator virtual camera and save
    Capture-VirtualCameraPhoto -Replace
    Save-CurrentDraft
    $report.screenshots += Save-DeviceScreenshot '11-aqu326-foto-reemplazada-guardada'

    # Pull SQLite again and verify EXACT SAME UUID, preserved fields, and new managed photo on disk
    $dbAfter = Pull-AndInspectSqliteDb 'after-aqu326'
    $photosAfter = @(Get-ManagedPhotoFiles)
    $rowAAfter = $dbAfter.rows | Where-Object { $_.ownerId -eq $qaAccountAId } | Select-Object -First 1
    if (-not $rowAAfter -or $rowAAfter.id -ne $rowA.id) {
      throw "AQU-326 fallo: cambió el UUID (antes=$($rowA.id), después=$($rowAAfter.id))."
    }
    if ($rowAAfter.note -ne 'QA337-EDICION-RECONEXION' -or $rowAAfter.photoUri -eq $rowA.photoUri) {
      throw "AQU-326 fallo: nota o URI de foto tras reemplazo no coinciden con lo esperado."
    }
    $expectedRelAAfter = if ($rowAAfter.photoUri -match '(files/observation-photos-v1/.+)$') { $Matches[1] } else { '' }
    $newPhotoAFile = $photosAfter | Where-Object { $_.relativePath -eq $expectedRelAAfter } | Select-Object -First 1
    if (-not $newPhotoAFile -or $newPhotoAFile.sizeBytes -le 0) {
      throw "AQU-326 fallo: la foto reemplazada no existe o está vacía en disco (esperado: $expectedRelAAfter)."
    }
    Write-Step 'AQU-326 PASSED'

    $report.checks['AQU-326'] = [ordered]@{
      status = 'passed'
      apk = 'v3-inspect'
      draftUuidBefore = $rowA.id
      draftUuidAfter = $rowAAfter.id
      uuidPreserved = ($rowA.id -eq $rowAAfter.id)
      deletedRelativePath = $photoAFile.relativePath
      missingPhotoAlertShown = $true
      finalizeDisabledWhileMissing = $finalizeDisabled
      fieldsAndLocationPreserved = $true
      replacementRelativePath = $newPhotoAFile.relativePath
      replacementSizeBytes = $newPhotoAFile.sizeBytes
      replacementSha256 = $newPhotoAFile.sha256
    }
  } else {
    $report.checks['AQU-326'] = [ordered]@{
      status = 'skipped_requires_debuggable_apk'
      note = 'Pasa -ApkV3Inspect (debuggable=true) para permitir run-as en emulador user/release-keys.'
    }
  }

  # Overall regression summary for AQU-349 & AQU-352
  $corePassed = (
    $report.checks['AQU-315'].status -eq 'passed' -and
    $report.checks['AQU-316'].status -eq 'passed' -and
    $report.checks['AQU-325'].status -eq 'passed' -and
    $report.checks['AQU-326'].status -eq 'passed' -and
    $report.checks['AQU-327'].status -eq 'passed' -and
    $report.checks['AQU-328'].status -eq 'passed' -and
    $report.checks['AQU-337'].status -eq 'passed'
  )
  # Capture sanitized ADB logcat excerpt (errors/crashes check)
  $logcatFile = Join-Path $EvidenceDirAbs 'adb-logcat-filtered.log'
  $rawLogRes = Invoke-AdbQuiet logcat -d -v time ReactNativeJS:V AndroidRuntime:E ActivityManager:I '*:S'
  $logCaptureSucceeded = $rawLogRes.ExitCode -eq 0
  $sanitizedLog = $rawLogRes.Lines | Where-Object {
    $_ -notmatch 'Bearer\s+|access_token|refresh_token|password'
  }
  $captureError = if ($logCaptureSucceeded) { $null } else { $sanitizedLog -join ' ' }
  if ($captureError -and $captureError.Length -gt 500) {
    $captureError = $captureError.Substring(0, 500)
  }
  Write-Utf8Lf $logcatFile (($sanitizedLog -join "`n") + "`n")
  $fatalSummary = Get-FatalCrashSummary $sanitizedLog $package
  $report.adbLog = [ordered]@{
    file = 'adb-logcat-filtered.log'
    captureStatus = if ($logCaptureSucceeded) { 'captured' } else { 'failed' }
    captureExitCode = $rawLogRes.ExitCode
    captureError = $captureError
    lineCount = @($sanitizedLog).Count
    fatalCrashCountForPackage = $fatalSummary.appCount
    harnessOrSystemFatalCount = $fatalSummary.harnessOrSystemCount
    unattributedFatalCount = $fatalSummary.unattributedCount
    fatalIncidents = $fatalSummary.incidents
    sha256 = Get-FileSha256 $logcatFile
  }
  $report.checks['AQU-349'] = [ordered]@{
    status = Get-Aqu349Status $corePassed $rawLogRes.ExitCode $fatalSummary.appCount $fatalSummary.unattributedCount
    note = 'Aprobado solo si pasan las regresiones, ADB captura el log correctamente, no hay FATAL EXCEPTION de la app y no quedan incidentes sin atribución.'
    appFatalCount = $fatalSummary.appCount
    harnessOrSystemFatalCount = $fatalSummary.harnessOrSystemCount
    unattributedFatalCount = $fatalSummary.unattributedCount
  }

  $reportPath = Join-Path $EvidenceDirAbs 'native-android-qa-report.json'
  Write-Utf8Lf $reportPath ($report | ConvertTo-Json -Depth 8)

  $manifest = [ordered]@{
    generatedAtUtc = [DateTime]::UtcNow.ToString('o')
    runnerCommit = $report.runnerCommit
    apkSourceCommits = $report.apkSourceCommits
    apkSourceUrls = $report.apkSourceUrls
    apkBuildUrls = $report.apkBuildUrls
    device = $report.device
    apks = $report.apks
    artifacts = @(
      [ordered]@{
        name = 'native-android-qa-report.json'
        sizeBytes = (Get-Item $reportPath).Length
        sha256 = Get-FileSha256 $reportPath
      },
      [ordered]@{
        name = 'adb-logcat-filtered.log'
        sizeBytes = (Get-Item $logcatFile).Length
        sha256 = Get-FileSha256 $logcatFile
      }
    ) + @($report.screenshots | ForEach-Object {
      [ordered]@{
        name = $_.name
        sizeBytes = $_.sizeBytes
        sha256 = $_.sha256
      }
    })
  }
  $manifestPath = Join-Path $EvidenceDirAbs 'manifest.json'
  Write-Utf8Lf $manifestPath ($manifest | ConvertTo-Json -Depth 8)

  $report | ConvertTo-Json -Depth 8
} finally {
  if ($mockLocationEnabled) {
    foreach ($provider in @('fused', 'gps')) {
      Invoke-AdbQuiet shell cmd location providers remove-test-provider $provider | Out-Null
    }
  }
  if ($networkTouched) {
    Invoke-AdbQuiet shell cmd connectivity airplane-mode disable | Out-Null
    Invoke-AdbQuiet shell svc wifi enable | Out-Null
    Invoke-AdbQuiet shell svc data enable | Out-Null
  }
  Invoke-AdbQuiet shell rm -f $dumpPath | Out-Null
}
