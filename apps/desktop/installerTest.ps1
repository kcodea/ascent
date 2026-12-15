# CI only (desktop-release.yml): runs the real ASCENT-Setup.exe on the throwaway Windows runner. NEVER run it on a PC
# with ASCENT installed: it installs over it and uninstalls it. R-DESKTOP-PACKS-DIR-01.
#
#   1. an old one-click install (v0.2.33) updated silently stays in its folder, and its downloaded packs are cleared
#   2. a silent install into a chosen folder (with a space in it) lands there
#   3. the installed app runs a game pack from <chosen folder>\packs
#   4. a silent update, with no folder named, stays in the chosen folder and clears its packs
#   5. uninstalling removes the folder and the packs, and nothing beside them
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'CI only: this replaces and removes an installed ASCENT' }

$setup = (Resolve-Path 'apps/desktop/release-ci/ASCENT-Setup.exe').Path
$parent = Join-Path $env:RUNNER_TEMP 'My Games'
$chosen = Join-Path $parent 'ASCENT'
$defaultPacks = Join-Path $env:LOCALAPPDATA 'ASCENT\packs'

function Assert($ok, $what) { if (-not $ok) { throw "FAILED: $what" }; Write-Host "ok: $what" }
function Run($exe, $argLine) {
  $p = Start-Process -FilePath $exe -ArgumentList $argLine -PassThru
  if (-not $p.WaitForExit(300000)) { $p.Kill($true); throw "$exe $argLine did not finish in 5 minutes (a window waiting for a click?)" }
  if ($p.ExitCode -ne 0) { throw "$exe $argLine exited $($p.ExitCode)" }
}
function UninstallEntries {
  @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'ASCENT*' })
}
function InstalledDir {
  $e = UninstallEntries
  if ($e.Count -ne 1) { throw "expected one ASCENT in Installed apps, found $($e.Count)" }
  if ($e[0].UninstallString -notmatch '^"([^"]+)"') { throw "unexpected UninstallString: $($e[0].UninstallString)" }
  Split-Path $Matches[1]
}
function Uninstall($dir) {
  Run (Join-Path $dir 'Uninstall ASCENT.exe') '/S'
  # The uninstaller copies itself to temp and returns at once: wait for the copy to finish.
  for ($i = 0; $i -lt 120 -and ((Test-Path $dir) -or (UninstallEntries).Count); $i++) { Start-Sleep 1 }
  if (Test-Path $dir) { ShowLeftovers $dir }
  Assert (-not (Test-Path $dir)) "uninstalling removed $dir"
  Assert ((UninstallEntries).Count -eq 0) 'uninstalling removed the Installed apps entry'
}
# What an uninstall left behind, and which processes run from the folder: printed before the test fails.
function ShowLeftovers($dir) {
  $left = @(Get-ChildItem $dir -Recurse -Force)
  Write-Host "left in ${dir}: $($left.Count); Installed apps entries: $(@(UninstallEntries).Count)"
  $left | Select-Object -First 40 | ForEach-Object { Write-Host "  $($_.FullName) $($_.LastWriteTime.ToString('HH:mm:ss'))" }
  Get-CimInstance Win32_Process | Where-Object { ($_.Path -and $_.Path.StartsWith($dir)) -or $_.Name -like 'Un*' -or $_.Name -like 'ASCENT*' } |
    ForEach-Object { Write-Host "  process $($_.ProcessId) (parent $($_.ParentProcessId)) started $($_.CreationDate): $($_.CommandLine)" }
  try { Remove-Item $dir -Recurse -Force -ErrorAction Stop; Write-Host '  deleting it by hand worked' } catch { Write-Host "  deleting it by hand failed: $_" }
  throw "FAILED: uninstalling left $dir behind"
}
function FakePack($packs) {
  New-Item -ItemType Directory -Force (Join-Path $packs '9.9.9') | Out-Null
  Set-Content (Join-Path $packs '9.9.9\old.txt') 'stale'
}

Write-Host '--- 1. an old one-click install, updated'
$old = Join-Path $env:RUNNER_TEMP 'old\ASCENT-Setup.exe'
New-Item -ItemType Directory -Force (Split-Path $old) | Out-Null
curl.exe -fsSL --retry 5 --retry-all-errors -o $old 'https://github.com/kcodea/ascent/releases/download/v0.2.33/ASCENT-Setup.exe'
if ($LASTEXITCODE -ne 0) { throw 'could not download the v0.2.33 installer' }
Run $old '/S'
$oldDir = InstalledDir
Write-Host "v0.2.33 installed to $oldDir"
FakePack $defaultPacks
Run $setup '--updated /S' # what electron-updater runs, minus the relaunch
Assert ((InstalledDir) -eq $oldDir) 'the update kept the old folder'
Assert (Test-Path (Join-Path $oldDir 'ASCENT.exe')) 'the app is in the old folder'
Assert (-not (Test-Path $defaultPacks)) 'the update cleared the old packs'
Uninstall $oldDir
Remove-Item $old

Write-Host '--- 2. a chosen folder'
New-Item -ItemType Directory -Force $parent | Out-Null
Set-Content (Join-Path $parent 'keep.txt') 'not ours'
Run $setup "/S /D=$chosen" # /D must be last and unquoted
Assert ((InstalledDir) -eq $chosen) 'installed in the chosen folder'
Assert (Test-Path (Join-Path $chosen 'ASCENT.exe')) 'the app is in the chosen folder'

Write-Host '--- 3. a game pack inside it'
if (-not $env:PACK_SMOKE_VERSION) { throw 'PACK_SMOKE_VERSION is not set (the pack smoke sets it)' }
# One patch newer: the broken-pack smoke retired PACK_SMOKE_VERSION itself, so this machine skips that version for good.
$n = [version]$env:PACK_SMOKE_VERSION
$v = "$($n.Major).$($n.Minor).$($n.Build + 1)"
$packs = Join-Path $chosen 'packs'
$root = Join-Path $packs $v
7z x -y -bso0 -bsp0 "-o$root" pack-out/ASCENT-pack.zip
if ($LASTEXITCODE -ne 0) { throw 'could not unpack the game pack' }
$meta = Get-Content pack-out/pack.json -Raw | ConvertFrom-Json
$meta.version = $v
[IO.File]::WriteAllText((Join-Path $root 'pack.json'), ($meta | ConvertTo-Json -Depth 10 -Compress))
[IO.File]::WriteAllText((Join-Path $root 'pack-ok.json'), '{}')
[IO.File]::WriteAllText((Join-Path $packs 'current.json'), "{`"version`":`"$v`"}")
$report = Join-Path $PWD 'smoke-installed.json'
Remove-Item $report -ErrorAction SilentlyContinue
$env:ASCENT_SMOKE = 'launcher'
$env:ASCENT_SMOKE_OUT = $report
$p = Start-Process -FilePath (Join-Path $chosen 'ASCENT.exe') -PassThru
if (-not $p.WaitForExit(300000)) { $p.Kill($true); throw 'the installed app did not finish its smoke' }
Remove-Item Env:ASCENT_SMOKE, Env:ASCENT_SMOKE_OUT
Assert (Test-Path $report) 'the installed app wrote a smoke report'
$r = Get-Content $report -Raw | ConvertFrom-Json
Write-Host (Get-Content $report -Raw)
if ($r.ranFrom -ne 'pack') {
  Get-ChildItem $packs | Out-Host
  Get-ChildItem "$env:APPDATA\*\skipped-update.json" | ForEach-Object { Write-Host "$($_.FullName): $(Get-Content $_ -Raw)" }
}
Assert ($r.ok -and $r.ranFrom -eq 'pack' -and $r.version -eq $v) "the installed app ran pack $v from the chosen folder"
Assert (-not (Test-Path $defaultPacks)) 'nothing went to the default packs folder'

Write-Host '--- 4. an update'
Run $setup '--updated /S'
Assert ((InstalledDir) -eq $chosen) 'the update kept the chosen folder'
Assert (Test-Path (Join-Path $chosen 'ASCENT.exe')) 'the app is still in the chosen folder'
Assert (-not (Test-Path $packs)) 'the update cleared the packs in the chosen folder'

Write-Host '--- 5. uninstall'
FakePack $packs
FakePack $defaultPacks
Uninstall $chosen
Assert (-not (Test-Path $defaultPacks)) 'uninstalling cleared the default packs folder'
Assert (Test-Path (Join-Path $parent 'keep.txt')) 'a file beside the chosen folder was left alone'
