param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [switch] $ProductTabs
)

$ErrorActionPreference = 'Stop'
$package = if ($ProductTabs) { 'com.aquabloom.mobile' } else { 'com.aquabloom.mobile.qa' }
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

function Wait-UiNode([scriptblock] $Match) {
  for ($attempt = 1; $attempt -le 6; $attempt++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  throw 'No apareció el control esperado en Android.'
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
    $label = Wait-UiNode { $_.package -eq $package -and $_.text -eq $tab.Label }
    Tap-UiNode $label
    Wait-UiNode {
      $_.package -eq $package -and ($_.text -eq $tab.Screen -or $_.'content-desc' -eq $tab.Screen)
    } | Out-Null
  }

  $back = Wait-UiNode { $_.package -eq $package -and $_.'content-desc' -eq 'Volver atrás' }
  Tap-UiNode $back
  Wait-UiNode { $_.package -eq $package -and $_.text -eq 'Panel general' } | Out-Null
  [pscustomobject]@{
    navigationMode = $mode
    systemBarTopPx = $systemBar.Top
    tabGapPx = $gaps
    opened = @($tabs.Label)
    returnedFromLogin = $true
  } | ConvertTo-Json
}

if ((Invoke-DeviceShell pm path $package) -notmatch '^package:') {
  throw "Instala el APK correspondiente a $package antes de ejecutar este smoke."
}

try {
  Invoke-DeviceShell am force-stop $package | Out-Null
  $start = Invoke-DeviceShell am start -W -n "$package/.MainActivity"
  if ($start -notcontains 'Status: ok') { throw "El APK de $package no inició." }
  if ($ProductTabs) {
    Wait-UiNode { $_.package -eq $package -and $_.text -eq 'Panel general' } | Out-Null
    Test-ProductTabBar
    return
  }

  Wait-UiNode { $_.text -like 'AquaBloom QA ·*' } | Out-Null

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
