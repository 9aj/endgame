# Endgame

Endgame is my personal fork of [OpenCode](https://github.com/anomalyco/opencode), an open-source AI coding agent.

I use the desktop app to build and run multi-agent workflows. In [Flow Studio](packages/desktop/plugins/flows), I can assign an agent and model to each role, preview a workflow, save it for later, and track its progress as it runs.

See the [desktop build guide](packages/desktop/README.md) to run this fork from source.

## Credits and license

Thanks to the OpenCode team and contributors for the original project. I maintain Endgame independently.

[MIT License](LICENSE) · Copyright (c) 2025 opencode

## Reviewing upstream changes

From a clean checkout, run `pwsh script/upstream.ps1` to prepare a review branch from OpenCode's `dev` branch. Review the diff, resolve conflicts, and commit the merge locally. With Git credentials for github.com, run `pwsh script/upstream.ps1 -Publish` to open a PR against `master`. Neither step updates the installed app or merges the PR.
