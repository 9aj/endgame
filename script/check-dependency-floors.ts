// Check resolved packages, including nested copies that a direct dependency bump can leave behind.
const failures: string[] = []

function check(file: string, name: string, version: string, minimum: string) {
  if (!Bun.semver.satisfies(version, ">=" + minimum)) {
    failures.push(`${file} resolves ${name}@${version}, expected at least ${minimum}`)
  }
}

const release = new Map([
  ["sharp", "0.35.5"],
  ["undici", "7.30.1"],
  ["ws", "8.23.0"],
  ["semver", "7.8.6"],
  ["zod", "4.6.6"],
])
for (const tool of ["cf", "wrangler"]) {
  const file = `.github/release/${tool}/package-lock.json`
  const lock: { packages: Record<string, { version: string }> } = await Bun.file(file).json()
  for (const [path, pkg] of Object.entries(lock.packages)) {
    const name = path.split("node_modules/").at(-1) ?? ""
    const minimum = release.get(name)
    if (minimum) check(file, name, pkg.version, minimum)
  }
}

const lock: { packages: Record<string, [string]> } = Bun.JSONC.parse(await Bun.file("bun.lock").text())
for (const [spec] of Object.values(lock.packages)) {
  if (spec.startsWith("happy-dom@")) check("bun.lock", "happy-dom", spec.slice("happy-dom@".length), "21.0.4")
}

const rust = new Map([
  ["cookie", "0.18.3"],
  ["serde_json", "1.0.157"],
  ["url", "2.5.9"],
])
for (const file of ["packages/desktop/Cargo.lock", "packages/desktop/apps/browser-engine/Cargo.lock"]) {
  const lock = Bun.TOML.parse(await Bun.file(file).text()) as { package: { name: string; version: string }[] }
  for (const pkg of lock.package) {
    const minimum = rust.get(pkg.name)
    if (minimum) check(file, pkg.name, pkg.version, minimum)
  }
}

if (failures.length) throw new Error(failures.join("\n"))
