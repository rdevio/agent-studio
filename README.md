# Agent Studio

Cross-platform local desktop application (**Electron + React + TypeScript**) with a **Git-backed single source of truth** for designing, validating, and syncing AI agents, agent teams, skills, and documentation across multiple coding assistants.

## Supported Platforms

- **OpenCode** — Generates `agents/<id>.md` with `mode: subagent`, `model`, and `permission` rules, and links `skills/` & `docs/`.
- **AntiGravity** — Generates a native plugin (`plugin.json`, `agents/<id>.md` with `subagent: true` & `tools`, plus `/agent-<id>` trigger skills in `skills/`), and links repo skills & `docs/`.
- **Codex** — Generates `AGENTS.studio.md` and links `skills/` & `docs/`.
- **Claude Code** — Generates `agents/<id>.md` and links `skills/` & `docs/`.

## Guided Agent Design System

Agent Studio operates as a **deterministic, local-only design system** (no LLM, API key, or external AI service required):

- **Three Agent Creation Modes**:
  1. **Create from Template** — 8 versioned, technology-independent role templates (`Developer`, `Reviewer`, `Planner`, `Explorer`, `Architect`, `Tester`, `Security Reviewer`, `Orchestrator`).
  2. **Create Custom Structured Agent** — 8-section structured editor (`Identity & Role`, `Responsibilities & Boundaries`, `Context & Knowledge`, `Tools & Permissions`, `Execution Workflow`, `Input & Output Contracts`, `Verification & Escalation`, `Preview & Validation`).
  3. **Raw Markdown Agent** — Free-form Markdown editing preserving existing and imported OpenCode agents.
- **Deterministic Compiler & Validator**: Compiles structured `AgentSpecification` (`specs/<id>.spec.json`) into canonical Markdown (`agents/<id>.md`) and validates structural, permission, and knowledge rules locally.
- **Agent Teams & Declarative Workflows**: Group reusable agents into teams (`teams/<id>.team.json`) using optional blueprints (`Single Agent`, `Developer–Reviewer`, `Plan–Build–Review`, `Explore–Plan–Build–Review`, `Orchestrator–Workers`, `Custom Team`), define explicit handoff contracts and bounded feedback loops, and validate workflows deterministically.
- **Side-Effect-Free Preview & Platform Compatibility**: Preview compiled Markdown and per-platform outputs without modifying published files, alongside explicit compatibility reporting (`native`, `partial`, `instruction-only`, `unsupported`).

## Git Repository Structure

```text
<your-agents-repo>/
├── studio.json            # Platform targets, enabled flags, and Git sync options
├── specs/
│   └── <agent-id>.spec.json  # Authoritative structured AgentSpecification (v1)
├── agents/
│   └── <agent-id>.md      # Canonical YAML frontmatter + Markdown prompt
├── teams/
│   └── <team-id>.team.json   # Declarative AgentTeam & workflow transitions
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

> **macOS Gatekeeper Note**: Releases built without an Apple Developer ID certificate may trigger macOS's *"damaged and can't be opened"* warning after downloading. After dragging `Agent Studio.app` to Applications, clear the quarantine flag with:
>
> ```bash
> xattr -cr "/Applications/Agent Studio.app"
> ```
