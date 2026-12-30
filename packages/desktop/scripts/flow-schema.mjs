import { dump, load, CORE_SCHEMA } from "./vendor/js-yaml/js-yaml.esm.min.mjs"
import { readFileSync, statSync, writeFileSync } from "node:fs"

function fields(item, allowed, where) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw Error(where + " must be a mapping")
  for (const key of Object.keys(item)) {
    if (!allowed.includes(key)) throw Error(where + " has unknown field " + key)
    if (where !== "Flow" && key !== "reviewers" && typeof item[key] !== "string") throw Error(where + " needs a string for " + key)
  }
}

const settings = ["agent", "model", "instructions"]

function validateRole(step, where) {
  if (step.agent?.startsWith("-") || (step.model && !/^[^\s/-][^\s/]*\/\S+$/.test(step.model))) throw Error(where + " has an invalid agent or provider/model")
}

export function validate(plan) {
  fields(plan, ["version", "rounds", "steps"], "Flow")
  if (plan.version !== 1) throw Error("Use version 1")
  if (plan.rounds === undefined) plan.rounds = 3
  if (![1, 2, 3].includes(plan.rounds)) throw Error("Choose 1 to 3 rounds")
  if (!Array.isArray(plan.steps) || !plan.steps.length || plan.steps.length > 12) throw Error("Use 1 to 12 steps")
  let implementation = false
  let checked = false
  let published = false
  for (const [index, step] of plan.steps.entries()) {
    const where = "Step " + (index + 1)
    const type = step?.type
    if (!["plan", "implement", "check", "review", "parallel", "publish"].includes(type)) throw Error(where + " needs a valid type")
    fields(step, ["type", "name", ...(type === "check" ? ["run"] : type === "publish" ? [] : type === "parallel" ? ["reviewers"] : settings)], where)
    if (type === "parallel") {
      if (!Array.isArray(step.reviewers) || step.reviewers.length < 2 || step.reviewers.length > 4)
        throw Error(where + " needs 2 to 4 parallel reviewers")
      step.reviewers.forEach((reviewer, i) => {
        const label = where + " reviewer " + (i + 1)
        fields(reviewer, ["name", ...settings], label)
        validateRole(reviewer, label)
      })
    } else validateRole(step, where)
    if (type === "implement") {
      if (implementation) throw Error("Use one implementer per flow")
      implementation = true
    }
    if (type === "check") {
      if (!step.run?.trim()) throw Error(where + " needs a check command")
      if (implementation) checked = true
    }
    if (published && type !== "review" && type !== "parallel") throw Error("Only reviews can follow publication")
    if (type === "publish") {
      if (!checked) throw Error("Publish requires implementation followed by a check")
      published = true
    }
  }
  return plan
}

export function convert(mode, path) {
  try {
    if (path && (!/\.ya?ml$/i.test(path) || !statSync(path).isFile() || statSync(path).size > 65536)) throw Error("Select a YAML file up to 64 KiB")
    const text = readFileSync(path || 0, "utf8")
    if (Buffer.byteLength(text) > 65536) throw Error("Flow exceeds 64 KiB")
    const plan = load(text, { schema: CORE_SCHEMA, maxAliases: 0, maxDepth: 8 })
    if (mode !== "format") validate(plan)
    writeFileSync(1, JSON.stringify({ plan, yaml: dump(plan, { lineWidth: -1 }) }))
  } catch (error) {
    writeFileSync(1, JSON.stringify({ error: error.message.slice(0, 280) }))
  }
}
