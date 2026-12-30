# Optional launcher with explicit Flows paths. Direct Windows dev-fast launches already enable Flows.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
$bin = Join-Path $root "target/dev-fast"
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$cli = Join-Path $bin "opencode-cli.exe"
if (!(Test-Path $cli)) { throw "Stage the Windows CLI in target/dev-fast using scripts/fetch-cli.mjs" }
$exe = Join-Path $bin "opencode-desktop.exe"
if (Get-Process opencode-desktop -ErrorAction Ignore | Where-Object Path -eq $exe) { throw "Quit OpenCode Dev before relaunching with explicit Flows paths." }
Start-Process -FilePath $exe -WorkingDirectory $root -ArgumentList @(
    "--flows `"$PSScriptRoot\flows.mjs`"",
    "--flows-node `"$node`"",
    "--flows-cli `"$cli`""
)
