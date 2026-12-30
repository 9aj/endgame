# GitHub Flows preview

Quit OpenCode Dev, then run `pwsh scripts/flows.ps1` from `packages/desktop`.
This opts the local Windows dev-fast build into Flows with `--flows`. The
standard launch keeps the preview off. Use Node.js 22 or newer, Git with
Git Credential Manager, a configured default OpenCode model and the matching
`opencode-cli.exe` alongside the desktop executable. The desktop loads this
plugin from disk. Use the Sidebar layout in Settings to see it above Projects.

Choose **Flows → +**, confirm the local repository, describe the change and
enter a command that installs any needed dependencies and runs checks in a
fresh worktree. Review the confirmation before starting. Use a trusted
repository. The command runs on your machine as your account against
agent-written code. A Git worktree separates files but provides no sandbox.
The request becomes the PR title. Automated findings and implementation
responses are published on GitHub using your Git identity and credentials.
Keep secrets out of prompts, test output, source and commit messages.

The Windows worker starts at the GitHub default branch. Each of up to three
rounds resumes the implementer, runs checks, pushes a tested commit and asks
a fresh read-only reviewer to evaluate the full diff. Failed checks consume a
round and return their output to the implementer before publication. Both
roles use the CLI default model. A clean review leaves the PR open for human
review and merge on GitHub. Branch rules, CI and team approvals still apply.
The GitHub adapter owns checkout, publication and discussion. GitLab is not
implemented.

Click a run to inspect steps, open its worktree or PR, or request a stop
between commands. The worker can outlive the window. Each command has a
ten-minute timeout and the run has a one-hour budget. A crash or restart of
Windows requires manual recovery. Run records under the Flows plugin data
directory contain prompts, test commands and summaries. Branches and
worktrees under `~/.endgame/worktrees` are retained for inspection. Review
any remaining work before removing them with Git.
