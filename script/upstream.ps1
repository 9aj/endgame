# Run from the Endgame root. Resolve any conflicts on the review branch before publishing.
param([switch]$Publish)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (git status --porcelain) { throw 'Commit or stash local changes first.' }
if ((git remote get-url origin) -notmatch 'github\.com[:/]9aj/endgame(\.git)?$') { throw 'Expected the Endgame origin.' }
if (!$Publish) {
    git fetch origin master
    git fetch https://github.com/anomalyco/opencode.git dev
    $commit = git rev-parse FETCH_HEAD
    if (!(git rev-list -1 $commit --not origin/master)) { Write-Output 'Already current.'; return }
    $branch = "upstream-$($commit.Substring(0,10))"
    git switch -c $branch --no-track origin/master
    $PSNativeCommandUseErrorActionPreference = $false
    git merge --no-commit --no-ff $commit
    $PSNativeCommandUseErrorActionPreference = $true
    if (!(Test-Path (git rev-parse --git-path MERGE_HEAD))) { throw 'Upstream merge did not start.' }
    # Never import upstream workflows or restore the hosted services.
    foreach ($path in @('.github/workflows', 'services')) {
        if (git ls-files -- $path) { git restore --source=HEAD --staged --worktree -- $path }
    }
    Write-Output 'Review changes, resolve conflicts, and commit the merge. Then run pwsh script/upstream.ps1 -Publish.'
    return
}
$branch = git branch --show-current
if ($branch -notmatch '^upstream-[0-9a-f]{10}$') { throw 'Expected an upstream review branch.' }
if (git diff --name-only origin/master...HEAD -- .github/workflows services) { throw 'Remove workflow or service changes first.' }
git push -u origin "HEAD:refs/heads/$branch"
$credential = "protocol=https`nhost=github.com`npath=9aj/endgame.git`n`n" | git credential fill | ConvertFrom-StringData
$headers = @{ Authorization = "Bearer $($credential.password)" }
$body = @{
    base = 'master'
    head = $branch
    title = "refactor(upstream): review OpenCode $($branch.Substring(9))"
    body = 'Review upstream changes and verify the Windows build before merging. No automatic deployment.'
}
(Invoke-RestMethod -Method Post -Uri 'https://api.github.com/repos/9aj/endgame/pulls' -Headers $headers -ContentType application/json -Body ($body | ConvertTo-Json)).html_url
