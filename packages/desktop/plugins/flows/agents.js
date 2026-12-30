const ui = require("@opencode/ui")
const full = { w: "full" }
const grow = { w: 0, grow: 1, minW: 0 }
const line = { ...full, align: "center", gap: 10 }
const title = (value, props) => ui.text(value, { color: "text-chrome", weight: "medium", size: 14, ...props })
const note = (value, props) => ui.text(value, { color: "text-base", size: 12, wrap: true, lineHeight: 17, ...props })
const button = (text, onPress) => ui.button({ text, onPress, size: "small", variant: "neutral" })
const role = { implement: "Implementer", plan: "Planner", review: "Reviewer" }

function ratings(attempts) {
    const rated = attempts.filter(a => a.rating)
    if (!rated.length) return "No human ratings"
    const rejected = rated.filter(a => a.rating.advice).length
    return "You rejected " + rejected + " of " + rated.length + " rated outputs (" + Math.round(rejected * 100 / rated.length) + "%)"
}

function amount(n, word) {
    return n + " " + word + (n === 1 ? "" : "s")
}

function metrics(profile, attempts) {
    const count = state => attempts.filter(a => a.state === state).length
    if (profile.type === "review") return count("Clear") + " clear  ·  " + count("Findings") + " with findings  ·  " + count("Invalid") + " invalid"
    if (profile.type === "plan") return amount(attempts.length, "plan") + " delivered"
    const rejected = count("Rejected")
    const reviewed = rejected + count("Passed")
    const rate = reviewed ? Math.round(rejected * 100 / reviewed) + "% rejected (" + rejected + "/" + reviewed + ")" : "No review decisions"
    return rate + "  ·  " + amount(count("Check failed"), "failed check")
}

module.exports = function agents({ profiles, selected, choose, update, inspect, open, configure }) {
    const current = profiles.find(p => p.id === selected) || profiles[0]
    if (!current) return ui.col({ ...full, gap: 14, pad: 24, fill: "surface-2", radius: 10, align: "center" }, [
        title("No agent activity yet"),
        note("Run a flow to see agent results, prompt history and lessons here."),
        button("Configure agents", configure),
    ])
    const variants = []
    for (const attempt of current.attempts.slice().reverse()) {
        let variant = variants.find(v => v.prompt === attempt.prompt && v.instructions === attempt.instructions)
        if (!variant) {
            variant = { instructions: attempt.instructions, prompt: attempt.prompt, attempts: [] }
            variants.unshift(variant)
        }
        variant.attempts.push(attempt)
    }
    const name = p => p.role.agent || "Default agent"
    const model = p => p.role.model || "Default model"
    const folder = p => p.directory.split(/[\\/]/).filter(Boolean).pop() || p.directory
    const block = children => ui.col({ ...full, gap: 10, fill: "surface-2", radius: 10, pad: 16 }, children)
    const unscored = current.attempts.filter(a => a.state === "Unscored").length
    return ui.row({ ...full, grow: 1, minH: 0, gap: 16, align: "start" }, [
        ui.col({ w: 196, h: "full", scrollY: true, gap: 5 }, profiles.map(p => ui.col({
            key: p.id, ...full, gap: 4, pad: 12, radius: 8, role: "button", hover: "surface-hover",
            fill: p === current ? "surface-3" : "surface-1", onPress: () => choose(p.id),
        }, [
            title(name(p), { ...full, truncate: true, help: name(p) }),
            note(role[p.type] + " · " + folder(p), { ...full, truncate: true, help: p.directory }),
            note(model(p), { ...full, truncate: true, help: model(p) }),
        ]))),
        ui.col({ ...grow, key: current.id, h: "full", scrollY: true, gap: 12 }, [
            block([
                title(role[current.type] + " · " + name(current), { size: 16 }),
                note(current.directory + "\n" + model(current)),
                title(metrics(current, current.attempts), { color: "text-interactive" }),
                note(amount(current.attempts.length, "attempt") + "  ·  " + amount(variants.length, "prompt version") + (unscored ? "  ·  " + unscored + " unscored" : "")),
                ui.row(line, [note(ratings(current.attempts), grow), button("Rate output", update(current, "rate"))]),
                current.type === "implement" && note("A rejection means blocking findings in a reviewed round. Parallel reviewers count as one decision."),
            ]),
            block([
                ui.row(line, [
                    title("System guidance", grow),
                    button(current.paused ? "Resume" : "Pause", update(current, "pause")),
                    !!current.memories.length && button("Reset", update(current, "reset")),
                ]),
                note(current.paused ? "Paused. New flows use the base prompt without these lessons." : "Learning on · Added to the base system prompt on the next flow in this project."),
                current.next && note(current.next, { color: "text-chrome", ...full }),
                !current.next && note("No learned guidance yet."),
                ...current.memories.slice(0, 4).map(a => ui.col({
                    key: a.ref, ...full, gap: 5, pad: 10, radius: 6, fill: "surface-3", role: "button", hover: "surface-hover", onPress: open(a.run),
                }, [
                    title(a.state + " · Round " + a.round, { size: 12, color: "status-warning" }),
                    note(a.detail.split("\n")[0], { ...full, truncate: true, help: a.detail }),
                    note(a.advice),
                ])),
                current.memories.length > 4 && button("All memories", inspect("Memories", current.memories.map(a =>
                    a.run.prompt.split("\n")[0] + " · Round " + a.round + "\n" + a.detail + "\n" + a.advice
                ).join("\n\n"))),
            ]),
            block([
                title("Prompt history"),
                ...variants.map((variant, i) => ui.col({ key: "version-" + (variants.length - i), ...full, gap: 6 }, [
                    ui.row(line, [
                        title("Version " + (variants.length - i) + " · " + amount(variant.attempts.length, "attempt"), grow),
                        button("View prompt", inspect("Flow prompt · v" + (variants.length - i),
                            "Role guidance\n" + (variant.instructions || "Default") + "\n\nLearned system guidance\n" + (variant.prompt || "None"))),
                    ]),
                    note(metrics(current, variant.attempts) + "  ·  " + ratings(variant.attempts)),
                ])),
            ]),
        ]),
    ])
}
