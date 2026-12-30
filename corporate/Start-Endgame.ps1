#requires -Version 7.4
[CmdletBinding()]
param(
    [ValidateSet('codex', 'claude')]
    [string] $Agent,
    [switch] $Check
)

$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'This launcher requires Windows.' }
if (!$Agent) { $Agent = Read-Host 'Choose codex or claude' }
if ($Agent -notin 'codex', 'claude') { throw 'Choose codex or claude.' }

$policy = Get-Content -LiteralPath "$PSScriptRoot/agents.json" -Raw | ConvertFrom-Json
$proxy = $null
if ($policy.proxy -isnot [string] -or
    ![Uri]::TryCreate($policy.proxy, [UriKind]::Absolute, [ref]$proxy) -or
    $proxy.Scheme -notin 'http','https' -or !$proxy.Host -or !$proxy.Port -or
    $proxy.UserInfo -or $proxy.PathAndQuery -ne '/' -or $proxy.Fragment) {
    throw 'Configure a managed HTTP or HTTPS proxy without embedded credentials in agents.json.'
}
$entry = $policy.$Agent
if ($entry.path -notmatch '^[A-Za-z]:\\' -or [IO.Path]::GetFileName($entry.path) -ne "$Agent.exe" -or
    $entry.sha256 -notmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $entry.path).Hash -ne $entry.sha256) {
    throw 'Missing or unapproved agent executable.'
}

$work = (Get-Location).ProviderPath
if ($work -notmatch '^[A-Za-z]:\\') { throw 'Choose a local working directory.' }
if ($Agent -eq 'codex') {
    for ($dir = [IO.DirectoryInfo]::new($work); $dir; $dir = $dir.Parent) {
        if (Test-Path -LiteralPath (Join-Path $dir.FullName '.codex')) {
            throw 'Choose a workspace without project or ancestor .codex configuration.'
        }
        if (Test-Path -LiteralPath (Join-Path $dir.FullName '.git')) { break }
    }
}

# Codex requires its home outside the system temp directory.
$base = [Environment]::GetFolderPath('LocalApplicationData')
$session = Join-Path $base "Endgame-$([guid]::NewGuid())"
$start = [Diagnostics.ProcessStartInfo]::new($entry.path)
$start.UseShellExecute = $false
$start.WorkingDirectory = $session
$start.Environment.Clear()
# Never inherit a user proxy or exclusions. Keep local browser login callbacks on loopback.
$start.Environment['HTTP_PROXY'] = $proxy.AbsoluteUri
$start.Environment['HTTPS_PROXY'] = $proxy.AbsoluteUri
$start.Environment['NO_PROXY'] = 'localhost,127.0.0.1,::1,[::1]'
foreach ($key in 'SystemRoot','WINDIR','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramData','ProgramFiles',
                  'ProgramFiles(x86)','ComSpec','TEMP','TMP','USERNAME','USERDOMAIN','TERM','COLORTERM','LANG') {
    $value = [Environment]::GetEnvironmentVariable($key)
    if ($value) { $start.Environment[$key] = $value }
}
$start.Environment['PATH'] = [Environment]::SystemDirectory
$start.Environment['CODEX_HOME'] = $session
$start.Environment['CLAUDE_CONFIG_DIR'] = $session
foreach ($key in 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC','DISABLE_TELEMETRY','DISABLE_ERROR_REPORTING',
                  'DISABLE_AUTOUPDATER','DISABLE_BUG_COMMAND','DISABLE_FEEDBACK_COMMAND','CLAUDE_CODE_DISABLE_AUTO_MEMORY',
                  'CLAUDE_CODE_DISABLE_BACKGROUND_TASKS','CLAUDE_CODE_DISABLE_CLAUDE_MDS','OTEL_SDK_DISABLED') {
    $start.Environment[$key] = '1'
}

function Invoke-ApprovedAgent([string[]]$Options, [switch]$Capture, [switch]$Account) {
    $start.ArgumentList.Clear()
    foreach ($option in $Options) { $start.ArgumentList.Add($option) }
    $start.RedirectStandardOutput = $Capture -or $Account
    $start.RedirectStandardInput = $Account.IsPresent
    $child = [Diagnostics.Process]::Start($start)
    try {
        if ($Account) {
            $child.StandardInput.WriteLine('{"id":1,"method":"initialize","params":{"clientInfo":{"name":"endgame","version":"1.0.0"}}}')
            $deadline = [DateTime]::UtcNow.AddSeconds(30)
            while ([DateTime]::UtcNow -lt $deadline) {
                $line = $child.StandardOutput.ReadLineAsync().WaitAsync([TimeSpan]::FromSeconds(30)).GetAwaiter().GetResult()
                if (!$line) { break }
                $message = $line | ConvertFrom-Json
                if ($message.error) { break }
                if ($message.id -eq 1) {
                    $child.StandardInput.WriteLine('{"method":"initialized"}')
                    $child.StandardInput.WriteLine('{"id":2,"method":"account/read","params":{"refreshToken":true}}')
                }
                if ($message.id -eq 2 -and $message.result.PSObject.Properties['account']) {
                    return $message.result.account
                }
            }
            throw 'Cannot verify Codex account.'
        }
        if ($Capture) {
            $output = $child.StandardOutput.ReadToEndAsync().WaitAsync([TimeSpan]::FromSeconds(30)).GetAwaiter().GetResult()
        }
        $child.WaitForExit()
        if ($child.ExitCode -ne 0) { throw "Agent exited with code $($child.ExitCode)." }
        if ($Capture) { return $output | ConvertFrom-Json }
    } finally {
        if (!$child.HasExited) { $child.Kill($true); $child.WaitForExit() }
        $child.Dispose()
    }
}

$null = New-Item -ItemType Directory -Path $session
try {
    if ($Agent -eq 'codex') {
        $options = @('--no-daemon','--strict-config')
        foreach ($setting in 'analytics.enabled=false','feedback.enabled=false','history.persistence="none"',
                 'check_for_update_on_startup=false','forced_login_method="chatgpt"','cli_auth_credentials_store="file"',
                 'otel.exporter="none"','otel.trace_exporter="none"','otel.metrics_exporter="none"','otel.log_user_prompt=false',
                 'features.apps=false','features.hooks=false','features.remote_plugin=false','features.memories=false',
                 'features.shell_tool=false','features.shell_snapshot=false','model_provider="openai"') {
            $options += @('-c', $setting)
        }
        $null = Invoke-ApprovedAgent ($options + @('app-server','--print-startup-config')) -Capture
        if ($Check) {
            $account = Invoke-ApprovedAgent ($options + @('app-server','--listen','stdio://')) -Account
            if ($account) { throw 'Unexpected account in clean profile.' }
            return
        }
        Invoke-ApprovedAgent ($options + 'login')
        $account = Invoke-ApprovedAgent ($options + @('app-server','--listen','stdio://')) -Account
        if ($account.type -ne 'chatgpt' -or $account.planType -notin 'plus','pro','team','business','enterprise','edu') {
            throw 'A verified paid ChatGPT plan is required.'
        }
        $launch = $options + @('--search','--sandbox','workspace-write','--ask-for-approval','never')
    } else {
        $options = @('--safe-mode','--strict-mcp-config','--no-chrome')
        if ($Check) {
            Invoke-ApprovedAgent ($options + '--version')
            return
        }
        Invoke-ApprovedAgent ($options + @('auth','login','--claudeai'))
        $account = Invoke-ApprovedAgent ($options + @('auth','status','--json')) -Capture
        if ($account.loggedIn -ne $true -or $account.authMethod -ne 'claude.ai' -or $account.apiProvider -ne 'firstParty' -or
            $account.subscriptionType -notin 'pro','max','team','enterprise') {
            throw 'A verified paid Claude subscription is required.'
        }
        $launch = $options + @('--tools','Read,Edit,Write,Glob,Grep,WebSearch')
    }
    $start.WorkingDirectory = $work
    Invoke-ApprovedAgent $launch
} finally {
    if ((Test-Path -LiteralPath $session) -and [IO.Path]::GetDirectoryName($session) -eq $base) {
        Remove-Item -LiteralPath $session -Recurse -Force
    }
}
