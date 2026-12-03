param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [switch] $Session
)

$ErrorActionPreference = 'Stop'
$package = 'com.aquabloom.mobile.qa'
$dumpPath = '/sdcard/aquabloom-qa-' + [guid]::NewGuid().ToString('N') + '.xml'

function Invoke-DeviceShell {
  $output = & $Adb -s $Serial shell @args
  if ($LASTEXITCODE -ne 0) { throw "Falló ADB. Comprueba el dispositivo $Serial." }
  return $output
}

function Get-UiNodes {
  $dump = Invoke-DeviceShell uiautomator dump $dumpPath
  if ($dump -notmatch 'dumped to') { return @() }
  [xml] $xml = (Invoke-DeviceShell cat $dumpPath) -join ""
  return $xml.SelectNodes('//node')
}

function Wait-UiNode([scriptblock] $Match, [string] $Control = 'control esperado') {
  for ($attempt = 1; $attempt -le 6; $attempt++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  throw "No apareció en Android: $Control."
}

function Tap-UiNode($Node) {
  if ($Node.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw 'Android no entregó coordenadas del control.'
  }
  $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
  Invoke-DeviceShell input tap $x $y | Out-Null
}

function Open-PrivateProfile {
  $start = Invoke-DeviceShell am start -W -a android.intent.action.VIEW `
    -d 'aquabloom-qa:///profile' $package
  if ($start -notcontains 'Status: ok') { throw 'No se pudo abrir el perfil de QA.' }
}

function Wait-LoginField([string] $Label) {
  return Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $Label
  } $Label
}

function Wait-SignedOut {
  Wait-LoginField 'Correo electrónico' | Out-Null
  Wait-LoginField 'Contraseña' | Out-Null
  if (Get-UiNodes | Where-Object { $_.text -eq $qaEmail -or $_.'content-desc' -eq 'Cerrar sesión' }) {
    throw 'La pantalla de acceso todavía muestra información de la cuenta.'
  }
}

function Wait-SignedIn {
  Wait-UiNode { $_.text -eq $qaEmail } 'correo de la cuenta de QA' | Out-Null
  return Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Cerrar sesión'
  } 'Cerrar sesión'
}

function Get-AppProcessId {
  $processId = (Invoke-DeviceShell pidof $package) -join ''
  if ($processId -notmatch '^\d+$') { throw 'No se encontró un único proceso de QA.' }
  return $processId
}

function Restart-PrivateProfile {
  $previousProcessId = Get-AppProcessId
  Invoke-DeviceShell am force-stop $package | Out-Null
  Open-PrivateProfile
  if ((Get-AppProcessId) -eq $previousProcessId) {
    throw 'La reapertura no inició un nuevo proceso de Android.'
  }
}

function Test-SessionLifecycle {
  $qaEmail = 'franco@example.test'
  Open-PrivateProfile
  Wait-SignedOut

  Tap-UiNode (Wait-LoginField 'Correo electrónico')
  Invoke-DeviceShell input text $qaEmail | Out-Null
  Tap-UiNode (Wait-LoginField 'Contraseña')
  Invoke-DeviceShell input text 'fixture-password' | Out-Null
  # Con teclado físico el IME puede estar oculto. Atrás saldría del formulario.
  if ((Invoke-DeviceShell dumpsys input_method) -match 'mInputShown=true') {
    Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
  }
  Tap-UiNode (Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq 'Iniciar sesión'
  } 'Iniciar sesión')
  Wait-SignedIn | Out-Null

  Restart-PrivateProfile
  Tap-UiNode (Wait-SignedIn)
  Wait-SignedOut

  Restart-PrivateProfile
  Wait-SignedOut

  [ordered]@{
    issue = 'AQU-313'
    checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    androidApi = (Invoke-DeviceShell getprop ro.build.version.sdk) -join ''
    androidAbi = (Invoke-DeviceShell getprop ro.product.cpu.abi) -join ''
    package = $package
    provider = 'Supabase QA fixture / Expo SecureStore'
    checks = [ordered]@{
      privateProfileRequiresSignIn = 'passed'
      signInShowsFixtureAccount = 'passed'
      coldRestartRestoresSession = 'passed'
      signOutReturnsToLogin = 'passed'
      coldRestartAfterSignOutRequiresSignIn = 'passed'
    }
  } | ConvertTo-Json -Depth 4
}

if ((Invoke-DeviceShell pm path $package) -notmatch '^package:') {
  throw "Instala el APK de QA ($package) antes de ejecutar este smoke."
}

try {
  Invoke-DeviceShell am force-stop $package | Out-Null
  $start = Invoke-DeviceShell am start -W -n "$package/.MainActivity"
  if ($start -notcontains 'Status: ok') { throw 'El APK de QA no inició.' }
  Wait-UiNode { $_.text -like 'AquaBloom QA ·*' } 'aviso de datos sintéticos del APK de QA' |
    Out-Null

  if ($Session) {
    Test-SessionLifecycle
    return
  }

  $tabs = @(Get-UiNodes | Where-Object {
    $_.clickable -eq 'true' -and $_.'content-desc' -in @('Inicio', 'Catálogo', 'Mapa', 'Perfil')
  })
  $labels = @($tabs | ForEach-Object { $_.'content-desc' } | Sort-Object -Unique)
  if ($tabs.Count -ne 4 -or $labels.Count -ne 4) {
    throw 'El APK no expone las cuatro pestañas esperadas con sus nombres accesibles.'
  }
  'OK Android: arranque en frío del APK de QA y etiquetas de las cuatro pestañas.'

  Tap-UiNode ($tabs | Where-Object 'content-desc' -eq 'Catálogo')
  Wait-UiNode { $_.'content-desc' -eq 'Catálogo' -and $_.selected -eq 'true' } | Out-Null
  'OK Android: Catálogo queda seleccionado.'

  $result = Wait-UiNode {
    $_.'content-desc' -eq 'Reintentar' -or $_.text -eq 'Panguipulli (prueba QA)'
  }
  if ($result.'content-desc' -eq 'Reintentar') {
    Tap-UiNode $result
    Wait-UiNode { $_.text -eq 'Panguipulli (prueba QA)' } | Out-Null
  }
  'OK Android: el lago de QA aparece en el catálogo.'
} finally {
  Invoke-DeviceShell rm -f $dumpPath | Out-Null
}
