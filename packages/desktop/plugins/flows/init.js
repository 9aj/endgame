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
    let folded = false
    let directory = ""
    const active = run => run.stage !== "Human review" && run.stage !== "Needs you"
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
        if (JSON.stringify(next) === JSON.stringify(runs)) return
        runs = next
        changed.Fire()
    }

    async function poll() {
        if (stopped) return
        try {
            await refresh()
        } catch (error) {
            Toast.Error("Cannot read flows", String(error))
        }
        if (!stopped) task.delay(runs.some(active) ? 4 : 30, poll)
    }

    const roles = ["Implementer", "Reviewer"]

    async function preferences() {
        const data = await App.ReadDataFileAsync("agents")
        return data ? JSON.parse(data) : {}
    }

    function describe(choice) {
        return (choice?.agent || "Default agent") + " · " + (choice?.model || "Default model")
    }

    function summary(agents) {
        return roles.map(role => role + "  " + describe(agents?.[role])).join("\n")
    }

    async function configure() {
        const agents = await preferences()
        const role = await Dialog.SelectAsync({
            title: "Flow agents",
            body: "Defaults for new flows on this desktop. Each review starts in a fresh session.",
            options: roles.map(value => ({ value, label: value, description: describe(agents[value]) })),
        })
        if (!role) return
        const current = agents[role] || {}
        const agent = await chooseAgent(role, current)
        if (agent == null) return
        const model = await chooseModel(role, current)
        if (model == null) return
        agents[role] = { agent, model }
        const result = await App.WriteDataFileAsync("agents", JSON.stringify(agents))
        if (!result.ok) return Toast.Error("Cannot save agents", result.error)
        Toast.Success(role + " saved", describe(agents[role]))
    }

    async function chooseAgent(role, current) {
        const server = ctx.GetService("Server")
        const options = [{ value: "auto", label: "Default agent" }]
        if (server.IsLocal()) {
            const response = await server.RequestAsync("GET", "/api/agent", null, { directory, timeout: 5 })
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

    async function start() {
        const folder = await Dialog.PromptAsync({ title: "GitHub project", initial: directory,
            body: "Local checkout with a GitHub origin. The flow starts from its remote default branch.", confirmLabel: "Continue" })
        if (!folder || !folder.trim()) return
        directory = folder.trim()
        const prompt = await Dialog.PromptAsync({ title: "New flow", placeholder: "What should change?", confirmLabel: "Continue" })
        if (!prompt || !prompt.trim()) return
        const test = await Dialog.PromptAsync({ title: "Local checks", initial: runs.find(r => r.directory === directory)?.test || "", placeholder: "npm ci && npm test",
            body: "Enter a trusted command for a fresh worktree. It runs after each edit.", confirmLabel: "Continue" })
        if (!test || !test.trim()) return
        const cli = App.Arg("flows-cli") ? { program: App.Arg("flows-cli"), args: [] } : App.CliCommand()
        if (!cli) return Toast.Error("OpenCode CLI unavailable")
        const agents = await preferences()
        if (!await Dialog.ConfirmAsync({ title: "Start GitHub flow?", confirmLabel: "Start flow",
            body: directory + "\n" + prompt + "\n\n" + summary(agents) + "\n\nRun " + test + " on generated code as your user. Push changes, use the request as the PR title and post automated comments as you. Up to three rounds. You decide whether to merge." })) return
        const id = System.RandomId()
        const run = { id, directory, prompt: prompt.trim(), test, cli, agents, stage: "Starting", started: System.Now(), history: [], reviewers: [] }
        const result = await App.WriteDataFileAsync(path(id), JSON.stringify(run))
        if (!result.ok) return Toast.Error("Cannot save flow", result.error)
        const child = Process.Spawn({ program: App.Arg("flows-node") || "node", args: [worker, "--state", App.PluginDataDir() + "/" + path(id)], detached: true })
        child.Exited.Once(async exit => {
            if (exit.error || exit.code) Toast.Error("Flow worker failed", exit.error || "Check the Node.js installation.")
            await refresh()
        })
        await refresh()
        Toast.Info("Flow started", run.prompt)
    }

    async function detail(run) {
        const options = []
        if (run.url) options.push({ value: "pr", label: "Review on GitHub", description: run.url })
        if (run.tree) options.push({ value: "tree", label: "Open worktree", description: run.tree })
        if (active(run)) options.push({ value: "stop", label: "Stop after current command" })
        for (const item of run.history) options.push({ value: String(options.length), label: item.stage, description: item.detail })
        if (!options.length) return Toast.Info(run.stage, run.prompt)
        const pick = await Dialog.SelectAsync({ title: run.stage, body: run.prompt + "\n\n" + summary(run.agents), options })
        if (pick === "pr" && run.url.startsWith("https://github.com/")) System.OpenExternal(run.url)
        if (pick === "tree") System.OpenPath(run.tree)
        if (pick === "stop") {
            const result = await App.WriteDataFileAsync(path(run.id) + ".stop", "stop")
            if (!result.ok) Toast.Error("Cannot stop flow", result.error)
        }
        if (pick && options[Number(pick)]) {
            const step = options[Number(pick)]
            await Dialog.AlertAsync({ title: step.label, body: step.description || run.prompt })
        }
    }

    async function all() {
        const id = await Dialog.SelectAsync({ title: "Flows", options: runs.map(r => ({ value: r.id, label: r.prompt, description: r.stage })) })
        const run = runs.find(r => r.id === id)
        if (run) await detail(run)
    }

    function action(fn) {
        return () => task.spawn(async () => {
            try { await fn() } catch (error) { Toast.Error("Flow unavailable", String(error)) }
        })
    }

    ctx.Disposing.Connect(() => { stopped = true })
    if (worker) task.defer(poll)
    ctx.AddCommand({ id: "new", title: "New flow", hidden: () => !worker, run: action(start) })
    ctx.AddSlot({
        id: "flows", at: "sidebar.section",
        render(view, props) {
            if (!worker) return null
            if (props.directory) directory = props.directory
            const row = { w: "full", minH: 28, px: 8, gap: 6, radius: 6, hover: "surface-hover", role: "button" }
            const label = { size: 13, color: "text-chrome", grow: 1, minW: 0, truncate: true }
            return view.Memo("flows", changed.Version(), () => ui.col({ w: "full", gap: 2 }, [
                ui.row({ w: "full" }, [
                    ui.row({ ...row, w: 0, grow: 1, onPress: () => { folded = !folded; changed.Fire() } }, [
                        ui.text(folded ? "›  Flows" : "⌄  Flows", { ...label, weight: "medium" }),
                    ]),
                    ui.row({ ...row, w: 30, help: "Configure flow agents", onPress: action(configure) }, [ui.icon("settings-gear", { size: 14, color: "icon-weak" })]),
                    ui.row({ ...row, w: 30, help: "New flow", onPress: action(start) }, [ui.text("+", { size: 17, color: "text-chrome" })]),
                ]),
                !folded && !runs.length && ui.row({ ...row, onPress: action(start) }, [ui.text("Start a flow", { ...label, color: "text-weak" })]),
                ...(!folded ? runs.slice(0, 4).map(run => ui.row({ ...row, key: run.id, onPress: action(() => detail(run)) }, [
                    ui.text(run.prompt, label),
                    ui.text(run.stage, { size: 11, color: active(run) ? "text-weak" : "text-interactive", noWrap: true }),
                ])) : []),
                !folded && runs.length > 4 && ui.row({ ...row, onPress: action(all) }, [ui.text("All flows (" + runs.length + ")", label)]),
            ]))
        },
    })
})
