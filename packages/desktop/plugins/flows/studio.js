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
const spec = require("./definition.js")

function branches(step, index, run, current, edit) {
    const cards = step.reviewers.map((role, i) => {
        const event = run?.history.slice().reverse().find(e => e.step === index && e.reviewer === i && e.round === run.round)
        const state = event?.stage || (current ? run.stage === "Needs you" ? "Stopped" : "Running" : "")
        const name = role.name || "Reviewer " + (i + 1)
        const model = role.model || "Default model"
        const agent = role.agent || "Default agent"
        return ui.col({ ...grow, key: "reviewer-" + i, radius: 7, gap: 2, pad: 6, fill: "surface-2",
            help: [name, agent, model, role.instructions, event?.detail].filter(Boolean).join("\n"),
            ...(edit ? { role: "button", hover: "surface-hover", onPress: () => edit(index, i) } : {}),
        }, [
            ui.row({ ...line, gap: 3 }, [
                symbol(state === "Clear" ? "check" : "review", state === "Clear" ? "status-success" : "status-info"),
                copy(name, { ...grow, weight: "medium", truncate: true }),
                edit && symbol("chevron-right", "icon-weak"),
            ]),
            small(agent, { ...full, truncate: true }),
            small(model, { ...full, truncate: true }),
            state && small(state, { color: state === "Running" ? "status-info" : state === "Clear" ? "status-success" : "status-warning" }),
        ])
    })
    return ui.col({ ...full, gap: 5, pb: 10 }, [
        ui.row({ ...line, gap: 5 }, cards.slice(0, 2)),
        cards.length > 2 && ui.row({ ...line, gap: 5 }, cards.slice(2)),
        ui.row({ ...line, gap: 5 }, [symbol("branch", "icon-weak"), small("Combine all findings")]),
    ])
}

function roadmap(run, live, edit, add) {
    const plan = run.workflow || spec.from(run)
    const remote = plan.steps.some(s => s.type === "publish")
    const compact = plan.steps.some(s => s.reviewers)
    const entries = [{ type: "prepare" }, ...plan.steps, { type: "finish" }]
    const blocked = run.stage === "Needs you"
    const round = run.round || 1 + (run.history || []).filter(item => item.stage === "Fixing").length
    const old = ["Preparing", "Implementing", "Testing", "Publishing", "Reviewing", "Human review"]
    const last = blocked ? run.history.slice().reverse().find(item => old.includes(item.stage))?.stage : run.stage
    const at = run.step == null ? Math.max(0, old.indexOf(last)) : run.step + 1
    const rows = entries.map((step, i) => {
        const info = spec.types[step.type]
        const role = info?.[2]
        const current = live && i === at
        const done = live && (i < at || run.stage === "Complete")
        const color = !live && role ? (step.type === "review" ? "status-success" : "status-info") : done ? "status-success" : current ? blocked ? "status-warning" : "status-info" : "icon-weak"
        const title = info ? info[0] : i === 0 ? "Create worktree" : remote ? "Human approval" : "Finish locally"
        const icon = info ? info[1] : i === 0 ? "branch" : "circle-check"
        const note = role ? (step.agent || "Default agent") + " / " + (step.model || "Default model")
            : i === 0 ? remote ? "Remote default branch" : "Local HEAD"
            : !info ? remote ? "You decide whether to merge" : "No GitHub publication"
            : step.type === "check" ? step.run || "Enter a command" : run.number ? "GitHub #" + run.number : "GitHub · feature branch"
        return ui.row({ ...full, align: "start", gap: 10, key: "step-" + i + step.type }, [
            ui.col({ w: 26, align: "center" }, [
                ui.row({ w: 26, h: 26, radius: 13, align: "center", pl: 5.5, fill: done ? "status-success-bg" : current ? blocked ? "status-warning-bg" : "status-info-bg" : "surface-3" },
                    [symbol(done ? "check" : icon, color)]),
                i < entries.length - 1 && ui.box({ w: 1, h: step.reviewers ? 32 + Math.ceil(step.reviewers.length / 2) * (live ? 85 : 67) : compact ? i === 0 ? 7 : 17 : 27, fill: done ? "status-success" : "border-strong" }),
            ]),
            ui.col({ ...grow, gap: 3 }, [
                ui.row(line, [
                    copy(step.name ? title + " · " + step.name : step.reviewers ? title + " · " + step.reviewers.length : title, { ...grow, weight: "medium", truncate: true, help: step.instructions || title }),
                    current && small(blocked ? "Blocked" : done ? "Done" : !info && i ? "Handed off" : "Running", { color }),
                    info && edit && !live && button("Edit", () => edit(i - 1), "ghost", { size: "small" }),
                ]),
                (!compact || !!info) && !step.reviewers && small(note, { ...full, truncate: true, help: step.instructions ? note + "\n" + step.instructions : note }),
                step.reviewers && branches(step, i - 1, live ? run : null, current, edit),
            ]),
        ])
    })
    return ui.col({ ...grow, gap: 12 }, [
        ui.row(line, [
            heading(live ? "Progress" : "Execution plan"), ui.spacer(),
            live ? small("Round " + round + " of " + plan.rounds) : !add ? small("Last applied") : button("+ Step", add, "ghost", { size: "small" }),
        ]),
        live && ui.row({ ...full, gap: 4 }, entries.map((_, i) => ui.box({ ...grow, radius: 2, h: 4,
            fill: i < at || run.stage === "Complete" ? "status-success" : i > at ? "surface-3" : blocked ? "status-warning" : "status-info" }))),
        ui.col({ ...full, maxH: 315, scrollY: true }, rows),
        ui.row({ ...line, fill: "surface-2", radius: 8, pad: 10 }, [
            symbol("refresh", "icon-weak"),
            small(plan.rounds > 1 && plan.steps.some(s => s.type === "implement") ? "Failed checks or findings after implementation can restart it. Up to " + plan.rounds + " rounds." : "Runs once. Stops on failed checks or findings.", { ...grow, wrap: true, lineHeight: 16 }),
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
            symbol("branch-out", "icon-weak"), copy(draft.name || "Custom workflow", { ...grow, truncate: true }), symbol("chevron-down", "icon-weak"),
        ]),
        ui.col({ ...full, gap: 6 }, [
            heading("Project folder"),
            ui.row(line, [
                ui.field({ key: "flow-directory", editor: editors.directory, placeholder: "Local repository path", ...grow }),
                ui.button({ icon: "folder", help: "Browse for a repository", onPress: browse }),
            ]),
        ]),
        field("prompt", "Task", "What should this workflow do?", { multiline: true, h: 91 }),
        draft.workflow.steps.some(s => s.type === "check") && field("test", "First check", "npm ci && npm test", { mono: true }),
        small("Edit steps on the right or use YAML. Commands run in a fresh worktree as your user.", { wrap: true, lineHeight: 16 }),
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

    const codec = spec.codec(ctx)
    const yaml = ctx.CreateEditor("")
    let editing = false
    let error = ""

    function read() {
        const workflow = spec.from(draft)
        const test = workflow.steps.find(step => step.type === "check")
        if (test) test.run = editors.test.Text().trim()
        return { name: draft.name, workflow, directory: editors.directory.Text().trim(), prompt: editors.prompt.Text().trim(), test: test?.run || "" }
    }

    function setPlan(workflow, name) {
        draft = { name, workflow }
        editors.test.SetText(workflow.steps.find(step => step.type === "check")?.run || "")
        error = ""
        env.changed.Fire()
    }

    async function template(save) {
        const data = read()
        if (save) await codec.convert("parse", JSON.stringify(data.workflow))
        const entry = await library("Template", save ? { name: draft.name, workflow: data.workflow } : null)
        if (entry?.name) setPlan(spec.from(entry), entry.name)
    }

    async function source(mode) {
        if (mode === "save") return codec.save(yaml.Text())
        if (mode === "open") {
            const data = await codec.open()
            if (data) {
                yaml.SetText(data.yaml)
                error = ""
                env.changed.Fire()
            }
            return
        }
        if (!editing) {
            const data = await codec.convert("format", JSON.stringify(read().workflow))
            yaml.SetText(data.yaml)
            editing = true
        } else {
            if (mode !== "discard") {
                try {
                    const data = await codec.convert("parse", yaml.Text())
                    setPlan(data.plan, "")
                } catch (e) {
                    error = String(e).slice(0, 165)
                    env.changed.Fire()
                    return
                }
            }
            editing = false
        }
        error = ""
        env.changed.Fire()
    }

    function pair(first) {
        return { type: "parallel", reviewers: [
            first || { name: "Behavior", instructions: "Check behavior, edge cases and regressions." },
            { name: "Tests", instructions: "Identify missing tests for changed behavior." },
        ] }
    }

    async function add() {
        const plan = read().workflow
        if (plan.steps.length >= 12) return Toast.Info("Up to 12 steps")
        const choices = Object.keys(spec.types).filter(type => !["implement", "publish"].includes(type) || !plan.steps.some(s => s.type === type))
        const type = await Dialog.SelectAsync({ title: "Add step", placeholder: "Search steps", options: choices.map(value => ({ value, label: spec.types[value][0] })) })
        if (!type) return
        const step = type === "parallel" ? pair() : { type }
        if (type === "check") {
            const command = await Dialog.PromptAsync({ title: "Check command" })
            if (!command?.trim()) return
            step.run = command.trim()
        }
        const publish = plan.steps.findIndex(item => item.type === "publish")
        const index = type === "plan" ? 0 : type === "implement" ? plan.steps.filter(s => s.type === "plan").length :
            type === "check" && publish >= 0 ? publish : plan.steps.length
        plan.steps.splice(index, 0, step)
        setPlan(plan, "")
    }

    async function edit(parent, child) {
        const plan = read().workflow
        const nested = child != null
        const steps = nested ? plan.steps[parent].reviewers : plan.steps
        const index = nested ? child : parent
        const step = steps[index]
        const info = spec.types[nested ? "review" : step.type]
        const role = info[2]
        const build = step.type === "implement"
        const options = []
        if (step.type === "review") options.push({ value: "pair", label: "Run in parallel", description: "Keep this reviewer and add a second one" })
        if (step.reviewers?.length < 4) options.push({ value: "add", label: "Add reviewer" })
        if (role) options.push({ value: "edit", label: "Choose agent and model" },
            { value: "focus", label: "Instructions", description: step.instructions || "Optional guidance for this step" },
            { value: "save", label: "Save workflow" }, { value: "load", label: "Load saved workflow" })
        if (step.type === "check") options.push({ value: "run", label: "Edit command" })
        options.push({ value: "name", label: "Rename" })
        if (index) options.push({ value: "up", label: "Move up" })
        if (index < steps.length - 1) options.push({ value: "down", label: "Move down" })
        if (steps.length > 1) options.push({ value: "remove", label: nested ? "Remove reviewer" : "Remove step" })
        const mode = await Dialog.SelectAsync({ title: step.name || info[0], body: role ? env.describe(step) : step.run, options, placeholder: "Step actions" })
        if (!mode) return
        if (mode === "pair") {
            steps[index] = pair(spec.role(undefined, step))
        } else if (mode === "add") {
            step.reviewers.push({})
        } else if (mode === "edit") {
            const choice = await env.choose(role, step, read().directory)
            if (!choice) return
            steps[index] = { ...step, ...choice }
        } else if (mode === "save" || mode === "load") {
            const item = await library(role, mode === "save" ? { ...step, test: build ? read().test : "" } : null)
            if (!item?.name) return
            steps[index] = spec.role(step.type, item)
            const test = steps.find(s => s.type === "check")
            if (build && item.test && test) test.run = item.test
        } else if (mode === "up" || mode === "down") {
            steps.splice(index, 1)
            steps.splice(index + (mode === "up" ? -1 : 1), 0, step)
        } else if (mode === "remove") {
            steps.splice(index, 1)
            if (nested && steps.length === 1) plan.steps[parent] = spec.role("review", steps[0])
        } else {
            const key = mode === "focus" ? "instructions" : mode
            const value = await Dialog.PromptAsync({ title: info[0] + " · " + key, initial: step[key] || "" })
            if (value == null) return
            step[key] = value.trim()
        }
        setPlan(plan, "")
    }

    function detail(run) {
        editing = false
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
        if (!data.directory || !data.prompt) return Toast.Error("Enter a project and task")
        await codec.convert("parse", JSON.stringify(data.workflow))
        const run = await env.launch(data)
        if (run?.id) detail(run)
    }

    function reuse(run) {
        selected = null
        setPlan(spec.from(run), run.name)
        editors.directory.SetText(run.directory)
        editors.prompt.SetText(run.prompt)
        env.changed.Fire()
    }

    function footer(run) {
        if (editing) return [button("Discard", action(() => source("discard"))), ui.spacer(), button("Apply YAML", action(() => source("apply")), "contrast")]
        if (!run) return [
            button("YAML", action(() => source("edit")), "neutral"),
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
            const key = [env.changed.Version(), yaml.Version(), editors.test.Version(), editors.prompt.Version(), editors.directory.Version()].join("-")
            return view.Memo("flow-editor", key, () => ui.col(full, [
                ui.row({ ...line, pad: 18 }, [
                    symbol("branch-out", "icon-weak"),
                    copy(run ? "Flow details" : editing ? "Edit YAML" : "New flow", { size: 16, weight: "medium" }),
                    ui.spacer(),
                    small(run ? run.stage : draft.workflow.steps.some(s => s.type === "publish") ? "GitHub" : "Local only", { color: ink }),
                ]),
                divider(),
                ui.row({ key: run ? "live" : editing ? "source" : "draft", ...full, pad: 20, gap: 24, align: "start" }, [
                    run ? activity(run, actionItem => task.spawn(() => Dialog.AlertAsync({ title: actionItem.stage, body: actionItem.detail || run.prompt }))) : editing ? spec.source(yaml, error, action(() => source("open")), action(() => source("save"))) : form(draft, editors, action(() => template(false)), action(browse)),
                    roadmap(run || read(), !!run, editing ? null : (index, child) => action(() => edit(index, child))(), editing ? null : action(add)),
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
            editing = false
            setPlan(spec.from({ agents: await env.preferences(), test: env.lastTest(directory) }), "GitHub review")
            editors.directory.SetText(directory)
            editors.prompt.SetText("")
            Dialog.Open("studio")
            env.changed.Fire()
        },
    }
}
