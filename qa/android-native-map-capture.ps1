param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [ValidateSet('all', 'aqu-333', 'aqu-334', 'aqu-336')]
  [string] $Scenario = 'all',
  [string] $EvidenceDir = 'test-results/android-native-map-capture',
  [switch] $AllowNetworkToggle
)

$ErrorActionPreference = 'Stop'
$package = 'com.aquabloom.mobile.qa'
$qaEmail = 'franco@example.test'
$qaPassword = 'fixture-password'
$qaLakeId = '11111111-1111-4111-8111-111111111111'
$qaLakeName = 'Panguipulli (prueba QA)'
$dumpPath = '/sdcard/aquabloom-qa-native-' + [guid]::NewGuid().ToString('N') + '.xml'
$networkToggled = $false

function Invoke-Adb {
  $output = & $Adb -s $Serial @args
  if ($LASTEXITCODE -ne 0) {
    throw "Falló ADB ($($args -join ' ')). Comprueba el dispositivo $Serial."
  }
  return $output
}

function Invoke-DeviceShell {
  return Invoke-Adb shell @args
}

function Get-UiNodes {
  $dump = Invoke-DeviceShell uiautomator dump $dumpPath
  if ($dump -notmatch 'dumped to') { return @() }
  [xml] $xml = (Invoke-DeviceShell cat $dumpPath) -join ''
  return $xml.SelectNodes('//node')
}

function Wait-UiNode(
  [scriptblock] $Match,
  [string] $Control = 'control esperado',
  [int] $Attempts = 10
) {
  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  throw "No apareció en Android: $Control."
}

function Tap-UiNode($Node) {
  if ($Node.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw 'Android no entregó coordenadas válidas del control.'
  }
  $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
  Invoke-DeviceShell input tap $x $y | Out-Null
}

function Save-DeviceScreenshot([string] $Name) {
  New-Item -ItemType Directory -Force $EvidenceDir | Out-Null
  $remote = "/sdcard/aquabloom-$Name-" + [guid]::NewGuid().ToString('N') + '.png'
  $local = Join-Path $EvidenceDir "$Name.png"
  try {
    Invoke-DeviceShell screencap -p $remote | Out-Null
    Invoke-Adb pull $remote $local | Out-Null
  } finally {
    & $Adb -s $Serial shell rm -f $remote | Out-Null
  }
  return $local
}

function Set-DeviceNetwork([bool] $Enabled) {
  $state = if ($Enabled) { 'enable' } else { 'disable' }
  if (-not $Enabled) { $script:networkToggled = $true }
  Invoke-DeviceShell svc wifi $state | Out-Null
  Invoke-DeviceShell svc data $state | Out-Null
}

function Get-AppProcessId {
  $processId = ((Invoke-DeviceShell pidof $package) -join '').Trim()
  if ($processId -notmatch '^\d+$') {
    throw 'No se encontró un único proceso activo del APK de QA.'
  }
  return $processId
}

function Open-QaDeepLink([string] $Route) {
  $start = Invoke-DeviceShell am start -W -a android.intent.action.VIEW `
    -d "aquabloom-qa:///$Route" $package
  if ($start -notcontains 'Status: ok') {
    throw "No se pudo abrir la ruta de QA: $Route."
  }
}

function Ensure-QaSignedIn {
  Open-QaDeepLink 'profile'
  $match = Wait-UiNode {
    $_.text -eq $qaEmail -or
      ($_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Correo electrónico')
  } 'perfil autenticado o formulario de acceso'

  if ($match.text -eq $qaEmail) { return }

  Tap-UiNode $match
  Invoke-DeviceShell input text $qaEmail | Out-Null
  Tap-UiNode (Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Contraseña'
  } 'campo Contraseña')
  Invoke-DeviceShell input text $qaPassword | Out-Null
  if ((Invoke-DeviceShell dumpsys input_method) -match 'mInputShown=true') {
    Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
  }
  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Iniciar sesión'
  } 'botón Iniciar sesión')
  Wait-UiNode { $_.text -eq $qaEmail } 'correo de la cuenta sintética QA' | Out-Null
}

function Run-Aqu333CapturePosition {
  Ensure-QaSignedIn
  Invoke-DeviceShell pm grant $package android.permission.ACCESS_FINE_LOCATION | Out-Null
  Invoke-DeviceShell pm grant $package android.permission.ACCESS_COARSE_LOCATION | Out-Null
  & $Adb -s $Serial emu geo fix -72.33 -39.64 | Out-Null

  Open-QaDeepLink "lakes/$qaLakeId/observations"
  Wait-UiNode {
    $_.text -like "*$qaLakeName*" -or $_.'content-desc' -like "*$qaLakeName*"
  } 'lago Panguipulli QA en observaciones' | Out-Null

  $captureButton = Wait-UiNode {
    $_.clickable -eq 'true' -and
      ($_.'content-desc' -eq 'Capturar ubicación' -or $_.'content-desc' -eq 'Actualizar ubicación')
  } 'botón Capturar ubicación'
  Tap-UiNode $captureButton

  Wait-UiNode { $_.text -like 'Latitud: -39.64*Longitud: -72.33*' } `
    'coordenadas capturadas de Panguipulli' 15 | Out-Null
  Wait-UiNode {
    $_.text -eq 'Punto azul: posición capturada. Contorno turquesa: lago seleccionado.'
  } 'leyenda de posición capturada y polígono del lago' | Out-Null
  Wait-UiNode {
    $_.'content-desc' -eq 'Mapa de posición capturada y lago seleccionado'
  } 'contenedor del mapa de posición capturada' | Out-Null

  $shot = Save-DeviceScreenshot 'aqu-333-posicion-junto-al-lago'
  return [ordered]@{
    status = 'passed'
    coordinates = '-39.64, -72.33'
    legend = 'Punto azul: posición capturada. Contorno turquesa: lago seleccionado.'
    screenshot = $shot
  }
}

function Run-Aqu334MapRecovery {
  Invoke-DeviceShell am force-stop $package | Out-Null
  $start = Invoke-DeviceShell am start -W -n "$package/.MainActivity"
  if ($start -notcontains 'Status: ok') { throw 'El APK de QA no inició.' }
  Wait-UiNode { $_.text -like 'AquaBloom QA ·*' } 'banner del APK de QA' | Out-Null

  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Mapa'
  } 'pestaña Mapa')

  $lakeAction = Wait-UiNode {
    $_.'content-desc' -eq 'Reintentar' -or
      $_.'content-desc' -eq "Mostrar $qaLakeName en el mapa"
  } 'catálogo de lagos en Mapa'
  if ($lakeAction.'content-desc' -eq 'Reintentar') {
    Tap-UiNode $lakeAction
    $lakeAction = Wait-UiNode {
      $_.'content-desc' -eq "Mostrar $qaLakeName en el mapa"
    } "botón Mostrar $qaLakeName en el mapa" 12
  }
  Tap-UiNode $lakeAction

  Wait-UiNode {
    $_.'content-desc' -eq "Ver detalle de $qaLakeName"
  } 'ficha inferior del lago seleccionado' | Out-Null
  if (Get-UiNodes | Where-Object { $_.text -like '*no tiene un polígono válido*' }) {
    throw 'El APK instalado devolvió geometría vacía para Panguipulli QA. Compila un APK desde esta rama.'
  }

  $loadedShot = Save-DeviceScreenshot 'aqu-334-mapa-lago-seleccionado'
  if (-not $AllowNetworkToggle) {
    return [ordered]@{
      status = 'partial_network_toggle_not_enabled'
      lakeSelected = $true
      polygonAvailable = $true
      degradationTested = $false
      screenshot = $loadedShot
      note = 'Ejecuta con -AllowNetworkToggle para probar degradación sin red y recuperación del mapa.'
    }
  }

  Set-DeviceNetwork $false
  Start-Sleep -Seconds 2
  Invoke-DeviceShell am force-stop $package | Out-Null
  Invoke-DeviceShell am start -W -n "$package/.MainActivity" | Out-Null
  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Mapa'
  } 'pestaña Mapa sin red')
  Tap-UiNode (Wait-UiNode {
    $_.'content-desc' -eq "Mostrar $qaLakeName en el mapa"
  } 'lago desde caché sin red' 12)

  Wait-UiNode { $_.text -like 'No se pudo cargar el mapa*' } 'aviso de fallo del mapa' 15 | Out-Null
  Wait-UiNode { $_.'content-desc' -eq "Ver detalle de $qaLakeName" } `
    'lago seleccionado conservado durante fallo del mapa' | Out-Null
  $degradedShot = Save-DeviceScreenshot 'aqu-334-mapa-degradado-con-lago'

  Set-DeviceNetwork $true
  Start-Sleep -Seconds 3
  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Reintentar'
  } 'botón Reintentar del mapa')
  Start-Sleep -Seconds 3
  if (Get-UiNodes | Where-Object { $_.text -like 'No se pudo cargar el mapa*' }) {
    throw 'El aviso de fallo del mapa permaneció tras recuperar red y reintentar.'
  }
  Wait-UiNode { $_.'content-desc' -eq "Ver detalle de $qaLakeName" } `
    'lago seleccionado conservado tras recuperar el mapa' | Out-Null
  $recoveredShot = Save-DeviceScreenshot 'aqu-334-mapa-recuperado'

  return [ordered]@{
    status = 'passed'
    lakeSelected = $true
    polygonAvailable = $true
    degradationTested = $true
    screenshots = @($loadedShot, $degradedShot, $recoveredShot)
  }
}

function Run-Aqu336OfflineCaptureRecovery {
  if (-not $AllowNetworkToggle) {
    return [ordered]@{
      status = 'skipped_requires_network_toggle'
      note = 'Ejecuta con -AllowNetworkToggle para simular modo offline, reinicio en frío y recuperación (M3-13 / AQU-288).'
    }
  }

  Ensure-QaSignedIn
  $noteToken = 'QA336-OFFLINE-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmss')
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno' | Out-Null

  Set-DeviceNetwork $false
  Start-Sleep -Seconds 2

  Tap-UiNode (Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq 'Nota de terreno'
  } 'campo Nota de terreno offline')
  Invoke-DeviceShell input text $noteToken | Out-Null
  if ((Invoke-DeviceShell dumpsys input_method) -match 'mInputShown=true') {
    Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
  }

  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Guardar borrador local'
  } 'botón Guardar borrador local')
  Wait-UiNode { $_.text -eq 'Guardado local · Pendiente de envío' } `
    'confirmación de guardado local offline' 12 | Out-Null
  $savedShot = Save-DeviceScreenshot 'aqu-336-guardado-offline'

  $pidBefore = Get-AppProcessId
  Invoke-DeviceShell am force-stop $package | Out-Null
  Open-QaDeepLink "lakes/$qaLakeId/observations"
  $pidAfter = Get-AppProcessId
  if ($pidAfter -eq $pidBefore) {
    throw 'La reapertura no inició un proceso nuevo de Android.'
  }

  Wait-UiNode { $_.text -eq $noteToken } 'nota recuperada tras reinicio offline' 12 | Out-Null
  Wait-UiNode { $_.text -eq 'Guardado local · Pendiente de envío' } `
    'estado pendiente tras reinicio offline' | Out-Null
  $recoveredShot = Save-DeviceScreenshot 'aqu-336-recuperado-tras-reinicio'

  return [ordered]@{
    status = 'passed'
    noteToken = $noteToken
    pidBeforeRestart = $pidBefore
    pidAfterRestart = $pidAfter
    screenshots = @($savedShot, $recoveredShot)
    note = 'Para completar la foto real de cámara del emulador, sigue el protocolo interactivo de AQU-288 en qa/aqu-333-334-336-mapa-captura-nativa.md.'
  }
}

$pmPathLine = (Invoke-DeviceShell pm path $package) -join ''
if ($pmPathLine -notmatch '^package:(.+)$') {
  throw "Instala el APK de QA ($package) antes de ejecutar este recorrido."
}
$apkPath = $Matches[1].Trim()
$apkSha = ((Invoke-DeviceShell sha256sum $apkPath) -join '').Split(' ')[0].Trim()

try {
  $results = [ordered]@{}
  if ($Scenario -in @('all', 'aqu-333')) {
    $results['AQU-333'] = Run-Aqu333CapturePosition
  }
  if ($Scenario -in @('all', 'aqu-334')) {
    $results['AQU-334'] = Run-Aqu334MapRecovery
  }
  if ($Scenario -in @('all', 'aqu-336')) {
    $results['AQU-336'] = Run-Aqu336OfflineCaptureRecovery
  }

  [ordered]@{
    group = 'AQU-333 + AQU-334 + AQU-336'
    checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    androidApi = ((Invoke-DeviceShell getprop ro.build.version.sdk) -join '').Trim()
    androidAbi = ((Invoke-DeviceShell getprop ro.product.cpu.abi) -join '').Trim()
    package = $package
    apkSha256 = $apkSha
    allowNetworkToggle = [bool] $AllowNetworkToggle
    results = $results
  } | ConvertTo-Json -Depth 6
} finally {
  if ($networkToggled) {
    & $Adb -s $Serial shell svc wifi enable | Out-Null
    & $Adb -s $Serial shell svc data enable | Out-Null
  }
  & $Adb -s $Serial shell rm -f $dumpPath | Out-Null
}
