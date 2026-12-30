# Endgame desktop for Windows

Endgame is an English-only Windows fork of [OpenCode](https://github.com/anomalyco/opencode) built with Rust and Rune. The desktop uses the OpenCode server. You can still use the CLI and TUI separately.

## Build and run

Install Rust with the Windows MSVC toolchain, Visual Studio C++ Build Tools, Git, PowerShell 7 and the Bun version pinned in the root package.json. Start at the repository root.

```powershell
bun install --frozen-lockfile
Set-Location packages/desktop
cargo run --locked --profile dev-fast -p opencode-desktop -- --live
```

Run Cargo and the desktop scripts from this directory. For plugin development, `pwsh scripts/dev-fast.ps1` enables hot reload and skips optional stories. To connect to a server you already run, pass `--server http://127.0.0.1:4096` with its actual address.

## Check the UI

Render the Extensions page from fixture data without starting a live session.

```powershell
cargo run --locked --profile dev-fast -p opencode-desktop -- --fixture apps/desktop/assets/fixture.json --scene settings-extensions-plugins --size 980x670 --scale 1 --snap "$env:TEMP/endgame-extensions.png"
pwsh scripts/guardrails.ps1
```

See the [plugin guide](crates/opencode-plugin-spec/docs/writing-a-plugin.md) and [build profiles](docs/fast-builds.md) for development details.

## Connections and updates

The embedded browser, voice dictation, SSH and remote server connections remain available. GUI plugins load locally. Device pairing connects to a server and does not restrict access to one session.

The desktop does not install upstream updates. [Review upstream changes in a pull request](../../README.md#reviewing-upstream-changes) and rebuild locally after merging. Manual CLI upgrade commands are still available.
