---
name: libreta
description: Collaborate on Libreta, a shared local whiteboard open in the user's browser. Use when an idea is clearer visually (architecture, flows, layouts, plans, timelines, annotated screenshots, sketches) or when the user mentions their board. Drives the `libreta` CLI using generic visual primitives.
---

# Libreta

Libreta is a live whiteboard shared between the user and any AI agent via the `libreta` CLI. The browser updates as you draw, and the user can edit, select, paste images, or draw freehand marks on the same board.

You compose visuals freely using generic primitives (`box`, `ellipse`, `diamond`, `text`, `sticky`, `frame`, `group`, `image`, `pen`, `connect`). You choose the layout, structure, colors, and style that fit the idea.

## Agent identity

`libreta` auto-detects the calling agent from the shell environment (Antigravity, Codex, Claude, Gemini, Cursor, OpenCode, Windsurf, Amp, Aider, Cline, Copilot, Goose, Kiro) so History, shape authorship, and live presence show who is working. Override with `--agent <name>` or `LIBRETA_AGENT=<name>`, or check with `libreta whoami`.

## Collaboration loop

1. **Read before drawing.** Run `libreta read "<board>"` the first time to see all shapes, arrows, the user's current viewport and selection, and any lint problems. On later turns, run `libreta changes "<board>"` first to see edits by the user or other agents since you last looked.
2. **Draw and edit with `libreta apply`.** Pipe ops on stdin in the line format (or JSON). Batches are atomic: if any line fails, nothing is saved and errors name the exact line.
3. **Check the reply.** Read `notes:` and `problems:` (exact overlap, text-overflow, arrow-crossing, and missing-glyph checks). Fix real visual issues before moving on.
4. **Inspect visually with `libreta look`.** Renders a PNG of the board (or `--scope <id|frame:id|selection|view>`) and prints its path so you can open it and check composition, spacing, and readability directly.
5. **Live watching (optional).**
   - `libreta watch "<board>"` streams one summary line each time the user pauses after editing (`--debounce <seconds>`, default 5; add `--include-agents` to also see edits from other agents). Run it as a background/monitored process if your environment streams output notifications. While connected, the browser shows `<Agent> · listening`.
   - `libreta wait "<board>"` blocks until the next edit burst and exits once (useful in environments without streaming background monitors).
   - Each reported line marks those edits seen so `libreta changes` won't repeat them.

**Board targeting:** Pass the board name on commands (`libreta read "Work/Auth"`). When omitted, commands target the single board open in the browser (and refuse to guess if multiple tabs are open).

## Commands

```sh
libreta ls                           # list folders and boards
libreta new "Folder/Name" --open     # create a board and open it in the browser
libreta open "Folder/Name"           # show an existing board in the browser
libreta mv <from> <to>               # rename or move a board or folder
libreta rm <name>                    # move a board or folder to ~/Libreta/.trash
libreta whoami                       # check detected agent identity
libreta read [board]                 # --scope all|view|selection|frame:<id>|<id,id>  --detail outline|normal|full
libreta changes [board]              # unseen edits by the human or other agents + current selection
libreta apply [board] <<'EOF'        # apply line-format or JSON ops  --label "..."  --dry-run
libreta look [board]                 # render PNG and print path  --scope ...  --no-badges
libreta watch [board]                # stream edit summaries after quiet pauses  --debounce 5  --include-agents
libreta wait [board]                 # wait once for the next edit  --timeout 600  --include-agents
libreta undo [board]                 # undo your own latest change (or --rev <n>)
libreta history [board]              # recent changesets  --limit <n>
libreta icons                        # list available Lucide and brand icon names
```

## `libreta apply` — primitives & syntax

One op per line (comments start with `#`). Lines printed by `libreta read` are valid `apply` lines. You can also pass JSON (`{"label": "...", "ops": [...]}` or a bare array of ops).

```
libreta apply --label "System overview" <<'EOF'
frame core "Core path"
box client "Browser" in=core at=(0,0) blue rounded
box api "API" in=core right-of=client gap=90
box db "Postgres" in=core right-of=api gap=90 green icon=postgresql
diamond ok "Cached?" in=core below=api gap=70
sticky note "p95 < 40ms" right-of=core
text caption "Reads check memory first" below=core w=320

client -> api "HTTPS"
api -> db "SQL" dashed
api -> ok via=(360,120)
connect divider (0,240) -- (520,240) grey
pen sketch (40,300;90,280;140,310) orange

update db text="Postgres 17" fill=light
move note below=core
delete sketch
EOF
```

### Shapes & containers
- `box <id> "text"` — rectangle (`rounded` for `radius=12`, or `radius=<n>` for custom rounding).
- `ellipse <id> "text"` — ellipse or circle (set equal `w=` and `h=` for a circle or dot).
- `diamond <id> "text"` — diamond.
- `text <id> "text"` — plain borderless text (set `w=` to wrap paragraphs).
- `sticky <id> "text"` — sticky note (yellow by default).
- `frame <id> "Title"` — bordered container with optional title. Free-form by default (`layout=none`), or `layout=row|col|grid` (`spacing=`, `cols=`). Newly created free-form frames without explicit `w`/`h` automatically hug children added in the same batch; later use `update <id> fit` to shrink-wrap.
- `group <id> layout=row|col|grid` — invisible layout container (no border, title, or padding).
- `image <id> "/path/to/file.png"` — PNG, JPEG, or WebP stored in `~/Libreta/.assets` (aspect ratio preserved; pass `w=` or `h=`, or omit to fit 960x720). Swap with `update <id> src="..."`.
- `pen <id> (x1,y1;x2,y2;...)` — freehand stroke through absolute coordinates (or `points=(...)`).

### Connectors (arrows & lines)
- `a -> b "label"` (arrow), `a <-> b` (both ends), `a -- b` (line with no arrowheads).
- Name an arrow with `connect <id> a -> b "label"`.
- Endpoints can be shape ids or absolute points: `connect l1 (100,200) -- (500,200)`.
- Auto-routes around blocking shapes by default. Add `straight` to go straight through, or `via=(x1,y1;x2,y2)` to pass through explicit waypoints (`via=none` on `update` clears them).

### Placement (mix freely)
- **Exact coordinates:** `at=(x,y)` (or `(x,y wxh)`).
- **Relative:** `right-of=`, `left-of=`, `above=`, `below=`, `near=` with optional `gap=` and `align=start|center|end`. Combine one horizontal and one vertical side (`below=title right-of=nav`). Relative placement beside a shape inside a container puts the new shape in that container.
- **Containers:** `in=<frame|group>` with optional `after=<id>` / `before=<id>` for layout order (`in=none` on `move` takes a shape out).
- **On an image:** `in=<image> rect=(x,y wxh)` places a shape in the image's own pixel coordinates (from its top-left). Shapes anchored to an image move, scale, and delete with it.
- **Default (no placement):** placed near a connected partner, next to the previous shape, or in free space near the user's view.

### Styling & sizing
- **Colors:** `black` `grey` `blue` `violet` `green` `yellow` `orange` `red` `pink` (bare word or `color=`).
- **Fill:** `fill=none|light|solid`.
- **Stroke:** `solid`, `dashed`, `dotted` (bare word or `stroke=`).
- **Size:** `size=s|m|l|xl` (scales text, strokes, and frame titles).
- **Dimensions:** omit `w`/`h` to auto-fit text; set only `w=` to wrap and auto-fit height; set both `w=` and `h=` for fixed dimensions. Use `\n` for line breaks.
- **Icons & font:** `icon=<name>` (`icon=none` removes; run `libreta icons` to browse) and `font=mono` (`font=hand` resets; preserves indentation for code/JSON). The hand-drawn font lacks emoji and some symbols; `problems:` flags unsupported glyphs.

### Editing
- `update <id> key=value…` (plus `update <frame> fit`).
- `move <id> <placement>` (or JSON `by: [dx, dy]`).
- `delete <id> [id…]` (cascades to children and attached arrows).

## Reading human & peer-agent edits

- Human shapes use ids `h1, h2, …` and carry `by=human`. Hand-positioned shapes carry `pinned`.
- Shapes authored by another agent carry `by=<agent>` when multiple agents collaborate on a board.
- Freehand pen strokes are interpreted in text: `circles <id>`, `crosses out <id>`, `strikes through <id>`, `underlines <id>`, `line from <a> to <b>`, `near <id>`.
- The `human:` header line reports viewport bounds and `selected [...]` (also readable via `--scope selection`).
- Unseen edits by the human or another agent since your last read are never silently overwritten; `apply` skips conflicting fields and reports them in `notes:`. Read their changes and adapt.
