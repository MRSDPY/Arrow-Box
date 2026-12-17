# Renders the Play Console in-app product icons (512 x 512 PNG) from icon.html with headless Edge.
#   powershell -ExecutionPolicy Bypass -File store\play\iap\render.ps1
# Output: store\play\iap\<product id>.png
$ErrorActionPreference = 'Continue'  # Edge writes harmless log lines to stderr
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$edge = @('C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'C:\Program Files\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found' }
$userDir = Join-Path $env:TEMP ('iap-icons-' + [guid]::NewGuid())
$page = ([System.Uri](Join-Path $here 'icon.html')).AbsoluteUri
$ids = 'remove_ads', 'remove_ads_bundle', 'starter_pack', 'coins_300', 'coins_1000', 'coins_1800', 'coins_4000'
if ($args.Count -gt 0) { $ids = $args }   # e.g. render.ps1 remove_ads_a remove_ads_b
foreach ($id in $ids) {
  $out = Join-Path $here ($id + '.png')
  & $edge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --force-color-profile=srgb `
    "--user-data-dir=$userDir" --window-size=512,512 --virtual-time-budget=3000 "--screenshot=$out" "$page`?id=$id" 2>$null | Out-Null
  $state = 'MISSING'; if (Test-Path $out) { $state = 'ok' }
  Write-Output ("{0}: {1}" -f $id, $state)
}
Remove-Item -Recurse -Force $userDir -ErrorAction SilentlyContinue
