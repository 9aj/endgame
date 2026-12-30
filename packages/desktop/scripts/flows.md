# Desktop Flows

Open `target/dev-fast/opencode-desktop.exe` directly in your local Windows
build. Flows is enabled automatically in Windows builds that load built-in
plugins from disk. Choose the Sidebar layout in Settings to see it below Automations.

Open **Flows** to see running flows first, followed by runs that need attention
and completed runs. Select a run to see its full execution plan and activity.
Click either sidebar count to filter the list to **Running** or **Needs attention**.

## Agent history and learning

**Flows → Agents** groups activity by project directory, role, configured agent
and model. Defaults are grouped as defaults even if the underlying CLI choice
changes. Prompt versions compare step guidance and the learned system addition.
The provider's base prompt and individual tasks are outside this comparison.

The automated rejection rate counts implementation rounds with blocking
findings out of reviewed rounds with a known result. Parallel reviews count
once. Failed checks, incomplete reviews and human ratings are separate.
**Rate output** lets you accept a result or record a mistake and teach a
correction. Ratings apply only to that output. They do not affect GitHub.

Learning starts enabled. Flows maps check failures, blocking findings and
invalid verdicts to predefined lessons. Reviewers can suggest an issue category.
Flows falls back to matching keywords in the local evidence. It uses up to four lessons
from the twelve most recent memories, prioritizing explicit corrections and
recurring issues. Raw output stays out of future system prompts. Review the
guidance before starting a flow. The worker supplies it through the CLI's
configured instruction files, scoped to that step and reviewer. Running
flows keep the guidance they started with.

**Pause** disables the addition for future runs. **Reset** ignores earlier
lessons and retains the underlying local history and ratings. Treat guidance
as model-visible and keep credentials out of it.

## Setup

Use Node.js 22 or newer, Git with Git Credential Manager, a configured default
OpenCode model and the matching `opencode-cli.exe` beside the desktop executable.
The desktop uses `scripts/flows.mjs` from the checkout that built it and the
absolute path to Node found at build time, falling back to `node` on `PATH`
if none was found. Override these paths with `--flows`, `--flows-cli` or
`--flows-node`. To supply all three explicitly, quit OpenCode Dev and run
`pwsh scripts/flows.ps1` from `packages/desktop`.

Use **Flows → Configure agents** to select the agent and model for each role.
Choose **Default agent** and **Default model** to follow the CLI settings.
For a project-specific agent or model missing from the list, enter its ID.
The choices apply to new flows on this desktop. Each run keeps its own copy.

Open **Flows → New flow**. Use **+ Step** to add a step and **Edit** to rename,
reorder, remove or configure it. Save an agent workflow for reuse in another
flow or **Save template** for the full sequence. Loading a template keeps the
current project and task. Presets live on this desktop.

## YAML editor

Choose **YAML** to edit the same steps or import a trusted .yaml or .yml file
(up to 64 KiB). **Apply YAML** validates and updates the visual editor without
starting a run. Export a file to share or version it. Applying and reopening
regenerates YAML, losing comments and formatting. The project and task stay
outside the file. For example, this workflow reviews locally before publication.

```yaml
version: 1
rounds: 2
steps:
  - type: plan
    instructions: Identify keyboard interactions to test.
  - type: implement
  - type: check
    run: git diff --cached --check
  - type: review
    name: Accessibility
    instructions: Check keyboard navigation and focus.
  - type: publish
  - type: review
    name: Final review
```

Use 1–12 ordered steps. Each accepts an optional name. Plan, implement
and review accept agent, model (provider/model) and instructions. Each plan
and review starts a new read-only session. Plans inform subsequent agents.
Use at most one implementer. Checks run shell commands and must leave the
tracked and untracked files unchanged. Publish requires a passing check
after implementation. Only reviews can follow it, and those post on the PR.
Without publish the worker starts from local HEAD and leaves any edits staged
in a separate worktree. It makes no GitHub requests itself.

Failed checks and blocking findings after implementation restart at that
step with feedback for the same implementer. The rounds setting limits total
attempts to 1–3 (default 3). Earlier failures stop for human attention.

The Node worker uses the bundled MIT-licensed js-yaml 5.6.2 ESM build from
[npm](https://www.npmjs.com/package/js-yaml/v/5.6.2) in scripts/vendor/js-yaml.

## Parallel reviews

Choose **Edit → Run in parallel** on a review to keep its settings and
add a second reviewer. Alternatively use **+ Step → Parallel review**.
Click a reviewer card for its name, agent, model and instructions. Use
the group’s **Edit → Add reviewer** for up to four reviewers. Removing
the second-to-last reviewer turns the group back into a regular review.

```yaml
version: 1
steps:
  - type: implement
  - type: check
    run: git diff --cached --check
  - type: parallel
    reviewers:
      - name: Behavior
        instructions: Look for regressions and edge cases.
      - name: Tests
        instructions: Check coverage of changed behavior.
  - type: publish
```

Each reviewer uses a separate read-only session on the same diff. All
start together and may incur simultaneous model charges. The worker waits
for everyone, then returns all blocking findings in configured order to
the implementer in one pass. The next round repeats checks and reviews.
After publication, each group posts one combined GitHub comment per round.
A failed or malformed review stops the flow for inspection. Separate
review steps still run sequentially.

## Running a flow

Click a run for its current step, round and activity. Times are relative to the
first worker event. Click any entry for details. **Use as draft** copies a run
into the editor without starting work. For published flows the last step records the handoff to
GitHub. Check the linked PR for later reviews and the merge status.

In the editor, confirm the local repository, describe the change and
enter a command that installs any needed dependencies and runs checks in a
fresh worktree. Review the confirmation before starting. Use a trusted
repository. The command runs on your machine as your account against
agent-written code. A Git worktree separates files but provides no sandbox.
When publishing, the request becomes the PR title. Automated findings and implementation
responses are published on GitHub using your Git identity and credentials.
Keep secrets out of prompts, test output, source and commit messages.

The default GitHub flow starts at the GitHub default branch. Each of up to three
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
