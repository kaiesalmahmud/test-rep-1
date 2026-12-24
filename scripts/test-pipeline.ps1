# Tests pipeline.ps1 in throwaway repositories. Functions named claude and agy
# stand in for the real tools, so this uses no account and no network.
# The cases are independent and run at the same time; -Case runs just one.
param([int]$Case)
$ErrorActionPreference = 'Stop'
$source = Split-Path $PSScriptRoot -Parent
$start = Get-Location
$work = Join-Path ([System.IO.Path]::GetTempPath()) "pipeline-test-$PID"
$script:failures = 0

function New-TestRepo([string]$Owner) {
    Set-Location $start
    if (Test-Path $work) { Remove-Item $work -Recurse -Force }
    New-Item -ItemType Directory $work | Out-Null
    foreach ($item in 'scripts', 'backlog', '.agents', 'AGENTS.md', 'pipeline.json', '.gitattributes') {
        Copy-Item (Join-Path $source $item) $work -Recurse
    }
    Set-Location $work
    Get-ChildItem backlog -Filter '0*.md' | Remove-Item
    $config = Get-Content pipeline.json -Raw | ConvertFrom-Json
    $config.checks = @(@{ name = 'app'; command = "if (Select-String -Path app.txt -Pattern broken -Quiet) { exit 1 }" })
    $config | ConvertTo-Json -Depth 5 | Set-Content pipeline.json -Encoding ascii
    "---`ntitle: Say hello`nstatus: ready`nowner: $Owner`ndepends:`n---`n`n- [ ] It says hello" | Set-Content backlog/0001-hello.md -Encoding ascii
    "---`ntitle: Later`nstatus: ready`nowner: claude`ndepends: 0001`n---`n`n- [ ] Later" | Set-Content backlog/0002-later.md -Encoding ascii
    'start' | Set-Content app.txt -Encoding ascii
    git init -q -b main
    git config user.name test
    git config user.email test@example.invalid
    git config core.autocrlf false
    git config core.safecrlf false
    git add -A
    git commit -q -m start
    $global:log = @(); $global:claudeWrites = 'hello'; $global:agyWrites = 'hello'
    $global:reviews = @('VERDICT: APPROVE'); $global:touch = $null
}

function global:Get-Review {
    $answer = $global:reviews[0]
    if ($global:reviews.Count -gt 1) { $global:reviews = @($global:reviews | Select-Object -Skip 1) }
    $answer
}
function global:claude {
    $null = @($input)
    $global:LASTEXITCODE = 0
    if ($args -contains '--tools') { $global:log += 'claude review'; $text = Get-Review }
    else {
        $global:log += 'claude build'; $text = 'built'
        $global:claudeWrites | Set-Content app.txt -Encoding ascii
        if ($global:touch) { 'changed' | Set-Content $global:touch -Encoding ascii }
    }
    @{ is_error = $false; result = $text } | ConvertTo-Json -Compress
}
function global:agy {
    $prompt = ((@($input) -join "`n") | ConvertFrom-Json).message.content
    $global:LASTEXITCODE = 0
    if ($prompt -match '# Review a branch') { $global:log += 'agy review'; $text = Get-Review }
    else { $global:log += 'agy build'; $text = 'built'; $global:agyWrites | Set-Content app.txt -Encoding ascii }
    '{"event":"init"}'
    @{ event = 'result'; result = @{ status = 'SUCCESS'; response = $text } } | ConvertTo-Json -Compress -Depth 5
}

function Invoke-Pipeline {
    param([string]$Command, [hashtable]$Options = @{})
    try { & ./scripts/pipeline.ps1 $Command -NoPush @Options 6>&1 | Out-String } catch { "ERROR $_" }
}
function Assert-That([string]$Name, [bool]$Condition, [string]$Detail) {
    if ($Condition) { Write-Host "ok      $Name" } else { Write-Host "FAILED  $Name`n$Detail"; $script:failures++ }
}

$cases = @(
{
    New-TestRepo claude
    $out = Invoke-Pipeline next
    Assert-That 'Claude builds and Antigravity reviews' (($global:log -join ',') -eq 'claude build,agy review') "$($global:log)`n$out"
    Assert-That 'the task is marked done on its branch' ((git show 'task/0001-hello:backlog/0001-hello.md') -contains 'status: done') $out
    Assert-That 'main is left alone' ((git show 'main:app.txt') -eq 'start') $out
    $out = Invoke-Pipeline next
    Assert-That 'a task waits for the one it depends on' ($out -match 'No task is ready') $out
},
{
    New-TestRepo antigravity
    $out = Invoke-Pipeline next
    Assert-That 'Antigravity builds and Claude reviews' (($global:log -join ',') -eq 'agy build,claude review') "$($global:log)`n$out"
},
{
    New-TestRepo antigravity
    $out = Invoke-Pipeline next @{ NoAntigravityCli = $true }
    Assert-That 'without agy the task goes to the app' (($out -match '/build-task 0001') -and $global:log.Count -eq 0) $out
    'hello' | Set-Content app.txt -Encoding ascii
    $out = Invoke-Pipeline finish @{ NoAntigravityCli = $true }
    Assert-That 'finish picks up work done in the app' (($out -match 'Finished on task/0001-hello') -and ($global:log -join ',') -eq 'claude review') $out
},
{
    New-TestRepo claude
    $global:reviews = @("Wrong word.`nVERDICT: CHANGES", 'VERDICT: APPROVE')
    $out = Invoke-Pipeline next
    Assert-That 'requested changes go back to the builder' (($global:log -join ',') -eq 'claude build,agy review,claude build,agy review') "$($global:log)`n$out"
},
{
    New-TestRepo claude
    $global:claudeWrites = 'broken'
    $out = Invoke-Pipeline next
    Assert-That 'failing checks stop the task before any review' (($out -match 'ERROR Still not passing') -and ($global:log -notcontains 'agy review')) $out
},
{
    New-TestRepo claude
    $global:reviews = @('Looks fine to me.')
    $out = Invoke-Pipeline next
    Assert-That 'a review without a verdict is not an approval' ($out -match 'ERROR .*no verdict') $out
},
{
    New-TestRepo claude
    $global:touch = 'scripts/check.ps1'
    $out = Invoke-Pipeline next
    Assert-That 'an agent cannot change its own checks' ($out -match 'ERROR Stopped: scripts/check.ps1 is protected') $out
}
)

if (-not $Case) {
    $shell = (Get-Process -Id $PID).Path
    $jobs = foreach ($n in 1..$cases.Count) {
        Start-Job -ArgumentList $shell, $PSCommandPath, $n -ScriptBlock {
            param($shell, $path, $n)
            & $shell -NoProfile -ExecutionPolicy Bypass -File $path -Case $n
            "exit:$LASTEXITCODE"
        }
    }
    $ErrorActionPreference = "Continue"
    $output = @($jobs | Wait-Job | Receive-Job)
    $output | Where-Object { $_ -notmatch "^exit:" } | ForEach-Object { Write-Host $_ }
    $passed = @($output | Where-Object { $_ -eq "exit:0" }).Count
    Write-Host "$passed of $($cases.Count) cases passed."
    exit [int]($passed -ne $cases.Count)
}

try {
    & $cases[$Case - 1]
} finally {
    Set-Location $start
    if (Test-Path $work) { Remove-Item $work -Recurse -Force }
    Remove-Item function:global:claude, function:global:agy, function:global:Get-Review -ErrorAction SilentlyContinue
}
exit [int]($script:failures -gt 0)
