<div align="center">

<img src="assets/favicon.svg" width="72" alt="">

# Libreta

**A shared local whiteboard for you and any AI agent.**

Think, design, and explain visually together. Keep chatting in your agent of choice while you both draw on the same live board: sketch an idea, annotate a screenshot, circle what's unclear, or let multiple agents collaborate side by side.

<img src="assets/readme/hero.gif" width="100%" alt="Live collaboration between a user and an AI agent on the Libreta whiteboard.">

</div>

## What it does

- **Shared live canvas.** You draw in the browser while any agent draws via the `libreta` CLI. Every change syncs live over WebSockets.
- **Works with any coding agent.** Antigravity, Codex, Claude Code, Gemini CLI, Cursor, OpenCode, Windsurf, Amp, Aider, Cline, Copilot, or anything that can run shell commands. Libreta automatically identifies which agent is acting and shows distinct per-agent presence, colors, and history attribution.
- **Generic visual primitives, zero forced style.** Agents compose freely using `box` (sharp or rounded), `ellipse`, `diamond`, `text`, `sticky`, `frame`, invisible `group` layouts, `image`, `pen`, and auto-routed or waypoint arrows — no rigid diagram generator forcing one aesthetic.
- **Point instead of describe.** Circle, cross out, strike through, underline, or draw arrows on the board. Libreta translates freehand pen strokes into spatial intent (`circles <id>`, `crosses out <id>`, etc.) alongside your live selection and viewport.
- **Annotated screenshots.** Paste (`⌘V`) or drop images onto the board, or add them from the CLI. Shapes placed on an image stay anchored in image pixels when it moves or resizes.
- **Full history & replay.** Hover any revision to highlight what it touched, scrub or replay how the board evolved, restore any past state, or undo an agent's last change in one click.
- **Plain local files.** Boards are JSON files in `~/Libreta`, so folders, Finder, and git just work. Images live deduplicated in `~/Libreta/.assets`.

## How it works

```mermaid
flowchart LR
  you(["You"]) -->|draw, circle, move| browser["Browser<br/>canvas + editor"]
  browser <-->|WebSocket| server["Libreta server<br/>localhost:4747"]
  agent(["Any AI agent"]) -->|libreta CLI| server
  server --> files[("~/Libreta<br/>board files")]
  you -.-|chat| agent
```

Agents read the board as compact text (every shape, active selection, and unseen edits from you or other agents), apply atomic batches with `libreta apply`, and inspect their work visually with `libreta look` (PNG snapshots rendered with the same SVG engine the browser uses).

## Install

Requires Node 24 or newer.

```sh
git clone https://github.com/Angeloyo/libreta && cd libreta
npm install
npm run build                                        # builds the web app served by the local server
ln -s "$PWD/bin/libreta" ~/.local/bin/libreta        # puts `libreta` on your PATH
```

Deleted boards move to `~/Libreta/.trash`. Set `LIBRETA_HOME` to store boards elsewhere.

### Connect your agents

The canonical skill lives at `.agents/skills/libreta/SKILL.md` (with `.claude/skills/libreta` symlinked to it). Link it globally for whichever agents you use:

```sh
# Antigravity & cross-agent standard
mkdir -p ~/.agents/skills && ln -s "$PWD/.agents/skills/libreta" ~/.agents/skills/libreta

# Codex
mkdir -p ~/.codex/skills && ln -s "$PWD/.agents/skills/libreta" ~/.codex/skills/libreta

# Claude Code
mkdir -p ~/.claude/skills && ln -s "$PWD/.agents/skills/libreta" ~/.claude/skills/libreta
```

Or add this snippet to any agent's global instructions (`AGENTS.md`, `GEMINI.md`, etc.):

```md
When an idea is easier to see than read, draw it on the Libreta whiteboard using the `libreta` CLI.
Run `libreta guide` once per session to see the available primitives and workflow.
```

### Agent identity

`libreta` automatically identifies the calling agent from its runtime environment (Antigravity, Codex, Claude, Gemini, Cursor, OpenCode, Windsurf, Amp, Aider, Cline, Roo, Copilot, Goose, Kiro) with an ancestor-process fallback. Check or override it anytime:

```sh
libreta whoami                     # prints detected agent and source
LIBRETA_AGENT=codex libreta ls     # override via env var
libreta apply --agent my-bot ...   # override per command
```

## Quick start

```sh
libreta new "Ideas/First board" --open   # starts the local server automatically
```

In the browser:
- **Sidebar (`⌘\`)** collapses for a full-bleed canvas, searches boards with `⌘K`, and sorts **Recent** or **A–Z**.
- **Presence dock (bottom-left)** shows every active agent on the board (listening, drawing, seen/unseen edits) with a per-agent **Send now** shortcut to flush pending edits immediately.
- **Undo agent button (top-right)** rejects an agent's latest change in one click.
- **History (top-right)** lists every edit with per-agent badges, hover highlights, playback, and restore.
- **Theme toggle** switches between light and dark mode (follows your system until picked).

<details>
<summary><b>Keyboard shortcuts</b></summary>

| Key | Action |
|---|---|
| `v` / `h` | select / pan |
| `r` / `o` / `d` | box / ellipse / diamond |
| `a` / `t` / `n` | arrow / text / sticky |
| `f` / `p` | frame / pen |
| `Enter` / double-click | edit text |
| `⌘D` | duplicate selection |
| `⌫` | delete selection |
| `⌘Z` / `⇧⌘Z` | undo / redo |
| `⌘+` / `⌘-` / `⌘0` | zoom in / out / 100% |
| `⇧1` | fit to content |
| `⌘\` | toggle sidebar |
| `⌘K` | search boards |
| `⌘V`, drop file | add an image |
| `Space` + drag, scroll | pan |
| `⌘`-scroll, pinch | zoom |

</details>

## Development

```sh
npm run server         # local server with watch reload (port 4747)
npm run web            # Vite dev server on :5173 (set LIBRETA_WEB_URL=http://localhost:5173 for `libreta open`)
npm test               # run tests
npm run check          # type-check
npm run build          # production web bundle
```

## Credits

The hand-drawn font is [Shantell Sans](https://github.com/arrowtype/shantell-sans) (SIL OFL) and the monospace font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL OFL). Shape icons come from [Lucide](https://lucide.dev) (ISC) and [Simple Icons](https://simpleicons.org) (CC0); `node scripts/icons.ts` rebuilds the icon bundle.
