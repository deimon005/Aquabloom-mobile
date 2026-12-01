param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial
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

function Wait-UiNode([scriptblock] $Match) {
  for ($attempt = 1; $attempt -le 6; $attempt++) {
    $node = Get-UiNodes | Where-Object $Match | Select-Object -First 1
    if ($node) { return $node }
    Start-Sleep -Seconds 1
  }
  throw 'No apareció el control esperado en Android.'
}

function Tap-UiNode($Node) {
  if ($Node.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw 'Android no entregó coordenadas del control.'
  }
  $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
  Invoke-DeviceShell input tap $x $y | Out-Null
}

if ((Invoke-DeviceShell pm path $package) -notmatch '^package:') {
  throw "Instala el APK de QA ($package) antes de ejecutar este smoke."
}

try {
  Invoke-DeviceShell am force-stop $package | Out-Null
  $start = Invoke-DeviceShell am start -W -n "$package/.MainActivity"
  if ($start -notcontains 'Status: ok') { throw 'El APK de QA no inició.' }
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
