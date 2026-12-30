const ui = require("@opencode/ui")

const types = {
    plan: ["Plan", "checklist", "Planner"],
    implement: ["Implement", "code", "Implementer"],
    check: ["Run checks", "terminal"],
    review: ["Independent review", "review", "Reviewer"],
    parallel: ["Parallel review", "branch-out"],
    publish: ["Publish PR", "github"],
}

function role(type, data) {
    const choice = data || {}
    return { type, name: choice.name, agent: choice.agent, model: choice.model, instructions: choice.instructions }
}

function from(run) {
    if (run.workflow) return JSON.parse(JSON.stringify(run.workflow))
    return { version: 1, rounds: 3, steps: [
        role("implement", run.agents?.Implementer), { type: "check", run: run.test || "" },
        { type: "publish" }, role("review", run.agents?.Reviewer),
    ] }
}

function summary(plan) {
    const describe = role => (role.agent || "Default agent") + " / " + (role.model || "Default model") + (role.instructions ? "\n" + role.instructions : "")
    const steps = plan.steps.map((step, i) => {
        const info = types[step.type]
        const who = step.reviewers ? "\n" + step.reviewers.map((r, j) => "  " + (r.name || "Reviewer " + (j + 1)) + " · " + describe(r)).join("\n")
            : info[2] ? " · " + describe(step) : ""
        return (i + 1) + ". " + info[0] + who + (step.run ? "\n" + step.run : "")
    })
    const remote = plan.steps.some(s => s.type === "publish")
    return steps.join("\n") + "\n\nUp to " + plan.rounds + " round(s). Commands run as your user on generated code. " +
        (remote ? "Push changes, use the task as the PR title and publish subsequent review comments as you. You decide whether to merge." : "Local worktree only. No GitHub publication.")
}

function codec(ctx) {
    const App = ctx.GetService("App")
    const Process = ctx.GetService("Process")
    const Workspace = ctx.GetService("Workspace")
    async function convert(mode, text, file) {
        const args = [App.Arg("flows"), "--yaml", mode]
        if (file) args.push("--file", file)
        const result = await Process.RunAsync({ program: App.Arg("flows-node") || "node", args, stdin: text, timeout: 10 })
        if (!result.ok) throw Error(result.error || result.stderr || "Cannot read workflow")
        const data = JSON.parse(result.stdout)
        if (data.error) throw Error(data.error)
        return data
    }
    return {
        convert,
        async open() {
            const paths = await Workspace.PickFileAsync({ title: "Import workflow", extensions: ["yaml", "yml"] })
            if (paths?.length) return convert("parse", "", paths[0])
        },
        async save(text) {
            await convert("parse", text)
            const saved = await Workspace.SaveDownloadAsync("flow.yaml", text)
            if (saved.error) throw Error(saved.error)
            ctx.GetService("Toast").Success("Workflow exported", saved.path)
        },
    }
}

function source(editor, error, open, save) {
    return ui.col({ w: 0, grow: 1, minW: 0, gap: 8 }, [
        ui.row({ w: "full", align: "center", gap: 4 }, [
            ui.text("Workflow YAML", { color: "text-chrome", size: 13, weight: "medium" }),
            ui.spacer(),
            ui.button({ text: "Import", variant: "ghost", size: "small", onPress: open }),
            ui.button({ text: "Export", variant: "ghost", size: "small", onPress: save }),
        ]),
        ui.field({ key: "flow-yaml", editor, w: "full", h: 315, maxH: 315, multiline: true, mono: true, lineNumbers: true, invalid: !!error }),
        ui.text(error || "Apply to update the preview. Steps run in order. Use plan, implement, check, review, parallel or publish.", {
            color: error ? "status-danger" : "text-base", size: 12, lineHeight: 16, wrap: true,
        }),
    ])
}

module.exports = { types, from, role, summary, codec, source }
