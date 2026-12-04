param(
  [Parameter(Mandatory)] [string] $Adb,
  [Parameter(Mandatory)] [string] $Serial,
  [Parameter(Mandatory)] [string] $ApkV1,
  [string] $ApkV2 = '',
  [int] $Port = 18080,
  [string] $Package = 'com.aquabloom.mobile',
  [string] $Scheme = 'aquabloom',
  [string] $EvidenceDir = 'docs/evidencias/scientific-cache-android-2026-12-04'
)

$ErrorActionPreference = 'Stop'

# Pure-ASCII Unicode string helpers so both Windows PowerShell 5.1 and pwsh 7 decode UI strings identically.
$uAacute = [char]0x00E1
$uEacute = [char]0x00E9
$uIacute = [char]0x00ED
$uOacute = [char]0x00F3
$uUacute = [char]0x00FA
$uNtilde = [char]0x00F1
$uSup3   = [char]0x00B3

$strEmail       = "Correo electr${uOacute}nico"
$strPassword    = "Contrase${uNtilde}a"
$strSignIn      = "Iniciar sesi${uOacute}n"
$strSignOut     = "Cerrar sesi${uOacute}n"
$strProfileOut  = "Inicia sesi${uOacute}n para ver tu perfil."
$strOffline     = "Sin conexi${uOacute}n"
$strOfflineData = "Sin conexi${uOacute}n. Mostrando datos guardados"
$strOfflineDate = "Sin conexi${uOacute}n. Mostrando datos guardados el "
$strUnit        = "mg/m${uSup3}"
$strPoint       = "Punto o estaci${uOacute}n: P-QA-A1"
$strCacheMiss   = 'No hay datos guardados vigentes'
$strErr401      = "Tu sesi${uOacute}n venci${uOacute}. Inicia sesi${uOacute}n nuevamente."
$strErr403      = "No tienes permiso para consultar estos datos cient${uIacute}ficos."

$lakeA = '11111111-1111-4111-8111-111111111111'
$lakeB = '22222222-2222-4222-8222-222222222222'
$estimateA1 = '55555555-5555-4555-8555-555555555501'
$accountAEmail = 'qa-account-a@example.test'
$accountBEmail = 'qa-account-b@example.test'
$fixturePassword = 'fixture-password'
$gatewayBase = "http://127.0.0.1:$Port"
$dumpPath = '/sdcard/aquabloom-sci-qa-' + [guid]::NewGuid().ToString('N') + '.xml'

New-Item -ItemType Directory -Force $EvidenceDir | Out-Null
$evidenceAbs = (Resolve-Path $EvidenceDir).Path
$screenshotsDir = Join-Path $evidenceAbs 'screenshots'
New-Item -ItemType Directory -Force $screenshotsDir | Out-Null

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-Utf8File([string] $Path, [string] $Content) {
  [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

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
    throw "ADB failed ($code): $($args -join ' ') -> $($output -join '; ')"
  }
  return @($output | ForEach-Object { "$_" })
}

function Invoke-DeviceShell {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $Adb -s $Serial shell @args 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prev
  }
  if ($code -ne 0) {
    throw "ADB shell failed ($code): $($args -join ' ') -> $($output -join '; ')"
  }
  return @($output | ForEach-Object { "$_" })
}

function Set-GatewayControl([hashtable] $Patch) {
  $body = $Patch | ConvertTo-Json -Compress
  return Invoke-RestMethod -Method Post -Uri "$gatewayBase/__qa/control" -ContentType 'application/json' -Body $body
}

function Get-GatewayState {
  return Invoke-RestMethod -Method Get -Uri "$gatewayBase/__qa/state"
}

function Get-UiNodes {
  $localXml = Join-Path ([System.IO.Path]::GetTempPath()) ("aquabloom-ui-" + [guid]::NewGuid().ToString('N') + ".xml")
  try {
    for ($try = 1; $try -le 3; $try++) {
      $prev = $ErrorActionPreference
      $ErrorActionPreference = 'Continue'
      try {
        $dump = (& $Adb -s $Serial shell uiautomator dump $dumpPath 2>&1 | ForEach-Object { "$_" }) -join "`n"
        $dumpCode = $LASTEXITCODE
      } finally {
        $ErrorActionPreference = $prev
      }
      if ($dumpCode -eq 0 -and $dump -match 'dumped to:') {
        $prev = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
          & $Adb -s $Serial pull $dumpPath $localXml 2>&1 | Out-Null
          $pullCode = $LASTEXITCODE
        } finally {
          $ErrorActionPreference = $prev
        }
        if ($pullCode -eq 0 -and (Test-Path $localXml)) {
          $rawXml = [System.IO.File]::ReadAllText($localXml, [System.Text.Encoding]::UTF8)
          if ($rawXml -and $rawXml.TrimStart().StartsWith('<')) {
            [xml] $xml = $rawXml
            return @($xml.SelectNodes('//node') | Where-Object { $_.package -eq $Package })
          }
        }
      }
      Start-Sleep -Milliseconds 700
    }
    return @()
  } finally {
    if (Test-Path $localXml) { Remove-Item -Force $localXml -ErrorAction SilentlyContinue }
  }
}

function Get-UiTexts($Nodes) {
  $items = New-Object System.Collections.Generic.List[string]
  foreach ($node in $Nodes) {
    if ($node.text) { $items.Add([string]$node.text) }
    if ($node.'content-desc') { $items.Add([string]$node.'content-desc') }
  }
  return @($items)
}

function Wait-UiNode([scriptblock] $Match, [string] $Description, [int] $TimeoutSeconds = 20) {
  $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
  $lastTexts = @()
  while ([DateTime]::UtcNow -lt $deadline) {
    $nodes = Get-UiNodes
    $found = $nodes | Where-Object $Match | Select-Object -First 1
    if ($found) { return $found }
    $lastTexts = Get-UiTexts $nodes
    Start-Sleep -Milliseconds 800
  }
  $preview = ($lastTexts | Select-Object -Unique | Select-Object -First 25) -join ' | '
  throw "Timeout waiting for Android UI element '$Description'. Visible texts: $preview"
}

function Wait-UiAbsent([scriptblock] $Match, [string] $Description, [int] $TimeoutSeconds = 15) {
  $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
  while ([DateTime]::UtcNow -lt $deadline) {
    $nodes = Get-UiNodes
    $found = $nodes | Where-Object $Match | Select-Object -First 1
    if (-not $found) { return }
    Start-Sleep -Milliseconds 700
  }
  throw "Element '$Description' remained visible in Android UI."
}

function Assert-UiAbsent([string[]] $Texts, [string] $ForbiddenSubstring, [string] $Context) {
  foreach ($t in $Texts) {
    if ($t -like "*$ForbiddenSubstring*") {
      throw "Forbidden text '$ForbiddenSubstring' was visible during $Context (matched '$t')."
    }
  }
}

function Get-AndroidBounds([string] $Value) {
  if ($Value -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
    throw "Invalid Android bounds: $Value"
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

function Save-Screenshot([string] $FileName) {
  $remote = "/sdcard/aquabloom-shot-$FileName"
  $local = Join-Path $screenshotsDir $FileName
  Invoke-DeviceShell screencap -p $remote | Out-Null
  Invoke-Adb pull $remote $local | Out-Null
  Invoke-DeviceShell rm -f $remote | Out-Null
  $hash = (Get-FileHash $local -Algorithm SHA256).Hash.ToLowerInvariant()
  return [pscustomobject][ordered]@{
    file = "screenshots/$FileName"
    sha256 = $hash
    bytes = (Get-Item $local).Length
  }
}

function Get-AppProcessId {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $raw = (& $Adb -s $Serial shell pidof $Package 2>&1 | ForEach-Object { "$_" }) -join ''
  } finally {
    $ErrorActionPreference = $prev
  }
  $trimmed = $raw.Trim()
  if ($trimmed -notmatch '^\d+$') {
    throw "Expected single PID for $Package, got: '$trimmed'"
  }
  return $trimmed
}

function Get-InstalledVersionCode {
  $dump = Invoke-DeviceShell dumpsys package $Package
  $line = $dump | Select-String -Pattern 'versionCode=(\d+)' | Select-Object -First 1
  if (-not $line) { throw "Could not read versionCode for $Package" }
  if ($line.Line -match 'versionCode=(\d+)') { return [int]$Matches[1] }
  throw "Could not parse versionCode from $($line.Line)"
}

function Open-DeepLink([string] $PathAndQuery) {
  $uri = "${Scheme}://${PathAndQuery}"
  $start = Invoke-DeviceShell am start -W -a android.intent.action.VIEW -d $uri $Package
  if ($start -notcontains 'Status: ok') {
    throw "Failed to open deep link ${uri}: $($start -join '; ')"
  }
}

function Set-DeviceNetwork([bool] $Online) {
  if ($Online) {
    try { Invoke-Adb reverse "tcp:$Port" "tcp:$Port" | Out-Null } catch {}
    try { Invoke-DeviceShell cmd connectivity airplane-mode disable | Out-Null } catch {}
    Invoke-DeviceShell svc wifi enable | Out-Null
    Invoke-DeviceShell svc data enable | Out-Null
  } else {
    try { Invoke-Adb reverse --remove "tcp:$Port" | Out-Null } catch {}
    try { Invoke-DeviceShell cmd connectivity airplane-mode enable | Out-Null } catch {}
    Invoke-DeviceShell svc wifi disable | Out-Null
    Invoke-DeviceShell svc data disable | Out-Null
  }
}

function Sign-In([string] $Email, [string] $Password) {
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    $emailField = Wait-UiNode {
      $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $strEmail
    } 'Email input' 20
    Tap-UiNode $emailField
    Start-Sleep -Milliseconds 600
    $currentText = [string]$emailField.text
    if ($attempt -gt 1 -or ($currentText -and $currentText -ne $strEmail)) {
      Invoke-DeviceShell input keyevent KEYCODE_MOVE_END | Out-Null
      $delCount = [Math]::Max(32, $currentText.Length + 6)
      $delKeys = @('KEYCODE_DEL') * $delCount
      Invoke-DeviceShell input keyevent @delKeys | Out-Null
      Start-Sleep -Milliseconds 300
    }
    Invoke-DeviceShell input text $Email | Out-Null
    Start-Sleep -Milliseconds 600
    $checkField = Get-UiNodes | Where-Object {
      $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $strEmail
    } | Select-Object -First 1
    if ($checkField -and $checkField.text -eq $Email) { break }
  }

  if ((Invoke-DeviceShell dumpsys input_method) -match 'mInputShown=true') {
    Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
    Start-Sleep -Milliseconds 500
  }

  $passField = Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $strPassword
  } 'Password input' 15
  Tap-UiNode $passField
  Start-Sleep -Milliseconds 600
  Invoke-DeviceShell input text $Password | Out-Null
  Start-Sleep -Milliseconds 500

  $submitBtn = Get-UiNodes | Where-Object {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq $strSignIn
  } | Select-Object -First 1
  if (-not $submitBtn) {
    if ((Invoke-DeviceShell dumpsys input_method) -match 'mInputShown=true') {
      Invoke-DeviceShell input keyevent KEYCODE_BACK | Out-Null
      Start-Sleep -Milliseconds 400
    }
    $submitBtn = Wait-UiNode {
      $_.clickable -eq 'true' -and $_.'content-desc' -eq $strSignIn
    } 'Sign-in button' 15
  }
  Tap-UiNode $submitBtn
}

function Sign-Out {
  Open-DeepLink '/profile'
  $signOutBtn = Wait-UiNode {
    $_.clickable -eq 'true' -and $_.'content-desc' -eq $strSignOut
  } 'Sign-out button' 20
  Tap-UiNode $signOutBtn
  Wait-UiNode {
    ($_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $strEmail) -or
      $_.text -eq $strProfileOut -or
      $_.text -eq 'Conecta con tus lagos'
  } 'Signed-out login/profile view' 20 | Out-Null
}

function Count-EstimateRequests {
  $st = Get-GatewayState
  return @($st.requestLog | Where-Object { $_.path -like '/api/v1/lakes/*/estimates*' }).Count
}

$screenshots = New-Object System.Collections.Generic.List[object]
$checks = [ordered]@{}

$apkV1Hash = (Get-FileHash $ApkV1 -Algorithm SHA256).Hash.ToLowerInvariant()
$apkV2Hash = if ($ApkV2) { (Get-FileHash $ApkV2 -Algorithm SHA256).Hash.ToLowerInvariant() } else { $null }

try {
  $gwCheck = Get-GatewayState
  if (-not $gwCheck.syntheticFixture) {
    throw 'Local synthetic gateway fixture did not respond at /__qa/state.'
  }

  Set-DeviceNetwork $true
  Invoke-Adb reverse "tcp:$Port" "tcp:$Port" | Out-Null
  Invoke-DeviceShell logcat -c | Out-Null

  # Clean install APK v1 so no prior data/signature conflicts remain.
  $existing = & $Adb -s $Serial shell pm list packages $Package
  if (($existing -join '') -match [regex]::Escape("package:$Package")) {
    Invoke-Adb uninstall $Package | Out-Null
  }
  Invoke-Adb install $ApkV1 | Out-Null
  $v1Code = Get-InstalledVersionCode

  # Reset synthetic gateway state
  Set-GatewayControl @{
    accountALakeAValue = 12.4
    accountALakeASatelliteValue = 18.9
    accountALakeBValue = 9.1
    accountBLakeAValue = 7.5
    loginExpiresInA = 3600
    rejectRefreshForA = $false
    forcedEstimatesStatus = $null
    forcedEstimatesOnce = $true
    resetLog = $true
  } | Out-Null

  # =========================================================================
  # SCENARIO 1: AQU-338 Seed + Cold Restart Persistence + APK Upgrade v1->v2
  # =========================================================================
  Open-DeepLink "/lakes/$lakeA/estimates"
  Sign-In $accountAEmail $fixturePassword

  $val12 = "Valor: 12.4 $strUnit"
  Wait-UiNode { $_.text -eq $val12 } 'Online seed 12.4' 25 | Out-Null
  Wait-UiNode { $_.text -eq $strPoint } 'Point P-QA-A1' 10 | Out-Null
  $seedTexts = Get-UiTexts (Get-UiNodes)
  Assert-UiAbsent $seedTexts $strOfflineData 'online seed'
  $screenshots.Add((Save-Screenshot '01-online-seed-account-a-lake-a.png'))
  $pidBeforeRestart = Get-AppProcessId
  $checks['aqu338_onlineSeedAccountALakeA'] = [ordered]@{
    status = 'passed'
    observedValue = $val12
    pid = $pidBeforeRestart
    versionCode = $v1Code
  }

  # Go offline and verify NetInfo offline banner appears
  Set-DeviceNetwork $false
  Wait-UiNode { $_.text -eq $strOffline } 'ConnectivityBanner offline' 25 | Out-Null
  $reqCountBeforeColdRestart = Count-EstimateRequests

  # Cold restart offline (am force-stop -> new PID)
  Invoke-DeviceShell am force-stop $Package | Out-Null
  Start-Sleep -Seconds 1
  Open-DeepLink "/lakes/$lakeA/estimates"
  Wait-UiNode { $_.text -eq $val12 } '12.4 after cold restart offline' 25 | Out-Null
  $offlineNoticeCold = Wait-UiNode { $_.text -like "${strOfflineDate}*" } 'OfflineNotice dated after cold restart' 15
  $pidAfterRestart = Get-AppProcessId
  if ($pidAfterRestart -eq $pidBeforeRestart) {
    throw "Cold restart did not spawn a new Android process (PID remained $pidAfterRestart)."
  }
  $reqCountAfterColdRestart = Count-EstimateRequests
  if ($reqCountAfterColdRestart -ne $reqCountBeforeColdRestart) {
    throw "Expected 0 estimate requests during offline cold restart, saw $($reqCountAfterColdRestart - $reqCountBeforeColdRestart)."
  }
  $screenshots.Add((Save-Screenshot '02-offline-cold-restart-persisted.png'))
  $checks['aqu338_coldRestartOfflinePersistence'] = [ordered]@{
    status = 'passed'
    previousPid = $pidBeforeRestart
    newPid = $pidAfterRestart
    offlineNoticeText = [string]$offlineNoticeCold.text
    networkEstimateRequestsDuringOffline = ($reqCountAfterColdRestart - $reqCountBeforeColdRestart)
  }

  # APK Upgrade persistence (v1 -> v2 via adb install -r while still offline)
  $v2Code = $null
  if ($ApkV2) {
    $reqCountBeforeUpgrade = Count-EstimateRequests
    Invoke-Adb install -r $ApkV2 | Out-Null
    $v2Code = Get-InstalledVersionCode
    if ($v2Code -le $v1Code) {
      throw "Expected upgraded versionCode > $v1Code, got $v2Code."
    }
    Open-DeepLink "/lakes/$lakeA/estimates"
    Wait-UiNode { $_.text -eq $val12 } '12.4 after APK upgrade offline' 25 | Out-Null
    $offlineNoticeUpgrade = Wait-UiNode { $_.text -like "${strOfflineDate}*" } 'OfflineNotice dated after APK upgrade' 15
    $pidAfterUpgrade = Get-AppProcessId
    $reqCountAfterUpgrade = Count-EstimateRequests
    if ($reqCountAfterUpgrade -ne $reqCountBeforeUpgrade) {
      throw 'Expected 0 estimate requests during offline post-upgrade open.'
    }
    $screenshots.Add((Save-Screenshot '03-offline-after-apk-upgrade-v2.png'))
    $checks['aqu338_apkUpgradeOfflinePersistence'] = [ordered]@{
      status = 'passed'
      fromVersionCode = $v1Code
      toVersionCode = $v2Code
      pid = $pidAfterUpgrade
      offlineNoticeText = [string]$offlineNoticeUpgrade.text
      networkEstimateRequestsDuringOffline = ($reqCountAfterUpgrade - $reqCountBeforeUpgrade)
    }
  } else {
    $checks['aqu338_apkUpgradeOfflinePersistence'] = [ordered]@{
      status = 'skipped'
      reason = 'ApkV2 not provided'
    }
  }

  # =========================================================================
  # SCENARIO 2: AQU-338 Lake Isolation & Satellite Scope Isolation (Offline)
  # =========================================================================
  Open-DeepLink "/lakes/$lakeB/estimates"
  Wait-UiNode { $_.text -like "${strCacheMiss}*" } 'Offline cache miss for Lake B' 20 | Out-Null
  $lakeBTexts = Get-UiTexts (Get-UiNodes)
  Assert-UiAbsent $lakeBTexts "12.4 $strUnit" 'Lake B offline isolation'
  $screenshots.Add((Save-Screenshot '04-offline-lake-b-isolation-miss.png'))
  $checks['aqu338_lakeIsolationOffline'] = [ordered]@{
    status = 'passed'
    cachedLake = $lakeA
    queriedLake = $lakeB
    result = 'cache_miss_no_cross_lake_leak'
  }

  Open-DeepLink "/lakes/$lakeA/estimates?include_satellite=1"
  Wait-UiNode { $_.text -like "${strCacheMiss}*" } 'Offline cache miss for satellite scope' 20 | Out-Null
  $satTexts = Get-UiTexts (Get-UiNodes)
  Assert-UiAbsent $satTexts "12.4 $strUnit" 'Satellite scope offline isolation'
  $screenshots.Add((Save-Screenshot '05-offline-satellite-scope-isolation-miss.png'))
  $checks['aqu338_satelliteScopeIsolationOffline'] = [ordered]@{
    status = 'passed'
    cachedScope = 'historical'
    queriedScope = 'satellite'
    result = 'cache_miss_no_cross_scope_leak'
  }

  # =========================================================================
  # SCENARIO 3: AQU-339 Offline Timestamp + Automatic Reconnect Reload
  # =========================================================================
  $excludeSatBtn = Wait-UiNode {
    $_.'content-desc' -eq 'Excluir estimaciones satelitales' -or $_.text -eq 'Excluir estimaciones satelitales'
  } 'Toggle Excluir estimaciones satelitales' 15
  Tap-UiNode $excludeSatBtn
  Wait-UiNode { $_.text -eq $val12 } '12.4 before reconnect' 20 | Out-Null
  $offlineNoticeList = Wait-UiNode { $_.text -like "${strOfflineDate}*" } 'OfflineNotice on list before reconnect' 15

  Set-GatewayControl @{ accountALakeAValue = 24.8 } | Out-Null
  $reqBeforeReconnectList = Count-EstimateRequests
  Set-DeviceNetwork $true
  $val24 = "Valor: 24.8 $strUnit"
  Wait-UiNode { $_.text -eq $val24 } 'Auto-reloaded 24.8 on reconnect' 35 | Out-Null
  Wait-UiAbsent { $_.text -like "${strOfflineData}*" } 'OfflineNotice cleared on reconnect' 15
  $reqAfterReconnectList = Count-EstimateRequests
  if ($reqAfterReconnectList -le $reqBeforeReconnectList) {
    throw 'Expected automatic network estimate request upon reconnect in list screen.'
  }
  $screenshots.Add((Save-Screenshot '06-reconnect-auto-reload-list.png'))
  $checks['aqu339_offlineDateAndReconnectReloadList'] = [ordered]@{
    status = 'passed'
    offlineNoticeBeforeReconnect = [string]$offlineNoticeList.text
    valueBeforeReconnect = $val12
    valueAfterAutoReconnect = $val24
    estimateRequestsOnReconnect = ($reqAfterReconnectList - $reqBeforeReconnectList)
  }

  # Detail screen offline dated snapshot -> auto-reload on reconnect
  Set-DeviceNetwork $false
  Wait-UiNode { $_.text -eq $strOffline } 'ConnectivityBanner offline before detail' 25 | Out-Null
  Open-DeepLink "/lakes/$lakeA/estimates/$estimateA1"
  Wait-UiNode { $_.text -eq 'Valor: 24.8' } 'Offline detail Valor: 24.8' 20 | Out-Null
  $offlineNoticeDetail = Wait-UiNode { $_.text -like "${strOfflineDate}*" } 'OfflineNotice on detail' 15
  $screenshots.Add((Save-Screenshot '07-offline-detail-dated.png'))

  Set-GatewayControl @{ accountALakeAValue = 31.6 } | Out-Null
  $reqBeforeReconnectDetail = Count-EstimateRequests
  Set-DeviceNetwork $true
  Wait-UiNode { $_.text -eq 'Valor: 31.6' } 'Auto-reloaded detail Valor: 31.6 on reconnect' 35 | Out-Null
  Wait-UiAbsent { $_.text -like "${strOfflineData}*" } 'OfflineNotice cleared on detail reconnect' 15
  $reqAfterReconnectDetail = Count-EstimateRequests
  $screenshots.Add((Save-Screenshot '08-reconnect-auto-reload-detail.png'))
  $checks['aqu339_offlineDateAndReconnectReloadDetail'] = [ordered]@{
    status = 'passed'
    offlineNoticeBeforeReconnect = [string]$offlineNoticeDetail.text
    valueBeforeReconnect = 'Valor: 24.8'
    valueAfterAutoReconnect = 'Valor: 31.6'
    estimateRequestsOnReconnect = ($reqAfterReconnectDetail - $reqBeforeReconnectDetail)
  }

  # =========================================================================
  # SCENARIO 4: AQU-338 Explicit Logout Purge + Cross-Account Isolation
  # =========================================================================
  Sign-Out
  Set-GatewayControl @{
    accountALakeAValue = 12.4
    loginExpiresInA = 12
    rejectRefreshForA = $false
  } | Out-Null
  Invoke-DeviceShell am force-stop $Package | Out-Null
  Start-Sleep -Seconds 1
  Open-DeepLink "/lakes/$lakeA/estimates"
  Sign-In $accountAEmail $fixturePassword
  Wait-UiNode { $_.text -eq $val12 } 'Account A short-TTL seed 12.4' 25 | Out-Null

  # Expire Account A refresh (401) -> clearLocalSession WITHOUT explicit sign-out purge.
  Set-GatewayControl @{ rejectRefreshForA = $true } | Out-Null
  Start-Sleep -Seconds 13
  Invoke-DeviceShell am force-stop $Package | Out-Null
  Start-Sleep -Seconds 1
  Open-DeepLink "/lakes/$lakeA/estimates"
  Wait-UiNode {
    $_.class -eq 'android.widget.EditText' -and $_.'content-desc' -eq $strEmail
  } 'Login screen after Account A refresh 401' 25 | Out-Null

  # Sign in Account B on /profile so Account B does not query Lake A while online yet.
  Invoke-DeviceShell am force-stop $Package | Out-Null
  Start-Sleep -Seconds 1
  Open-DeepLink '/profile'
  Sign-In $accountBEmail $fixturePassword
  Wait-UiNode { $_.text -eq $accountBEmail } 'Profile signed in as Account B' 25 | Out-Null

  # Go offline as Account B and open Lake A -> Account A's SQLite row MUST NOT be readable.
  Set-DeviceNetwork $false
  Wait-UiNode { $_.text -eq $strOffline } 'ConnectivityBanner offline for Account B isolation' 25 | Out-Null
  Open-DeepLink "/lakes/$lakeA/estimates"
  Wait-UiNode { $_.text -like "${strCacheMiss}*" } 'Account B offline cache miss for Lake A' 20 | Out-Null
  $acctBOfflineTexts = Get-UiTexts (Get-UiNodes)
  Assert-UiAbsent $acctBOfflineTexts "12.4 $strUnit" 'Account B cross-account offline isolation'
  Assert-UiAbsent $acctBOfflineTexts 'P-QA-A1' 'Account B cross-account point isolation'
  $screenshots.Add((Save-Screenshot '09-offline-account-b-isolation-miss.png'))

  # Reconnect as Account B -> loads Account B's own value (7.5 mg/m3)
  Set-DeviceNetwork $true
  $valB = "Valor: 7.5 $strUnit"
  Wait-UiNode { $_.text -eq $valB } 'Account B own value 7.5' 35 | Out-Null
  $screenshots.Add((Save-Screenshot '10-online-account-b-own-value.png'))

  # Explicit sign-out as Account B purges SQLite cache across scopes
  Sign-Out
  Set-GatewayControl @{
    loginExpiresInA = 3600
    rejectRefreshForA = $false
  } | Out-Null
  Sign-In $accountAEmail $fixturePassword
  Wait-UiNode { $_.text -eq $accountAEmail -or $_.text -eq 'Panel general' } 'Signed in as Account A post-purge' 25 | Out-Null
  Open-DeepLink '/profile'
  Wait-UiNode { $_.text -eq $accountAEmail } 'Profile signed in as Account A post-purge' 25 | Out-Null
  Set-DeviceNetwork $false
  Wait-UiNode { $_.text -eq $strOffline } 'ConnectivityBanner offline post-logout purge' 25 | Out-Null
  Open-DeepLink "/lakes/$lakeA/estimates"
  Wait-UiNode { $_.text -like "${strCacheMiss}*" } 'Cache empty after explicit logout purge' 20 | Out-Null
  $purgeTexts = Get-UiTexts (Get-UiNodes)
  Assert-UiAbsent $purgeTexts "12.4 $strUnit" 'Post explicit logout purge (Account A)'
  Assert-UiAbsent $purgeTexts "7.5 $strUnit" 'Post explicit logout purge (Account B)'
  $checks['aqu338_accountIsolationAndExplicitLogoutPurge'] = [ordered]@{
    status = 'passed'
    accountACachedBeforeSessionExpiry = $val12
    accountBBlockedFromAccountACacheOffline = $true
    accountBLoadedOwnValueOnline = $valB
    explicitSignOutPurgedPersistentCache = $true
  }

  # =========================================================================
  # SCENARIO 5: AQU-340 Injected HTTP 403 and HTTP 401 Discard & Eviction
  # =========================================================================
  Set-DeviceNetwork $true
  Wait-UiAbsent { $_.text -eq $strOffline } 'Online restored before Scenario 5' 25
  foreach ($statusCode in @(403, 401)) {
    $expectedMsg = if ($statusCode -eq 403) { $strErr403 } else { $strErr401 }
    $seedVal = if ($statusCode -eq 403) { 41.2 } else { 52.7 }
    $seedLabel = "Valor: $seedVal $strUnit"

    Set-GatewayControl @{
      accountALakeAValue = $seedVal
      forcedEstimatesStatus = $null
    } | Out-Null
    Invoke-DeviceShell am force-stop $Package | Out-Null
    Start-Sleep -Seconds 1
    Open-DeepLink "/lakes/$lakeA/estimates"
    Wait-UiNode { $_.text -eq $seedLabel } "Seed $seedVal before HTTP $statusCode" 25 | Out-Null

    Set-GatewayControl @{
      forcedEstimatesStatus = $statusCode
      forcedEstimatesOnce = $false
    } | Out-Null
    Set-DeviceNetwork $false
    Wait-UiNode { $_.text -eq $strOffline } "Offline before injected HTTP $statusCode" 25 | Out-Null
    Set-DeviceNetwork $true

    Wait-UiNode { $_.text -eq $expectedMsg } "Expected error message for HTTP $statusCode" 35 | Out-Null
    $errNodes = Get-UiNodes
    $errTexts = Get-UiTexts $errNodes
    Assert-UiAbsent $errTexts "$seedVal $strUnit" "HTTP $statusCode discard"
    Assert-UiAbsent $errTexts 'private SQL detail' "HTTP $statusCode no backend leak"
    Assert-UiAbsent $errTexts $strOfflineData "HTTP $statusCode no offline notice"
    Assert-UiAbsent $errTexts 'Reintentar' "HTTP $statusCode no retry button"
    $shotNum = if ($statusCode -eq 403) { '11' } else { '13' }
    $screenshots.Add((Save-Screenshot "$shotNum-injected-$statusCode-discarded.png"))

    Set-DeviceNetwork $false
    Wait-UiNode { $_.text -eq $strOffline } "Offline after HTTP $statusCode" 25 | Out-Null
    Invoke-DeviceShell am force-stop $Package | Out-Null
    Start-Sleep -Seconds 1
    Open-DeepLink "/lakes/$lakeA/estimates"
    Wait-UiNode { $_.text -like "${strCacheMiss}*" } "Offline list miss after HTTP $statusCode" 25 | Out-Null
    $postListTexts = Get-UiTexts (Get-UiNodes)
    Assert-UiAbsent $postListTexts "$seedVal $strUnit" "Offline list post-$statusCode eviction"
    $shotNum2 = if ($statusCode -eq 403) { '12' } else { '14' }
    $screenshots.Add((Save-Screenshot "$shotNum2-offline-after-$statusCode-evicted.png"))

    Open-DeepLink "/lakes/$lakeA/estimates/$estimateA1"
    Wait-UiNode { $_.text -like "${strCacheMiss}*" } "Offline detail miss after HTTP $statusCode" 25 | Out-Null
    $postDetailTexts = Get-UiTexts (Get-UiNodes)
    Assert-UiAbsent $postDetailTexts "Valor: $seedVal" "Offline detail post-$statusCode eviction"

    Set-DeviceNetwork $true
    Wait-UiAbsent { $_.text -eq $strOffline } "Online restored after HTTP $statusCode" 25
    $checks["aqu340_injectedHttp${statusCode}DiscardAndEviction"] = [ordered]@{
      status = 'passed'
      httpStatus = $statusCode
      seededValue = $seedLabel
      displayedError = $expectedMsg
      hiddenPreviousValue = $true
      hiddenPrivateBackendDetail = $true
      hiddenOfflineNotice = $true
      hiddenRetryButton = $true
      evictedOfflineList = $true
      evictedOfflineDetail = $true
    }
  }

  # Clean sign-out at end of run
  Sign-Out

  # Capture sanitized ADB logcat excerpt
  $rawLogcat = Invoke-DeviceShell logcat -d -v time
  $filteredLogcat = @(
    $rawLogcat | Where-Object {
      $_ -match 'ReactNativeJS|com\.aquabloom\.mobile|ExpoSQLite|NetInfo|ActivityTaskManager.*com\.aquabloom\.mobile'
    } | ForEach-Object {
      $_ -replace 'Bearer\s+\S+', 'Bearer [REDACTED]' `
         -replace 'fixture-password', '[REDACTED]' `
         -replace 'qa-synth-(access|refresh)-[a-z0-9-]+', '[REDACTED-QA-TOKEN]'
    } | Select-Object -Last 250
  )
  $logcatFile = Join-Path $evidenceAbs 'adb-logcat-sanitized.log'
  Write-Utf8File $logcatFile (($filteredLogcat -join "`n") + "`n")
  $logcatHash = (Get-FileHash $logcatFile -Algorithm SHA256).Hash.ToLowerInvariant()

  $finalGateway = Get-GatewayState
  $result = [pscustomobject][ordered]@{
    issues = @('AQU-338', 'AQU-339', 'AQU-340')
    checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    executionType = 'native-android-apk-synthetic-gateway'
    syntheticFixture = $true
    realGatewayValidated = $false
    device = [pscustomobject][ordered]@{
      serial = $Serial
      androidSdk = (Invoke-DeviceShell getprop ro.build.version.sdk) -join ''
      androidRelease = (Invoke-DeviceShell getprop ro.build.version.release) -join ''
      androidAbi = (Invoke-DeviceShell getprop ro.product.cpu.abi) -join ''
      model = (Invoke-DeviceShell getprop ro.product.model) -join ''
    }
    apk = [pscustomobject][ordered]@{
      package = $Package
      v1VersionCode = $v1Code
      v1Sha256 = $apkV1Hash
      v2VersionCode = $v2Code
      v2Sha256 = $apkV2Hash
    }
    checks = [pscustomobject]$checks
    gatewayAuditLog = @($finalGateway.requestLog)
    logcat = [pscustomobject][ordered]@{
      file = 'adb-logcat-sanitized.log'
      lines = $filteredLogcat.Count
      sha256 = $logcatHash
    }
    screenshots = @($screenshots.ToArray())
  }

  $resultPath = Join-Path $evidenceAbs 'android-scientific-cache-qa.json'
  Write-Utf8File $resultPath (($result | ConvertTo-Json -Depth 10) + "`n")
  $resultHash = (Get-FileHash $resultPath -Algorithm SHA256).Hash.ToLowerInvariant()

  $manifestArtifacts = New-Object System.Collections.Generic.List[object]
  $manifestArtifacts.Add([pscustomobject][ordered]@{
    file = 'android-scientific-cache-qa.json'
    sha256 = $resultHash
    bytes = (Get-Item $resultPath).Length
  })
  $manifestArtifacts.Add([pscustomobject][ordered]@{
    file = 'adb-logcat-sanitized.log'
    sha256 = $logcatHash
    bytes = (Get-Item $logcatFile).Length
  })
  foreach ($shot in $screenshots) {
    $manifestArtifacts.Add($shot)
  }

  $manifest = [pscustomobject][ordered]@{
    generatedAtUtc = [DateTime]::UtcNow.ToString('o')
    issues = @('AQU-338', 'AQU-339', 'AQU-340')
    executionType = 'native-android-apk-synthetic-gateway'
    syntheticFixture = $true
    apk = $result.apk
    device = $result.device
    artifacts = @($manifestArtifacts.ToArray())
  }
  $manifestPath = Join-Path $evidenceAbs 'manifest.json'
  Write-Utf8File $manifestPath (($manifest | ConvertTo-Json -Depth 10) + "`n")

  Write-Output "QA NATIVE ANDROID PASSED: $resultPath"
} finally {
  try { Set-DeviceNetwork $true } catch {}
  try { & $Adb -s $Serial shell rm -f $dumpPath 2>&1 | Out-Null } catch {}
  try { & $Adb -s $Serial reverse --remove "tcp:$Port" 2>&1 | Out-Null } catch {}
}
