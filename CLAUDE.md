# CLAUDE.md

## Version Bumping — MANDATORY

When ANY file under `plugins/powerups/skills/` or `plugins/powerups/.claude-plugin/` is changed, you MUST bump the version in BOTH of these files before committing:

1. `plugins/powerups/.claude-plugin/plugin.json` — the plugin version (controls local cache refresh)
2. `.claude-plugin/marketplace.json` — the marketplace version (controls marketplace discovery)

Both files must have the **exact same version string**. Use semver: bump patch for small changes, minor for new skills or significant behavior changes.

**Why:** Claude Code caches plugins by version. If the version doesn't change, projects using powerups will keep running the stale cached version even after you push updates. This has caused repeated issues where new/updated skills don't show up.

## Repo Structure

```
powerups/
├── .agents/skills/             ← GENERATED mirror for Devin (do not edit)
├── .claude-plugin/
│   └── marketplace.json        ← marketplace manifest (has version)
├── plugins/powerups/
│   ├── .claude-plugin/
│   │   └── plugin.json         ← plugin manifest (has version)
│   └── skills/
│       ├── best-practices/
│       ├── bug-fix/
│       ├── change-log/
│       ├── drift-audit/
│       ├── generate-3d/
│       ├── generate-animation/
│       ├── generate-demo/
│       ├── generate-pixel/
│       ├── give-me-five/
│       ├── mockups/
│       ├── plan-driven-development/
│       ├── qq/
│       ├── self-documenting-apis/
│       ├── simple-design-principles/
│       ├── test-driven-development/
│       ├── update-docs/
│       └── user-research/
├── scripts/
│   └── sync-devin-skills.py    ← regenerates .agents/skills/
└── README.md
```

## Devin Mirror — MANDATORY

`.agents/skills/` is generated from `plugins/powerups/skills/` by
`scripts/sync-devin-skills.py`. Never edit it by hand. The `Sync Devin skills`
GitHub Action regenerates and commits it on every push to `main` that touches
the plugin skills; if you change skills locally and want the mirror in the same
commit, run the script yourself.

## Updating README — MANDATORY

When adding, removing, or significantly changing a skill, you MUST update the skills table in `README.md` to match. This is part of every commit that changes skills, not a separate step.

**Why:** The README is the first thing users see on GitHub. If it lists outdated skills or missing descriptions, users won't know what's available. This has happened repeatedly — new skills were added but never listed in README.
