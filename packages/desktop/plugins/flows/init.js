const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

module.exports = plugin.defineWindow((ctx) => {
    const App = ctx.GetService("App")
    const worker = App.Arg("flows")

    const Process = ctx.GetService("Process")
    const Dialog = ctx.GetService("Dialog")
    const System = ctx.GetService("System")
    const Toast = ctx.GetService("Toast")
    const changed = ctx.CreateSignal()
    let runs = []
    let stopped = false
    let loaded = false
    let directory = ""
    const attention = run => run.stage === "Human review" || run.stage === "Needs you"
    const active = run => !attention(run) && run.stage !== "Complete"
    const counts = ctx.CreateSignal()
    let running = 0
    let waiting = 0
    const path = id => id + ".json"

    async function refresh() {
        const files = (await App.ListDataDirAsync("")) || []
        const next = []
        for (const file of files) {
            if (!file.name.endsWith(".json")) continue
            const text = await App.ReadDataFileAsync(file.name)
            if (!text) continue
            const run = JSON.parse(text)
            if (!run || path(run.id) !== file.name) continue
            if (active(run) && System.Now() - run.started > (run.stage === "Starting" ? 30000 : 3660000)) {
                run.stage = "Needs you"
                run.history.push({ stage: "Worker unavailable", detail: "Check Node.js, the CLI and the saved worktree." })
            }
            const prior = runs.find(item => item.id === run.id)
            if (prior && active(prior) && !active(run)) Toast.Info(run.stage, run.prompt)
            next.push(run)
        }
        next.sort((a, b) => b.started - a.started)
        if (loaded && JSON.stringify(next) === JSON.stringify(runs)) return
        const live = next.filter(active).length
        const pending = next.filter(attention).length
        if (!loaded || live !== running || pending !== waiting) {
            running = live
            waiting = pending
            counts.Fire()
        }
        loaded = true
        runs = next
        changed.Fire()
    }

    let timer
    async function poll() {
        if (stopped) return
        try {
            await refresh()
        } catch (error) {
            Toast.Error("Cannot read flows", String(error))
        }
        if (!stopped) timer = task.delay(runs.some(active) ? 3 : 30, poll)
    }

    const roles = ["Implementer", "Reviewer"]

    async function preferences() {
        const data = await App.ReadDataFileAsync("agents")
        return data ? JSON.parse(data) : {}
    }

    function describe(choice) {
        return (choice?.agent || "Default agent") + " · " + (choice?.model || "Default model")
    }

    async function configure() {
        const agents = await preferences()
        const role = await Dialog.SelectAsync({
            title: "Flow agents",
            body: "Defaults for new flows on this desktop. Each review starts in a fresh session.",
            options: roles.map(value => ({ value, label: value, description: describe(agents[value]) })),
        })
        if (!role) return
        const choice = await choose(role, agents[role] || {}, directory)
        if (!choice) return
        agents[role] = choice
        const result = await App.WriteDataFileAsync("agents", JSON.stringify(agents))
        if (!result.ok) return Toast.Error("Cannot save agents", result.error)
        Toast.Success(role + " saved", describe(agents[role]))
    }

    async function choose(role, current, folder) {
        const agent = await chooseAgent(role, current, folder)
        if (agent == null) return
        const model = await chooseModel(role, current)
        if (model == null) return
        return { agent, model }
    }

    async function chooseAgent(role, current, folder) {
        const server = ctx.GetService("Server")
        const options = [{ value: "auto", label: "Default agent" }]
        if (server.IsLocal()) {
            const response = await server.RequestAsync("GET", "/api/agent", null, { directory: folder, timeout: 5 })
            const list = response.json?.data || response.json
            if (response.ok && Array.isArray(list)) {
                for (const item of list) {
                    if (!item.hidden && item.mode !== "subagent") {
                        options.push({ value: "id:" + item.id, label: item.name, description: item.id })
                    }
                }
            }
        }
        options.push({ value: "custom", label: "Enter agent ID…" })
        const pick = await Dialog.SelectAsync({
            title: role + " agent", placeholder: "Search agents", options, value: current.agent ? "id:" + current.agent : "auto",
            body: role === "Reviewer" ? "Review sessions have read-only tool permissions." : "Choose an agent that can edit files.",
        })
        if (!pick) return null
        if (pick === "auto") return ""
        if (pick !== "custom") return pick.slice(3)
        const id = await Dialog.PromptAsync({ title: "Agent ID", initial: current.agent || "" })
        if (!id || !id.trim()) return null
        if (id.trim().startsWith("-")) throw Error("Invalid agent ID")
        return id.trim()
    }

    async function chooseModel(role, current) {
        const models = ctx.GetService("Models").List().map(item => ({
            value: item.providerId + "/" + item.modelId, label: item.name, description: item.providerName || item.providerId,
        }))
        const model = await Dialog.SelectAsync({
            title: role + " model", placeholder: "Search models", value: current.model || "auto",
            options: [{ value: "auto", label: "Default model" }, ...models, { value: "custom", label: "Enter provider/model…" }],
        })
        if (!model) return null
        if (model === "auto") return ""
        if (model !== "custom") return model
        const ref = await Dialog.PromptAsync({ title: "Provider/model", initial: current.model || "" })
        if (!ref || !ref.trim()) return null
        if (!/^[^\s/-][^\s/]*\/\S+$/.test(ref.trim())) throw Error("Use provider/model")
        return ref.trim()
    }

    async function launch(data) {
        const { directory, prompt, workflow } = data
        const cli = App.Arg("flows-cli") ? { program: App.Arg("flows-cli"), args: [] } : App.CliCommand()
        if (!cli) return Toast.Error("OpenCode CLI unavailable")
        if (!await Dialog.ConfirmAsync({ title: "Start flow?", confirmLabel: "Start flow",
            body: directory + "\n" + prompt + "\n\n" + require("./definition.js").summary(workflow) })) return
        const id = System.RandomId()
        const run = { ...data, id, cli, stage: "Starting", started: System.Now(), history: [], reviewers: [] }
        const result = await App.WriteDataFileAsync(path(id), JSON.stringify(run))
        if (!result.ok) return Toast.Error("Cannot save flow", result.error)
        const child = Process.Spawn({ program: App.Arg("flows-node") || "node", args: [worker, "--state", App.PluginDataDir() + "/" + path(id)], detached: true })
        child.Exited.Once(async exit => {
            if (exit.error || exit.code) Toast.Error("Flow worker failed", exit.error || "Check the Node.js installation.")
            await refresh()
        })
        await refresh()
        if (timer) timer.cancel()
        timer = task.delay(1, poll)
        return run
    }

    async function stop(run) {
        if (!await Dialog.ConfirmAsync({ title: "Stop after the current command?", body: run.prompt })) return
        const result = await App.WriteDataFileAsync(path(run.id) + ".stop", "stop")
        if (!result.ok) Toast.Error("Cannot stop flow", result.error)
    }

    const studio = require("./studio.js")(ctx, {
        action, active, changed, choose, describe, launch, preferences, stop,
        directory: () => directory,
        find: id => runs.find(item => item.id === id),
        lastTest: folder => runs.find(item => item.directory === folder)?.test || "",
    })

    function action(fn) {
        return () => task.spawn(async () => {
            try { await fn() } catch (error) { Toast.Error("Flow unavailable", String(error)) }
        })
    }

    ctx.Disposing.Connect(() => { stopped = true })
    if (worker) task.defer(poll)
    ctx.AddCommand({ id: "new", title: "New flow", hidden: () => !worker, run: action(studio.start) })
    function badge(icon, value, label, tone) {
        const color = value ? tone : "text-weak"
        const help = label + ": " + value
        return ui.row({ align: "center", gap: 4, help, label: help }, [
            ui.icon(icon, { size: 13, color }),
            ui.text(String(value), { size: 12, weight: "medium", color, noWrap: true }),
        ])
    }

    for (const id of ["running", "attention"]) {
        ctx.AddSlot({
            id, at: "sidebar.section",
            render(view) {
                if (!worker) return null
                return view.Memo(id, counts.Version(), () => {
                    if (!loaded) return ui.box({ w: 0, h: 0 })
                    return id === "running" ? badge("refresh", running, "Running", "status-info")
                        : badge("circle-exclamation", waiting, "Needs attention", "status-warning")
                })
            },
        })
    }
    let selection
    function select(tab, revision) {
        selection = { tab, revision }
        changed.Fire()
    }
    const dashboard = require("./dashboard.js")
    ctx.AddSlot({
        id: "flows", at: "home.main",
        render(view, props) {
            if (!worker) return null
            directory = props.directory || ""
            const tab = selection && selection.revision === props.revision ? selection.tab : props.tab || "All"
            return view.Memo("flows", changed.Version() + "-" + props.revision, () => dashboard({
                tab, select: value => select(value, props.revision),
                runs, loaded, active, attention, configure: action(configure), start: action(studio.start),
                open: run => action(() => studio.detail(run)),
            }))
        },
    })
})
