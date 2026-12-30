# Corporate CLI security review

**Decision — do not approve production use.** The launcher reduces the amount of code handling employee input. The following review does not establish zero logging, zero unauthorized network traffic or supply-chain integrity.

## Scope and evidence

The Endgame lockfiles reviewed on 30 December 2026 cover 1,339 npm and 647 crates.io name/version pairs across three Bun, two npm and nine Cargo lockfiles. Counts include development, test, release and platform-specific packages. Local workspace packages, Nix inputs, vendor binaries and non-registry components require separate review.

Local comparison with the [OSV npm](https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip) and [crates.io](https://osv-vulnerabilities.storage.googleapis.com/crates.io/all.zip) databases matched explicit versions or affected SemVer ranges from active records. There were 163 package/advisory matches on 41 package versions, including 19 versions in the root Bun lockfile. Aliases can count twice. These findings require reachability and fix verification before deploying the regular app. For example, review [HTTP path handling](https://osv.dev/vulnerability/GHSA-jpvv-r467-5p4w) and [AI provider resource consumption](https://osv.dev/vulnerability/GHSA-866g-f22w-33x8). No dependency upgrades are included.

## Prompt exposure

- [CLI startup and failure logs](../packages/cli/src/index.ts) retain positional arguments after selected flag redaction. Inline prompts can reach log sinks. The CLI reads OTLP exporter configuration from the environment.
- [TUI prompt history](../packages/tui/src/prompt/history.tsx) appends prompt entries to a local JSONL file. Session persistence and history are separate retention surfaces.
- An offline synthetic request against both locked versions of `@anthropic-ai/sdk` (0.71.2 and 1.3.0) put the message canary into debug logger arguments. With the warning threshold it did not appear in that test. The transport returned an in-memory response and no credentials or real messages were used. This demonstrates a logging capability. It does not show that the production host enables it or that Claude Code uses the same implementation.
- The [manual upgrade handler](../packages/cli/src/commands/handlers/upgrade.ts), [catalog fetch](../packages/cli/src/server-process.ts) and [plugin registry](../packages/core/src/plugin/internal.ts) remain in the regular host. Restricting the model menu alone would leave those paths available.

## Separate launcher

The launcher has no third-party module imports. It trusts PowerShell, .NET, Windows, the approved agent executables and their runtime dependencies, the browser login path and the providers. Signed binaries and a digest check establish identity only. Require vendor component inventories, security notices, managed settings and the [deployment tests](README.md#network-and-retention-gates) before approval. Reassess every binary change. Do not infer the behavior of bundled components from this repository's lockfiles.

Local checks covered script parsing, rejected unapproved executables and agent names, account guard decisions with synthetic records, and empty-profile preflight with Codex CLI 0.180.0-alpha.5.1 and Claude Code 2.1.240. No paid accounts, real prompts or live search were used. Runtime packet capture, crash retention testing, signed-in account switching and verification of vendor-side deletion remain outstanding.
