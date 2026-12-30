# Endgame corporate terminal pilot

**Deployment status — blocked pending network and data-handling verification.**

Distribute only this directory with company-approved Windows builds of PowerShell 7.4+, Codex CLI and Claude Code. This entry point does not load the Endgame service, Bun, Rust workspace, extensions, package managers or updater. Other entry points remain unrestricted. Do not distribute the repository, desktop app or normal CLI as part of this pilot.

## Provisioning

1. Obtain standalone agent binaries through your software distribution system. Validate vendor signatures and independently approved SHA-256 hashes before staging them. The launcher never downloads or updates binaries.
2. Install the launcher, binaries and an administrator-owned `agents.json` beside the launcher in a local directory employees cannot modify. Copy the example and replace both paths, digests and the required proxy URL. Use the company forward proxy for HTTP and HTTPS. Do not put credentials in the URL. Protect parent directories and dependencies with the same ACLs. Sign the script and enforce application control. Never derive the pins automatically from a user's PATH.
3. Use isolated, disposable workstations with encrypted local storage and a dedicated non-admin account. Allow only approved workspaces. Prevent direct launches, alternate credentials and account changes through organizational controls. Restrict accounts to paid company workspaces at the identity provider. A paid personal account can pass the startup check.
4. Set POWERSHELL_TELEMETRY_OPTOUT=1 and POWERSHELL_UPDATECHECK=Off in the managed environment before starting PowerShell. Implement the network controls below before signing in. Validate both agents with synthetic data on every approved version. A CLI upgrade requires a new review and digest.

From a local Git workspace, run the following using the installed path.

```powershell
pwsh -NoProfile -File 'C:\Program Files\Endgame\Start-Endgame.ps1' codex -Check
pwsh -NoProfile -File 'C:\Program Files\Endgame\Start-Endgame.ps1' claude -Check
pwsh -NoProfile -File 'C:\Program Files\Endgame\Start-Endgame.ps1' codex
pwsh -NoProfile -File 'C:\Program Files\Endgame\Start-Endgame.ps1' claude
```

Omit the agent name to choose interactively. Preflight checks the selected binary pin and Codex configuration/empty account or Claude version. Normal use requires browser sign-in each time with an existing subscription. Only enter prompts in the official TUI. The launcher accepts no prompts, pass-through arguments, arbitrary models, API keys or endpoint overrides. It checks the agent-reported plan before opening the TUI and rejects unknown or free plans. This check cannot track subsequent plan changes or enforce model selection inside a vendor client.

Codex enables live search and disables the shell tool, app connectors, hooks, remote plugin catalog, metrics exporters, feedback and startup update checks. Project .codex directories up to the Git root are rejected. Claude uses safe mode with strict MCP configuration and exposes Read, Edit, Write, Glob, Grep and WebSearch. It requests no nonessential traffic, telemetry, error reporting or auto-update. Neither agent is intended to run builds or arbitrary shell commands in this profile. Check managed machine settings separately.

## Network and retention gates

- Deny outbound traffic by default for the workstation, including DNS outside company resolvers, direct IP access, child processes and alternate transports. Permit only reviewed authentication, inference and provider-side search traffic. Restrict browser login separately. No general web access is needed for the launcher. The launcher replaces inherited proxy settings with the managed proxy and exempts only loopback for local callbacks. It rejects a missing or malformed proxy. A client can ignore proxy variables. Block direct connections at the firewall and verify that proxy outages prevent requests. Preflight does not verify the proxy or firewall.
- Verify destination **and request purpose**. [Claude network documentation](https://code.claude.com/docs/en/network-config) lists telemetry and inference on the same host. A hostname allowlist cannot distinguish them. Review [Claude environment controls](https://code.claude.com/docs/en/env-vars) and [Codex configuration](https://developers.openai.com/codex/config-reference). If controls cannot distinguish required traffic from disallowed traffic, keep deployment blocked.
- Review provider contracts, retention, training controls, data residency and third-party search processing. Search terms can include sensitive context. Prompts and files sent for inference leave the workstation. Exclude secrets and unrelated data from the workspace.
- Each launch uses a new local agent profile under LocalAppData. It may contain tokens, transcripts, debug logs and databases during use. Cleanup runs on normal exit and handled failures. Crashes, process termination, backups, terminal capture, crash dumps and provider storage can retain data. Profile removal does not securely erase storage. Destroy the disposable environment after use.
- Before release, use synthetic canaries to test sign-in, denial of free/unknown plans, idle startup, prompts, web search, account switching, manual updates, feedback, blocked destinations, exit and forced termination. Inspect gateway metadata and local writes including temp files, logs and crash data. Keep prompts and authorization headers out of monitoring. Require independent review of vendor components and evidence for every approved build.
