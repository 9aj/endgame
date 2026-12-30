const ui = require("@opencode/ui")
const spec = require("./definition.js")

const full = { w: "full" }
const grow = { grow: 1, minW: 0, w: 0 }
const line = { ...full, align: "center", gap: 10 }
const text = (value, props) => ui.text(value, { size: 13, color: "text-chrome", ...props })
const note = (value, props) => text(value, { size: 12, color: "text-base", ...props })

function card(run, open) {
    const plan = run.workflow || spec.from(run)
    const finished = run.stage === "Complete" || run.stage === "Human review"
    const blocked = run.stage === "Needs you"
    const total = plan.steps.length
    const last = run.history[run.history.length - 1]
    const legacy = ["Implementing", "Testing", "Publishing", "Reviewing"]
    const stage = blocked ? run.history.slice().reverse().find(item => legacy.includes(item.stage))?.stage : run.stage
    const index = run.step ?? legacy.indexOf(stage === "Fixing" ? "Implementing" : stage)
    const step = plan.steps[index]
    const round = run.round || 1 + run.history.filter(item => item.stage === "Fixing").length
    const color = blocked ? "status-warning" : run.stage === "Complete" ? "status-success" : "status-info"
    const project = run.directory.split(/[\\/]/).filter(Boolean).pop() || run.directory
    const position = finished ? total + " of " + total + " steps done"
        : step ? "Step " + (index + 1) + " of " + total + " · " + (step.name || spec.types[step.type]?.[0] || step.type)
        : index < 0 ? "Preparing worktree" : "Finishing"
    const reviews = step?.reviewers && !blocked && !finished
        ? run.history.filter(event => event.step === index && event.round === round && event.reviewer != null).length
        : null
    const status = reviews == null ? run.stage : "Reviewing · " + reviews + "/" + step.reviewers.length
    return ui.col({
        key: run.id, ...full, gap: 9, pad: 16, radius: 10, fill: "surface-2",
        hover: "surface-hover", role: "button", onPress: open(run),
    }, [
        ui.row(line, [
            text(run.prompt.trim().split("\n")[0], { ...grow, size: 14, weight: "medium", truncate: true, help: run.prompt }),
            ui.box({ w: 7, h: 7, radius: 4, fill: color }),
            text(status, { color, noWrap: true }),
        ]),
        ui.row(line, [
            note(project + (run.number ? "  #" + run.number : "") + "   ·   " + position, { ...grow, truncate: true, help: run.directory + "\n" + position }),
            plan.rounds > 1 && note("Round " + round + " of " + plan.rounds, { noWrap: true }),
        ]),
        ui.row({ ...full, gap: 4 }, plan.steps.map((item, i) => ui.box({
            ...grow, h: 4, radius: 2, help: item.name || spec.types[item.type]?.[0],
            fill: finished || i < index ? "status-success" : i === index ? color : "border-strong",
        }))),
        blocked && last?.detail && note(last.detail.split("\n")[0], { ...full, truncate: true, help: last.detail }),
    ])
}

module.exports = function dashboard({ tab, select, agents, runs, loaded, active, attention, configure, start, open }) {
    const groups = [
        ["Running", runs.filter(active)],
        ["Needs attention", runs.filter(attention)],
        ["Completed", runs.filter(run => run.stage === "Complete")],
    ]
    const visible = groups.filter(([title]) => tab === "All" || title === tab)
    return ui.col({ ...full, grow: 1, minH: 0, pad: 24, gap: 20 }, [
        ui.row(line, [
            text("Flows", { ...grow, size: 22, weight: "medium" }),
            ui.button({ text: "Configure agents", variant: "ghost", onPress: configure }),
            ui.button({ text: "New flow", variant: "contrast", onPress: start }),
        ]),
        ui.row(line, ["All", "Running", "Needs attention", "Agents"].map(title => ui.button({
            key: title, text: title, variant: tab === title ? "neutral" : "ghost", onPress: () => select(title),
        }))),
        loaded && tab !== "All" && visible.length > 0 && !visible[0][1].length && note(tab === "Running" ? "No flows are running." : "No flows need attention."),
        !loaded && note("Loading flows…"),
        loaded && tab === "All" && !runs.length && ui.col({ ...full, pad: 32, gap: 10, align: "center", fill: "surface-2", radius: 12 }, [
            ui.icon("branch-out", { size: 24, color: "icon-weak" }),
            text("No flows yet", { weight: "medium", size: 16 }),
            note("Start a flow to track its steps, checks and reviews here.", { wrap: true }),
        ]),
        loaded && tab === "Agents" && agents(),
        tab !== "Agents" && !!runs.length && ui.col({ key: tab, ...full, grow: 1, minH: 0, scrollY: true, gap: 24 }, visible.map(([title, items]) =>
            !!items.length && ui.col({ key: title, ...full, gap: 10 }, [
                ui.row(line, [text(title, { weight: "medium" }), note(String(items.length))]),
                ...items.map(run => card(run, open)),
            ])
        )),
    ])
}
