param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [switch] $Session,
  [switch] $ProductTabs,
  [switch] $RequireCatalogRetry
)

$ErrorActionPreference = 'Stop'
if ($Session -and $ProductTabs) {
  throw 'Ejecuta -Session y -ProductTabs por separado. Cada modo requiere su propio APK.'
}

if ($RequireCatalogRetry -and ($Session -or $ProductTabs)) {
  throw 'Usa -RequireCatalogRetry en el recorrido de catálogo del APK de QA.'
}

$package = if ($ProductTabs) { 'com.aquabloom.mobile' } else { 'com.aquabloom.mobile.qa' }
$dumpPath = '/sdcard/aquabloom-qa-' + [guid]::NewGuid().ToString('N') + '.xml'

function Invoke-DeviceShell {
  $output = & $Adb -s $Serial shell @args
  if ($LASTEXITCODE -ne 0) { throw "Falló ADB. Comprueba el dispositivo $Serial." }
  return $output
}

function Get-UiNodes {
  $dump = (& $Adb -s $Serial shell uiautomator dump $dumpPath 2>&1) -join "`n"
  if ($LASTEXITCODE -ne 0 -or $dump -notmatch 'dumped to:') {
    Write-Verbose "La jerarquía de Android todavía no está disponible: $dump"
    return
  }
  [xml] $xml = (Invoke-DeviceShell cat $dumpPath) -join ""
  return $xml.SelectNodes('//node')
}

function Wait-UiNode([scriptblock] $Match, [string] $Control = 'control esperado') {
  for ($attempt = 1; $attempt -le 6; $attempt++) {
    $nodes = Get-UiNodes
    if ($nodes | Where-Object { $_.'resource-id' -eq 'android:id/aerr_wait' }) {
      throw "Android mostró «La aplicación no responde» mientras se esperaba $Control."
    }
    $node = $nodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  $focus = Invoke-DeviceShell dumpsys window displays | Select-String 'mCurrentFocus' |
    Select-Object -First 1
  if ($focus -match 'Application Not Responding') {
    throw "Android bloqueó el recorrido mientras se esperaba $Control. $focus"
  }
  throw "No apareció en Android: $Control."
}

function Get-AndroidBounds([string] $Value) {
  if ($Value -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw "Android no entregó coordenadas válidas: $Value"
  }
  return @{
    Left = [int]$Matches[1]
    Top = [int]$Matches[2]
    Right = [int]$Matches[3]
    Bottom = [int]$Matches[4]
  }
}

function Tap-UiNode($Node) {
  $bounds = Get-AndroidBounds $Node.bounds
  $x = [int](($bounds.Left + $bounds.Right) / 2)
  $y = [int](($bounds.Top + $bounds.Bottom) / 2)
  Invoke-DeviceShell input tap $x $y | Out-Null
}

function Test-ProductTabBar {
  $mode = Invoke-DeviceShell settings get secure navigation_mode
  $navSource = Invoke-DeviceShell dumpsys window displays | Where-Object {
    $_ -match 'type=navigationBars frame=\[.*visible=true.*sideHint=BOTTOM'
  } | Select-Object -First 1
  if (-not $navSource) {
    throw 'Android no informó los límites de la barra de navegación inferior.'
  }
  $systemBar = Get-AndroidBounds $navSource
  $nodes = Get-UiNodes
  $tabs = @(
    @{ Label = 'Catálogo'; Screen = 'Buscar en el catálogo' }
    @{ Label = 'Mapa'; Screen = 'Selecciona un lago para ver su polígono' }
    @{ Label = 'Inicio'; Screen = 'Panel general' }
    @{ Label = 'Perfil'; Screen = 'Correo electrónico' }
  )
  $gaps = [ordered]@{}

  foreach ($tab in $tabs) {
    $button = $nodes | Where-Object {
      $_.package -eq $package -and $_.'content-desc' -eq $tab.Label -and
        $_.clickable -eq 'true'
    } | Select-Object -First 1
    if (-not $button) { throw "Falta la pestaña accesible $($tab.Label)." }
    $buttonBounds = Get-AndroidBounds $button.bounds
    $label = $button.SelectSingleNode(".//node[@text='$($tab.Label)']")
    if (-not $label) { throw "Falta la etiqueta visible $($tab.Label)." }
    $labelBounds = Get-AndroidBounds $label.bounds
    $gaps[$tab.Label] = $systemBar.Top - [Math]::Max($buttonBounds.Bottom, $labelBounds.Bottom)
    if ($gaps[$tab.Label] -lt 0) {
      throw "La pestaña $($tab.Label) se superpone a la barra de Android por $(-$gaps[$tab.Label]) px."
    }
  }

  foreach ($tab in $tabs) {
    $label = Wait-UiNode { $_.package -eq $package -and $_.text -eq $tab.Label } "etiqueta $($tab.Label)"
    Tap-UiNode $label
    Wait-UiNode {
      $_.package -eq $package -and ($_.text -eq $tab.Screen -or $_.'content-desc' -eq $tab.Screen)
    } $tab.Screen | Out-Null
  }

  $back = Wait-UiNode { $_.package -eq $package -and $_.'content-desc' -eq 'Volver atrás' } 'Volver atrás'
  Tap-UiNode $back
  Wait-UiNode { $_.package -eq $package -and $_.text -eq 'Panel general' } 'Panel general' |
    Out-Null
  [pscustomobject]@{
    fontScale = (Invoke-DeviceShell settings get system font_scale) -join ''
    navigationMode = $mode
    systemBarTopPx = $systemBar.Top
    tabGapPx = $gaps
    opened = @($tabs.Label)
    returnedFromLogin = $true
  } | ConvertTo-Json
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

if ((Invoke-DeviceShell getprop sys.boot_completed) -ne '1') {
  throw 'Espera a que Android termine de arrancar antes de ejecutar el smoke.'
}
if ((Invoke-DeviceShell pm path $package) -notmatch '^package:') {
  throw "Instala el APK correspondiente a $package antes de ejecutar este smoke."
}

try {
  Invoke-DeviceShell am force-stop $package | Out-Null
  $start = Invoke-DeviceShell am start -W -n "$package/.MainActivity"
  if ($start -notcontains 'Status: ok') { throw "El APK de $package no inició." }
  if ($ProductTabs) {
    Wait-UiNode { $_.package -eq $package -and $_.text -eq 'Panel general' } 'Panel general' |
      Out-Null
    Test-ProductTabBar
    return
  }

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
  if ($RequireCatalogRetry) {
    $initialProcess = Get-AppProcessId
  } else {
    'OK Android: arranque en frío del APK de QA y etiquetas de las cuatro pestañas.'
  }

  Tap-UiNode ($tabs | Where-Object 'content-desc' -eq 'Catálogo')
  Wait-UiNode { $_.'content-desc' -eq 'Catálogo' -and $_.selected -eq 'true' } | Out-Null
  if (-not $RequireCatalogRetry) {
    'OK Android: Catálogo queda seleccionado.'
  }

  $result = Wait-UiNode {
    $_.'content-desc' -eq 'Reintentar' -or $_.text -eq 'Panguipulli (prueba QA)'
  }
  $retryObserved = $result.'content-desc' -eq 'Reintentar'
  if ($RequireCatalogRetry -and -not $retryObserved) {
    throw 'El catálogo de QA mostró el lago sin pasar por el estado de error esperado.'
  }
  if ($retryObserved) {
    Tap-UiNode $result
    Wait-UiNode { $_.text -eq 'Panguipulli (prueba QA)' } | Out-Null
  }
  if ($RequireCatalogRetry) {
    $recoveredProcess = Get-AppProcessId
    if ($recoveredProcess -ne $initialProcess) {
      throw 'El catálogo de QA se recuperó en otro proceso.'
    }
    [ordered]@{
      issue = 'AQU-318'
      checkedAtUtc = [DateTime]::UtcNow.ToString('o')
      package = $package
      expectedProfile = 'android-qa'
      initialPid = $initialProcess
      recoveredPid = $recoveredProcess
      retryObserved = $retryObserved
      recoveredLake = 'Panguipulli (prueba QA)'
    } | ConvertTo-Json
    return
  }
  'OK Android: el lago de QA aparece en el catálogo.'
} finally {
  Invoke-DeviceShell rm -f $dumpPath | Out-Null
}
