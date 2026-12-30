const ui = require("@opencode/ui")

const full = { w: "full" }
const line = { ...full, align: "center", gap: 8 }
const grow = { w: 0, grow: 1, minW: 0 }
const muted = "text-base"
const ink = "text-chrome"
const copy = (value, props) => ui.text(value, { size: 13, color: ink, ...props })
const small = (value, props) => copy(value, { size: 12, color: muted, ...props })
const heading = value => copy(value, { weight: "medium" })
const divider = () => ui.box({ ...full, h: 1, fill: "border-weak" })
const button = (text, onPress, variant = "neutral", other) => ui.button({ key: text, text, variant, onPress, ...other })
const symbol = (name, color) => ui.icon(name, { size: 15, color })
const stages = ["Preparing", "Implementing", "Testing", "Publishing", "Reviewing", "Human review"]
const names = ["Create worktree", "Implement", "Run checks", "Publish PR", "Independent review", "Human approval"]
const icons = ["branch", "code", "terminal", "github", "review", "circle-check"]

function progress(run) {
    const history = run.history || []
    const round = 1 + history.filter(item => item.stage === "Fixing").length
    const blocked = run.stage === "Needs you"
    const stage = blocked ? history.slice().reverse().find(item => stages.includes(item.stage) || item.stage === "Fixing")?.stage : run.stage
    const at = Math.max(0, stages.indexOf(stage === "Fixing" ? "Implementing" : stage))
    return { round, blocked, at }
}

function roadmap(run, live, edit) {
    const state = progress(run)
    const rows = stages.map((stage, i) => {
        const role = i === 1 ? "Implementer" : i === 4 ? "Reviewer" : ""
        const choice = run.agents?.[role] || {}
        const current = live && i === state.at
        const done = live && i < state.at
        const color = !live && role ? (i === 1 ? "status-info" : "status-success") : done ? "status-success" : current ? state.blocked ? "status-warning" : "status-info" : "icon-weak"
        const sub = ["Remote default branch", "", run.test || "Your test command", run.number ? "GitHub  #" + run.number : "GitHub · feature branch", "", "You decide whether to merge"]
        const title = i === 1 && state.round > 1 ? "Fix findings" : names[i]
        const note = role ? (choice.agent || "Default agent") + "  /  " + (choice.model || "Default model") : sub[i]
        return ui.row({ ...full, align: "start", gap: 10 }, [
            ui.col({ w: 26, align: "center" }, [
                ui.row({ w: 26, h: 26, radius: 13, align: "center", pl: 5.5, fill: !live && role ? (i === 1 ? "status-info-bg" : "status-success-bg") : done ? "status-success-bg" : current ? state.blocked ? "status-warning-bg" : "status-info-bg" : "surface-3" },
                    [symbol(done ? "check" : icons[i], color)]),
                i < 5 && ui.box({ w: 1, h: 27, fill: done ? "status-success" : "border-strong" }),
            ]),
            ui.col({ ...grow, gap: 3 }, [
                ui.row(line, [
                    copy(choice.name ? title + " · " + choice.name : title, { ...grow, weight: "medium", truncate: true, help: choice.instructions || title }),
                    current && small(state.blocked ? "Blocked" : i === 5 ? "Handed off" : "Running", { color }),
                    role && !live && button("Edit", () => edit(role), "ghost", { size: "small", help: "Configure or save " + role.toLowerCase() + " workflow" }),
                ]),
                small(note, { ...full, truncate: true, help: choice.instructions ? note + "\n" + choice.instructions : note }),
            ]),
        ])
    })
    return ui.col({ ...grow, gap: 12 }, [
        ui.row(line, [
            heading(live ? "Progress" : "Execution plan"),
            ui.spacer(),
            small(live ? "Round " + state.round + " of 3" : "6 steps"),
        ]),
        live && ui.row({ ...full, gap: 4 }, stages.map((_, i) => ui.box({ ...grow, radius: 2, h: 4,
            fill: i < state.at ? "status-success" : i > state.at ? "surface-3" : state.blocked ? "status-warning" : "status-info" }))),
        ui.col(full, rows),
        ui.row({ ...line, fill: "surface-2", radius: 8, pad: 10 }, [
            symbol("refresh", "icon-weak"),
            small("Failed checks and review findings return to the implementer. Up to 3 rounds.", { ...grow, wrap: true, lineHeight: 16 }),
        ]),
    ])
}

function form(draft, editors, library, browse) {
    const field = (key, label, placeholder, props) => ui.col({ ...full, gap: 6 }, [
        heading(label),
        ui.field({ key: "flow-" + key, editor: editors[key], placeholder, ...full, ...props }),
    ])
    return ui.col({ ...grow, gap: 15 }, [
        ui.row({ ...line, h: 24 }, [heading("Workflow template")]),
        ui.row({ ...line, radius: 7, fill: "surface-2", pad: 10, role: "button", hover: "surface-hover", onPress: library }, [
            symbol("branch-out", "icon-weak"), copy(draft.name || "GitHub review", { ...grow, truncate: true }), symbol("chevron-down", "icon-weak"),
        ]),
        ui.col({ ...full, gap: 6 }, [
            heading("GitHub project"),
            ui.row(line, [
                ui.field({ key: "flow-directory", editor: editors.directory, placeholder: "Local repository path", ...grow }),
                ui.button({ icon: "folder", help: "Browse for a repository", onPress: browse }),
            ]),
        ]),
        field("prompt", "Task", "What should the implementer change?", { multiline: true, h: 91 }),
        field("test", "Local checks", "npm ci && npm test", { mono: true }),
        small("Runs as your user in a fresh worktree. Include setup commands if needed.", { wrap: true, lineHeight: 16 }),
    ])
}

function elapsed(run, item) {
    const seconds = Math.max(0, Math.floor((item.at - run.history[0].at) / 1000))
    return seconds < 60 ? "+" + seconds + "s" : "+" + Math.floor(seconds / 60) + "m " + seconds % 60 + "s"
}

function activity(run, show) {
    return ui.col({ ...grow, gap: 10 }, [
        ui.row({ ...line, role: "button", onPress: () => show({ stage: "Task", detail: run.prompt }) }, [
            copy(run.prompt.split("\n")[0], { ...grow, truncate: true, weight: "medium" }),
            symbol("chevron-right", "icon-weak"),
        ]),
        small(run.directory, { ...full, truncate: true, help: run.directory }),
        divider(), heading("Activity"),
        ui.col({ ...full, maxH: 285, scrollY: true, gap: 3 }, run.history.slice().reverse().map((item, index) =>
            ui.col({ key: "event-" + (run.history.length - index), ...full, radius: 6, pad: 8, gap: 4, hover: "surface-hover", role: "button", onPress: () => show(item) }, [
                ui.row(line, [
                    copy(item.stage, { color: item.stage === "Needs you" ? "status-warning" : ink }),
                    ui.spacer(),
                    small(elapsed(run, item)),
                ]),
                item.detail && small(item.detail.split("\n")[0], { truncate: true, ...full }),
            ]))),
    ])
}

module.exports = function studio(ctx, env) {
    const App = ctx.GetService("App")
    const Dialog = ctx.GetService("Dialog")
    const System = ctx.GetService("System")
    const Toast = ctx.GetService("Toast")
    const editors = { directory: ctx.CreateEditor(""), prompt: ctx.CreateEditor(""), test: ctx.CreateEditor("") }
    let draft = null
    let selected = null
    const action = env.action

    async function library(kind, value) {
        const raw = await App.ReadDataFileAsync("workflows")
        const entries = raw ? JSON.parse(raw) : []
        if (!value) {
            const options = entries.filter(item => item.kind === kind).map(item => ({ label: item.name, value: item.name }))
            if (!options.length) return Toast.Info("No saved workflows yet")
            const name = await Dialog.SelectAsync({ title: "Load " + kind.toLowerCase(), options, placeholder: "Search workflows" })
            return entries.find(item => item.kind === kind && item.name === name)
        }
        const input = await Dialog.PromptAsync({ title: "Save " + kind.toLowerCase(), initial: value.name || "", placeholder: "Workflow name" })
        const name = input?.trim()
        if (!name) return
        const rest = entries.filter(item => item.kind !== kind || item.name !== name)
        if (rest.length !== entries.length && !await Dialog.ConfirmAsync({ title: "Replace " + name + "?" })) return
        const entry = { ...value, name, kind }
        const result = await App.WriteDataFileAsync("workflows", JSON.stringify([entry, ...rest]))
        if (!result.ok) throw Error(result.error)
        Toast.Success("Saved", name)
        return entry
    }

    function read() {
        return { ...draft, directory: editors.directory.Text().trim(), prompt: editors.prompt.Text().trim(), test: editors.test.Text().trim() }
    }

    async function template(save) {
        const entry = await library("Template", save ? { name: draft.name, agents: draft.agents, test: read().test } : null)
        if (!entry?.name) return
        draft = { name: entry.name, agents: entry.agents }
        editors.test.SetText(entry.test)
        env.changed.Fire()
    }

    async function edit(role) {
        const current = draft.agents[role] || {}
        const build = role === "Implementer"
        const mode = await Dialog.SelectAsync({ title: role + " workflow", body: env.describe(current),
            options: [
                { value: "edit", label: "Choose agent and model" },
                { value: "focus", label: "Instructions", description: current.instructions || "Optional guidance for this role" },
                { value: "save", label: "Save workflow", description: build ? "Include agent, instructions and checks" : "Include agent and review instructions" },
                { value: "load", label: "Load saved workflow" },
            ] })
        if (!mode) return
        if (mode === "edit") {
            const choice = await env.choose(role, current, read().directory)
            if (!choice) return
            draft.agents[role] = { ...current, ...choice, name: "" }
        } else if (mode === "focus") {
            const instructions = await Dialog.PromptAsync({ title: role + " instructions", initial: current.instructions || "" })
            if (instructions == null) return
            draft.agents[role] = { ...current, instructions, name: "" }
        } else {
            const value = { ...current, test: build ? read().test : "" }
            const item = await library(role, mode === "save" ? value : null)
            if (!item?.name) return
            draft.agents[role] = item
            if (build) editors.test.SetText(item.test)
        }
        draft.name = ""
        env.changed.Fire()
    }

    function detail(run) {
        selected = run.id
        if (!Dialog.IsOpen("studio")) Dialog.Open("studio")
        env.changed.Fire()
    }

    async function browse() {
        const path = await ctx.GetService("Workspace").PickDirectoryAsync({ title: "GitHub project" })
        if (path) editors.directory.SetText(path)
    }

    async function submit() {
        const data = read()
        if (!data.directory || !data.prompt || !data.test) return Toast.Error("Enter a project, task and check command")
        const run = await env.launch(data)
        if (run?.id) detail(run)
    }

    function reuse(run) {
        selected = null
        draft = { name: run.name, agents: JSON.parse(JSON.stringify(run.agents || {})) }
        editors.directory.SetText(run.directory)
        editors.prompt.SetText(run.prompt)
        editors.test.SetText(run.test)
        env.changed.Fire()
    }

    function footer(run) {
        if (!run) return [
            button("Save template", action(() => template(true)), "ghost"),
            ui.spacer(), button("Cancel", () => Dialog.Close()), button("Review and start", action(submit), "contrast"),
        ]
        return [
            button("Use as draft", () => reuse(run), "ghost"),
            run.tree && button("Worktree", () => System.OpenPath(run.tree)),
            env.active(run) && button("Stop", action(() => env.stop(run)), "ghost"),
            ui.spacer(),
            button("Close", () => Dialog.Close()),
            run.url?.startsWith("https://github.com/") && button("Open PR", () => System.OpenExternal(run.url), "contrast"),
        ]
    }

    ctx.AddDialog({
        id: "studio", size: "large", title: "Flows",
        render(view) {
            const run = selected && env.find(selected)
            if (!run && !draft) return null
            const key = [env.changed.Version(), editors.test.Version(), editors.prompt.Version(), editors.directory.Version()].join("-")
            return view.Memo("flow-editor", key, () => ui.col(full, [
                ui.row({ ...line, pad: 18 }, [
                    symbol("branch-out", "icon-weak"),
                    copy(run ? "Flow details" : "New flow", { size: 16, weight: "medium" }),
                    ui.spacer(),
                    small(run ? run.stage : "GitHub", { color: ink }),
                ]),
                divider(),
                ui.row({ key: run ? "live" : "draft", ...full, pad: 20, gap: 24, align: "start" }, [
                    run ? activity(run, actionItem => task.spawn(() => Dialog.AlertAsync({ title: actionItem.stage, body: actionItem.detail || run.prompt }))) : form(draft, editors, action(() => template(false)), action(browse)),
                    roadmap(run || read(), !!run, role => action(() => edit(role))()),
                ]),
                divider(),
                ui.row({ key: run ? "live-actions" : "draft-actions", ...line, pad: 16 }, footer(run)),
            ]))
        },
    })

    return {
        detail,
        async start() {
            const directory = env.directory()
            selected = null
            draft = { agents: await env.preferences() }
            editors.directory.SetText(directory)
            editors.prompt.SetText("")
            editors.test.SetText(env.lastTest(directory))
            Dialog.Open("studio")
            env.changed.Fire()
        },
    }
}
