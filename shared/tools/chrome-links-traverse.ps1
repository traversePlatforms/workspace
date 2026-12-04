# Make links clicked in other apps (VS Code, Outlook, Teams...) open in the Traverse Chrome profile.
# Matthew, 4 Dec 2026: links were opening in the aeration profile.
#
# Run on the laptop, in PowerShell (no admin needed, changes your user only):
#   powershell -ExecutionPolicy Bypass -File .\shared\tools\chrome-links-traverse.ps1
# Undo (back to Chrome's normal "last used profile"):
#   powershell -ExecutionPolicy Bypass -File .\shared\tools\chrome-links-traverse.ps1 -Undo
# Pick a profile by hand if the search finds the wrong one or none:
#   ... chrome-links-traverse.ps1 -Profile "Profile 2"
#
# A Chrome update can occasionally reset this. If links go back to the wrong profile, run it again.

param([switch]$Undo, [string]$Profile = '', [string]$Match = 'traverse')

$ErrorActionPreference = 'Stop'

# 1. Which program Windows uses for web links (usually ChromeHTML)
$progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice' -ErrorAction SilentlyContinue).ProgId
if (-not $progId -or $progId -notlike 'ChromeHTML*') {
    Write-Host "Chrome is not your default browser for links (found: '$progId'). Set Chrome as default first, then run this again." -ForegroundColor Yellow
    exit 1
}
$userKey = "HKCU:\Software\Classes\$progId\shell\open\command"

if ($Undo) {
    if (Test-Path "HKCU:\Software\Classes\$progId") {
        Remove-Item "HKCU:\Software\Classes\$progId" -Recurse -Force
        Write-Host "Undone. Links open in the last Chrome profile you used again." -ForegroundColor Green
    } else { Write-Host "Nothing to undo." }
    exit 0
}

# 2. Find chrome.exe
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Write-Host "Could not find chrome.exe." -ForegroundColor Red; exit 1 }

# 3. Find the Traverse profile folder from Chrome's own list of profiles
$stateFile = "$env:LOCALAPPDATA\Google\Chrome\User Data\Local State"
$state = Get-Content $stateFile -Raw | ConvertFrom-Json
$profiles = $state.profile.info_cache.PSObject.Properties | ForEach-Object {
    [pscustomobject]@{ Folder = $_.Name; Name = $_.Value.name; Account = $_.Value.user_name }
}
Write-Host "Chrome profiles on this laptop:"
$profiles | Format-Table -AutoSize | Out-String | Write-Host

if ($Profile -eq '') {
    $hit = @($profiles | Where-Object { $_.Name -like "*$Match*" -or $_.Account -like "*$Match*" })
    if ($hit.Count -ne 1) {
        Write-Host "Found $($hit.Count) profiles matching '$Match'. Run again with -Profile `"<Folder from the list above>`"." -ForegroundColor Yellow
        exit 1
    }
    $Profile = $hit[0].Folder
}
if (-not ($profiles | Where-Object { $_.Folder -eq $Profile })) { Write-Host "No profile folder '$Profile'." -ForegroundColor Red; exit 1 }

# 4. Point web links at that profile (your user only; Chrome's own install entry is left alone)
$cmd = "`"$chrome`" --profile-directory=`"$Profile`" --single-argument %1"
New-Item -Path $userKey -Force | Out-Null
Set-ItemProperty -Path $userKey -Name '(default)' -Value $cmd
$name = ($profiles | Where-Object { $_.Folder -eq $Profile }).Name
Write-Host "Done. Links now open in the Chrome profile '$name' ($Profile)." -ForegroundColor Green
Write-Host "Test: click a link in VS Code. To undo: run this script with -Undo."
