# GitHub Flows preview

Open `target/dev-fast/opencode-desktop.exe` directly in your local Windows
build. Flows is enabled automatically in Windows builds that load built-in
plugins from disk. Choose the Sidebar layout in Settings to see it above Projects.

Use Node.js 22 or newer, Git with Git Credential Manager, a configured default
OpenCode model and the matching `opencode-cli.exe` beside the desktop executable.
The desktop uses `scripts/flows.mjs` from the checkout that built it and the
absolute path to Node found at build time, falling back to `node` on `PATH`
if none was found. Override these paths with `--flows`, `--flows-cli` or
`--flows-node`. To supply all three explicitly, quit OpenCode Dev and run
`pwsh scripts/flows.ps1` from `packages/desktop`.

Use the gear beside **Flows** to select the agent and model for each role.
Choose **Default agent** and **Default model** to follow the CLI settings.
For a project-specific agent or model missing from the list, enter its ID.
The choices apply to new flows on this desktop. Each run keeps its own copy.

Open **Flows → +** to preview the six steps. Choose **Edit** on either agent
step to configure its model, instructions or saved workflow for this run.
**Save workflow** stores the role and its instructions. The implementer also
saves the check command. Combine saved workflows with **Load saved workflow**.
**Save template** stores both roles and the checks together. Loading a template
keeps your current project and task. These presets are local to this desktop.

Click a run for its current step, round and activity. Times are relative to the
first worker event. Click any entry for details. **Use as draft** copies a run
into the editor without starting work. The last step records the handoff to
GitHub. Check the linked PR for later reviews and the merge status.

In the editor, confirm the local repository, describe the change and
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
round and return their output to the implementer before publication. A clean
review leaves the PR open for human review and merge on GitHub. Branch rules, CI and team approvals still apply.
The GitHub adapter owns checkout, publication and discussion. GitLab is not
implemented.

Click a run to inspect steps, open its worktree or PR, or request a stop
between commands. The worker can outlive the window. Each command has a
ten-minute timeout and the run has a one-hour budget. A crash or restart of
Windows requires manual recovery. Run records under the Flows plugin data
directory contain prompts, test commands and summaries. Branches and
worktrees under `~/.endgame/worktrees` are retained for inspection. Review
any remaining work before removing them with Git.
