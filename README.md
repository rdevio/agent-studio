# Agent Studio

Cross-platform local desktop application (**Electron + React + TypeScript**) with a **Git-backed single source of truth** for building, managing, and syncing AI agents, skills, and documentation across multiple coding assistants.

## Supported Platforms

- **OpenCode** — Generates `agents/<id>.md` with `mode: subagent`, `model`, and `permission` rules, and links `skills/` & `docs/`.
- **AntiGravity** — Generates a native plugin (`plugin.json`, `agents/<id>.md` with `subagent: true` & `tools`, plus `/agent-<id>` trigger skills in `skills/`), and links repo skills & `docs/`.
- **Codex** — Generates `AGENTS.studio.md` and links `skills/` & `docs/`.
- **Claude Code** — Generates `agents/<id>.md` and links `skills/` & `docs/`.

## Key Features

- **Git-Backed Canonical Store**: Stores platform-neutral agent definitions (`agents/*.md`), `skills/`, `docs/`, and `studio.json` in a Git repository. Supports cloning, `Pull & Sync`, and optional auto-commit / auto-push.
- **Editable Target Paths**: Automatically detects OS-specific default paths for **macOS**, **Windows**, and **Linux**, while allowing you to edit or browse custom target directories per platform.
- **Zero-Copy Asset Linking**: Links `skills/` and `docs/` from your Git repository using symlinks on macOS/Linux and directory junctions on Windows (with recursive copy fallback).
- **Attach Skills & Docs**: Attach skill folders and documentation files directly to agents; they are stored inside the Git repo and wired into synced platform outputs.
- **Import from OpenCode**: Import existing OpenCode `.md` subagents into the canonical format.
- **Live Output Preview & Safe Sync**: Preview generated platform files before syncing, with a 15-second timeout and per-platform error reporting on `Sync All`.

## Git Repository Structure

```text
<your-agents-repo>/
├── studio.json          # Platform targets, enabled flags, and Git sync options
├── agents/
│   └── <agent-id>.md    # Canonical YAML frontmatter + Markdown prompt
├── skills/
│   └── <skill-name>/
│       └── SKILL.md
└── docs/
    └── <doc-file>.md
```

## Development

```bash
# Install dependencies
bun install

# Download Electron binary if needed
bun node_modules/electron/install.js

# Run in development mode
bun run dev

# Run unit tests and typecheck
bun test
bun run typecheck
```

## Building Distributables

```bash
bun run dist:mac     # macOS (.dmg / .zip)
bun run dist:win     # Windows (.exe / portable)
bun run dist:linux   # Linux (.AppImage / .deb)
```
