# Runs every check for this repository. Used locally, by the pipeline, and by CI.
# Works in Windows PowerShell 5.1 and in PowerShell 7 on any system.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$failed = @()

Push-Location $root
try {
    $config = Get-Content 'pipeline.json' -Raw | ConvertFrom-Json

    $ids = @{}
    foreach ($file in @(Get-ChildItem 'backlog' -Filter '*.md' | Where-Object { $_.Name -ne 'README.md' })) {
        if ($file.Name -notmatch '^(\d{4})-[a-z0-9-]+\.md$') {
            $failed += "backlog/$($file.Name): name must look like 0001-short-name.md"
            continue
        }
        $id = $Matches[1]
        if ($ids.ContainsKey($id)) { $failed += "backlog/$($file.Name): number $id is used twice" }
        $ids[$id] = $true
        $text = Get-Content $file.FullName -Raw
        if ($text -notmatch '(?m)^title: *\S') { $failed += "backlog/$($file.Name): title is missing" }
        if ($text -notmatch '(?m)^status: *(proposed|ready|done) *\r?$') { $failed += "backlog/$($file.Name): status must be proposed, ready or done" }
        if ($text -notmatch '(?m)^owner: *(claude|antigravity) *\r?$') { $failed += "backlog/$($file.Name): owner must be claude or antigravity" }
        if ($text -notmatch '(?m)^- \[[ x]\] \S') { $failed += "backlog/$($file.Name): needs at least one acceptance criterion" }
    }

    foreach ($check in @($config.checks)) {
        Write-Host "== $($check.name): $($check.command)"
        # A child shell, so that a check cannot end or alter this script.
        $shell = (Get-Process -Id $PID).Path
        & $shell -NoProfile -Command "$($check.command); if (`$null -ne `$LASTEXITCODE) { exit `$LASTEXITCODE } elseif (-not `$?) { exit 1 }"
        if ($LASTEXITCODE -ne 0) { $failed += "$($check.name) failed" }
    }
    if (@($config.checks).Count -eq 0) {
        Write-Host 'NOTE: pipeline.json lists no project checks yet, so only the backlog was checked.'
    }
} finally {
    Pop-Location
}

if ($failed.Count -gt 0) {
    $failed | ForEach-Object { Write-Host "FAILED  $_" }
    exit 1
}
Write-Host 'All checks passed.'
exit 0
