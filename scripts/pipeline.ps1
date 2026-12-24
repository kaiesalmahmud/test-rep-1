<#
Moves backlog tasks through build, check, cross-review and push.

  status    Show the backlog and which tools are available
  next      Build the next ready task (or -Task 0003), then finish it
  finish    Check, review and push the task branch you are on
  improve   Have Claude propose new backlog tasks on their own branch

It never merges. Merging a pull request is the owner's decision.
#>
param(
    [ValidateSet('status', 'next', 'finish', 'improve')]
    [string]$Command = 'status',
    [string]$Task,
    [int]$MaxFixRounds = 2,
    [switch]$NoPush,
    [switch]$NoAntigravityCli
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { [Console]::OutputEncoding = $OutputEncoding } catch { }

$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$config = Get-Content 'pipeline.json' -Raw | ConvertFrom-Json
$base = $config.baseBranch
$hasAgy = (-not $NoAntigravityCli) -and [bool](Get-Command agy -ErrorAction SilentlyContinue)

function Invoke-Git {
    # Git reports progress on stderr, which must not count as an error.
    $ErrorActionPreference = 'Continue'
    $out = & git @args
    if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed" }
    $out
}

function Get-Tasks {
    foreach ($file in @(Get-ChildItem 'backlog' -Filter '*.md' | Where-Object { $_.Name -match '^\d{4}-' } | Sort-Object Name)) {
        $text = Get-Content $file.FullName -Raw
        $field = @{}
        foreach ($m in [regex]::Matches($text, '(?m)^(title|status|owner|depends):[ \t]*(.*?)[ \t]*\r?$')) {
            if (-not $field.ContainsKey($m.Groups[1].Value)) { $field[$m.Groups[1].Value] = $m.Groups[2].Value }
        }
        [pscustomobject]@{
            Id = $file.Name.Substring(0, 4); Name = $file.BaseName; Path = "backlog/$($file.Name)"
            Title = $field.title; Status = $field.status; Owner = $field.owner
            Depends = @([regex]::Matches([string]$field.depends, '\d{4}') | ForEach-Object { $_.Value })
        }
    }
}

function Get-Skill([string]$Name) {
    $text = [System.IO.File]::ReadAllText((Join-Path $root ".agents/skills/$Name/SKILL.md"))
    $text -replace '(?s)\A---.*?\n---\r?\n', ''
}

function Get-ChangedFiles {
    @(Invoke-Git diff --name-only $base) + @(Invoke-Git ls-files --others --exclude-standard) |
        Where-Object { $_ } | Sort-Object -Unique
}

function Assert-AllowedChanges([string]$OnlyUnder) {
    foreach ($path in @(Get-ChangedFiles)) {
        if ($OnlyUnder) {
            if (-not $path.StartsWith($OnlyUnder)) { throw "Stopped: $path was changed, but only $OnlyUnder may change here." }
            continue
        }
        foreach ($protected in $config.protectedPaths) {
            if ($path -eq $protected -or ($protected.EndsWith('/') -and $path.StartsWith($protected))) {
                throw "Stopped: $path is protected and was changed. Review it yourself; nothing was run or pushed."
            }
        }
    }
}

function Invoke-Agent([string]$Tool, [string]$Prompt, [switch]$ReadOnly) {
    # Nobody is there to approve a command, and agy ends the whole run when one is
    # refused. The pipeline runs git and the checks, so agents only need files.
    $Prompt = "You are running unattended. The current branch is $(Invoke-Git branch --show-current), already confirmed as the right one. Do not run any terminal command, not even git or the checks, and do not open anything in .git or outside this repository: it would be refused and end your run. Read, search and edit with your file tools only. The pipeline runs the checks after you.`n`n$Prompt"
    Write-Host "-- $Tool is $(if ($ReadOnly) { 'reviewing' } else { 'working' })..."
    $before = (@(Invoke-Git status --porcelain) + @(Invoke-Git diff HEAD)) -join "`n"
    $ErrorActionPreference = 'Continue'
    if ($Tool -eq 'claude') {
        $options = @('-p', '--output-format', 'json', '--strict-mcp-config')
        if ($ReadOnly) { $options += @('--tools', 'Read,Grep,Glob') } else { $options += @('--permission-mode', 'acceptEdits') }
        $raw = ($Prompt | & claude @options) -join "`n"
        $exit = $LASTEXITCODE
        $result = try { $raw | ConvertFrom-Json } catch { $null }
        $ok = $result -and -not $result.is_error
        $answer = [string]$result.result
    } else {
        # Prompts go in as JSON on stdin, because long or quoted text does not
        # survive as a Windows command-line argument.
        $message = @{ event = 'user'; message = @{ content = $Prompt } } | ConvertTo-Json -Compress -Depth 5
        $lines = @($message | & agy --input-format stream-json --output-format stream-json --mode accept-edits)
        $exit = $LASTEXITCODE
        $result = $null
        foreach ($line in $lines) {
            $entry = try { $line | ConvertFrom-Json } catch { $null }
            if ($entry.event -eq 'result') { $result = $entry.result }
        }
        $ok = $result -and $result.status -eq 'SUCCESS'
        $answer = [string]$result.response
    }
    $ErrorActionPreference = 'Stop'
    if ($exit -ne 0 -or -not $ok -or -not $answer.Trim()) {
        throw "$Tool gave no usable answer (exit code $exit). $answer $($result.error)"
    }
    if ($ReadOnly) {
        $after = (@(Invoke-Git status --porcelain) + @(Invoke-Git diff HEAD)) -join "`n"
        if ($before -ne $after) { throw "Stopped: $Tool changed files during a review." }
    }
    Write-Host $answer
    $answer
}

function Invoke-Checks {
    $shell = (Get-Process -Id $PID).Path
    $ErrorActionPreference = 'Continue'
    $out = & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'scripts/check.ps1')
    $code = $LASTEXITCODE
    $out | ForEach-Object { Write-Host $_ }
    [pscustomobject]@{ Passed = ($code -eq 0); Output = ($out -join "`n") }
}

function Get-BuildTool([string]$Owner) {
    if ($Owner -eq 'antigravity' -and -not $hasAgy) { 'claude' } else { $Owner }
}

function Save-Work([string]$Message) {
    Invoke-Git add -A | Out-Null
    if (@(Invoke-Git status --porcelain).Count -gt 0) { Invoke-Git commit -q -m $Message | Out-Null }
}

function Publish-Branch([string]$Branch, [string]$Title) {
    if ($NoPush) { Write-Host "Finished on $Branch. Not pushed, because of -NoPush."; return }
    Invoke-Git push -u origin $Branch | Out-Null
    $remote = (Invoke-Git remote get-url origin) -replace '\.git$', '' -replace '^git@github\.com:', 'https://github.com/'
    Write-Host "Pushed. Open the pull request for '$Title':"
    Write-Host "  $remote/compare/$base...$($Branch)?expand=1"
}

function Invoke-Finish {
    $branch = Invoke-Git branch --show-current
    $current = Get-Tasks | Where-Object { "task/$($_.Name)" -eq $branch }
    if (-not $current) { throw "The branch '$branch' matches no backlog task." }
    # Without the Antigravity CLI, fixes and reviews fall to Claude. The review
    # is still a separate run that has not seen the builder's reasoning.
    $fixer = Get-BuildTool $current.Owner
    $reviewer = if ($current.Owner -eq 'claude' -and $hasAgy) { 'antigravity' } else { 'claude' }

    for ($round = 0; ; $round++) {
        Assert-AllowedChanges
        if (@(Get-ChangedFiles).Count -eq 0) { throw "Nothing has been changed on $branch yet." }
        $check = Invoke-Checks
        if ($check.Passed) {
            Save-Work "task $($current.Id): $($current.Title)"
            $diff = (Invoke-Git diff "$base...HEAD") -join "`n"
            $review = Invoke-Agent $reviewer -ReadOnly -Prompt (
                "$(Get-Skill 'review-branch')`n`nThe task file is $($current.Path). The checks pass. The diff follows.`n`n$diff")
            $verdict = [regex]::Matches($review, '(?m)^\W*VERDICT: (APPROVE|CHANGES)\W*$')
            if ($verdict.Count -eq 0) { throw "$reviewer gave no verdict, so the branch was not pushed." }
            if ($verdict[$verdict.Count - 1].Groups[1].Value -eq 'APPROVE') { break }
            $problem = "A reviewer asked for changes. Fix the points that are right, and explain any you reject.`n`n$review"
        } else {
            $problem = "scripts/check.ps1 failed. Fix the cause without weakening any check.`n`n$($check.Output)"
        }
        if ($round -ge $MaxFixRounds) { throw "Still not passing after $MaxFixRounds fix rounds. $branch was not pushed and needs you." }
        Invoke-Agent $fixer "$(Get-Skill 'build-task')`n`nContinue the task in $($current.Path). $problem" | Out-Null
    }

    $path = Join-Path $root $current.Path
    $text = [System.IO.File]::ReadAllText($path) -replace '(?m)^status:[ \t]*ready', 'status: done'
    [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding $false))
    Save-Work "task $($current.Id): mark done"
    Publish-Branch $branch $current.Title
    if ($current.Owner -eq 'claude' -and $reviewer -eq 'claude') {
        Write-Host 'Claude reviewed its own work. For a second opinion, type /review-branch in Antigravity.'
    }
    if ($current.Owner -eq 'antigravity') { Write-Host 'Before merging, type /verify-ui in the Antigravity app.' }
}

function Start-Branch([string]$Name) {
    if (@(Invoke-Git status --porcelain).Count -gt 0) { throw 'There are uncommitted changes. Commit or stash them first.' }
    Invoke-Git switch -q $base | Out-Null
    if (-not $NoPush) { Invoke-Git pull -q --ff-only | Out-Null }
    if ($Name) { Invoke-Git switch -q -c $Name | Out-Null }
}

function Get-ReadyTasks {
    $tasks = @(Get-Tasks)
    $done = @($tasks | Where-Object { $_.Status -eq 'done' } | ForEach-Object { $_.Id })
    # A task that already has a branch is in progress or waiting to be merged.
    $branches = @(Invoke-Git branch -a '--format=%(refname:short)') -replace '^origin/', ''
    $tasks | Where-Object {
        $_.Status -eq 'ready' -and $branches -notcontains "task/$($_.Name)" -and
        @($_.Depends | Where-Object { $done -notcontains $_ }).Count -eq 0
    }
}

switch ($Command) {
    'status' {
        Get-Tasks | Format-Table Id, Status, Owner, Title -AutoSize | Out-String | Write-Host
        Write-Host "Ready to build now: $(@(Get-ReadyTasks | ForEach-Object { $_.Id }) -join ', ')"
        Write-Host "Claude Code: $(if (Get-Command claude -ErrorAction SilentlyContinue) { 'found' } else { 'missing' })"
        Write-Host "Antigravity CLI (agy): $(if ($hasAgy) { 'found' } else { 'not found, so its tasks are handed to the app' })"
        Write-Host "Project checks: $(@($config.checks).Count)"
    }
    'next' {
        if (@($config.checks).Count -eq 0) {
            throw 'pipeline.json lists no project checks. Set up the build and tests first, so there is something to judge the work by.'
        }
        Start-Branch
        $next = Get-ReadyTasks | Where-Object { -not $Task -or $_.Id -eq $Task } | Select-Object -First 1
        if (-not $next) { Write-Host 'No task is ready. Mark one ready in backlog/, or run: improve'; break }
        Invoke-Git switch -q -c "task/$($next.Name)" | Out-Null
        Write-Host "Task $($next.Id): $($next.Title) [$($next.Owner)]"
        if ($next.Owner -eq 'antigravity' -and -not $hasAgy) {
            Write-Host "Over to you: open this folder in Antigravity and type  /build-task $($next.Id)"
            Write-Host 'When it is finished, run this script again with: finish'
            break
        }
        Invoke-Agent $next.Owner "$(Get-Skill 'build-task')`n`nBuild the task in $($next.Path)." | Out-Null
        Invoke-Finish
    }
    'finish' { Invoke-Finish }
    'improve' {
        $branch = "improve/$(Get-Date -Format 'yyyyMMdd-HHmm')"
        Start-Branch $branch
        Invoke-Agent 'claude' (Get-Skill 'plan-improvements') | Out-Null
        Assert-AllowedChanges -OnlyUnder 'backlog/'
        if (@(Get-ChangedFiles).Count -eq 0) { Write-Host 'Nothing new was proposed.'; Start-Branch; break }
        if (-not (Invoke-Checks).Passed) { throw "The proposed tasks do not pass the checks. They are on $branch, not pushed." }
        Save-Work 'backlog: propose improvements'
        Publish-Branch $branch 'Proposed improvements'
    }
}
