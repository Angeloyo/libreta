---
name: libreta
description: Draw on Libreta, a whiteboard you share with the user. Use it whenever an idea is easier to see than read — screens and UI, architecture, flows, plans, timelines, numbers, comparisons, explanations for a visual learner — or when the user mentions their board, a sketch, or "look at this". Draws real pictures (sketched screens, diagrams, charts), not tables. Drives the `libreta` CLI.
---

# Libreta: drawing with the human

Libreta is a whiteboard open in the human's browser. You draw on it with the `libreta` command;
they see every change live and edit the same board by hand. You describe **what** to draw and
**where relative to other things**; the engine handles pixels: text sizing, layout, arrows
that attach to shapes and route around them, and overlap checks.

**The conversation stays in chat; the board is what you both look at.** Questions and answers go
in chat, like always. The board shows the idea: you draw what you're explaining, and the human
marks it up (circles, arrows, moves, quick sketches) to point at things or to sketch their own idea,
then talks to you about it in chat. The one exception: a question the human writes on the board
gets its answer on the board, right next to their note (see the loop). Don't ask your own questions
on the board with stickies, and don't hold a conversation there.

**Draw pictures, not tables.** The board exists because text doesn't work for this human, and a
table is text in a grid. If your answer would be a table in chat, redrawing it on the board adds
nothing. Draw the thing itself: sketch the screen, the flow, the timeline, the bars, the before
and after. See "What to draw" below.

## The loop

1. **Catch up at the start of every turn.** The first time, run `libreta read "<board>"` to see
   it all: every shape, frame and arrow, what the human has selected, and open problems. After
   that, each time the human writes to you, run `libreta changes "<board>"` before anything else.
   They may have been editing the board for a while: that's what their message is about.
2. Draw with `libreta diagram` (anything graph-shaped) or `libreta apply` (everything else).
3. Read the reply: what changed, and `problems:`. Fix problems before moving on. If it starts with
   "⚠ before your change, the human had edited the board", you skipped step 1: look at what they
   did and make sure your change still makes sense.
4. `libreta look` once at the end of a big change, and open the PNG it prints (it's an image) to
   check it reads well. Don't use screenshots to hunt for overlaps; `problems:` is exact.
5. **Keep watching while you work on a board together.** Run `libreta watch "<board>" 2>&1` under
   Claude Code's Monitor tool, with the longest timeout (`timeout_ms: 1800000`, 30 minutes):
   ```
   Monitor({ command: 'libreta watch "Work/Checkout flow" 2>&1', description: 'edits on Work/Checkout flow', timeout_ms: 1800000 })
   ```
   Each time the human pauses for 5 s after editing, it prints one line, the same summary
   `libreta changes` gives, and the line reaches you as a notification. Your own changes never
   print, and a line counts as seen, so `libreta changes` won't repeat it. Start it once per board,
   not once per turn. When the Monitor expires, start it again while you're still working together;
   edits made in between arrive as its first line. The human sees "Claude · listening" in a corner of
   the board while it runs. (Without a Monitor tool, run `libreta wait "<board>"` in the background
   instead: it returns once, at their next edit.)
6. **Act on each line**, then answer and stop:
   - A question they wrote on the board ("why…?", "what if…?"): answer it on the board, as green
     text right next to their note, not in chat: `text a-h3 "…" green w=280 right-of=h3`. One to
     three sentences.
   - Marks on your drawing (circles, crosses, arrows, moved or edited shapes): update the drawing if
     that's what they're pointing at, or say in chat how you read it.
   - While they're still annotating something (lines keep coming about the same shapes), never
     delete, move or rewrite those shapes, theirs or yours. Add beside them, and wait for a pause.
   - A line that needs nothing from you (they tidied up, moved a note): do nothing.

**Name the board in every command**: `libreta read "Work/Checkout flow"`, `libreta apply
"Work/Checkout flow" <<'EOF'`. Without a name, commands use the board open in the browser, and
refuse to guess if several are open. Every reply names the board it acted on. `libreta ls` lists
boards; `libreta new "Folder/Name" --open` creates one and shows it to the human.

## `libreta apply` — the line format

Ops go on stdin, one per line, in a quoted heredoc. The format mirrors `libreta read`, so any
line you read is a valid line to write.

```
libreta apply --label "Add cache" <<'EOF'
frame backend "Backend" layout=col
box api "API Gateway" in=backend blue
box cache "Redis" in=backend after=api orange
ellipse user "User" left-of=backend gap=120
diamond ok "Valid?" below=api
sticky q1 "TTL 5 min?" right-of=backend
text note "Reads hit Redis first" below=backend
user -> api "HTTPS"
api -> cache "reads" dashed
connect a9 api <-> cache
update cache text="Redis cluster" color=red
move q1 below=note
delete note
EOF
```

- **Shapes:** `box`, `ellipse`, `diamond`, `text`, `sticky`, `frame`, `image`, plus `group`, `screen`
  and the UI controls below. Then an id (short words like `api`, `db-2`; reuse them later), then the
  text in quotes.
- **Arrows:** `a -> b "label"`. Use `<->` for both ends, `--` for no heads. `connect <id> a -> b`
  names the arrow. Arrows stick to their shapes, so moving a shape takes its arrows along. They
  route around shapes in the way; `straight` makes one go straight through (a timeline's line,
  dots in different frames). `connect l1 (x1,y1) -- (x2,y2)` is a line between two points.
- **Placement**, from best to worst:
  - `in=<frame>`: inside a layout frame, the frame arranges its children and you order them
    with `after=` / `before=`.
  - `right-of=` / `left-of=` / `above=` / `below=` / `near=` another shape, optionally with
    `gap=` and `align=start|center|end`. Combine one of each direction to set x and y from two
    shapes: `below=title right-of=sidebar`. A shape placed beside a shape in a frame goes in that
    frame. Frames line up by their edges (`below=` keeps a column of sketches aligned left);
    other shapes center on what they're placed by.
  - Nothing at all: the shape goes next to what it's connected to, or right of the last shape
    you placed, or in free space where the human is looking.
  - `at=(x,y)` as a last resort.
- **Frames:** `layout=col|row|grid|none`, `spacing=`, `cols=`. A frame without a layout keeps
  children where you put them and grows to fit them; `update <frame> fit` shrinks it back to hug
  them.
- **Groups:** `group <id> layout=row` (or `col`, `grid`) arranges things without drawing anything:
  no box, no title, no padding. Use one for each row of a list (a dot, a label, a status pill)
  instead of a frame inside a frame.
- **Style:** colors `black grey blue violet green yellow orange red pink` (bare words),
  `fill=light|solid`, `dashed` / `dotted`, `size=s|m|l|xl` (on a frame, the title's size).
  `icon=<name>` puts an icon in front of the text, or alone in a shape with no text
  (`ellipse b "" icon=bell w=44 h=44`): Lucide icons like `bell search settings user mail
  credit-card database server webhook git-branch circle-check triangle-alert`, and brand logos like
  `github stripe postgresql redis docker figma notion` (no Slack or AWS). `libreta icons` lists
  them; `icon=none` removes one. `font=mono` sets text in a monospace font, for code, JSON and
  commands; leading spaces are kept.
- **Size:** leave it out and the shape fits its text. Give only `w=` and the height grows to
  fit (best for paragraphs: `text note "…" w=360`). Give both to fix the size. `"\n"` in text
  starts a new line. The font has no emoji or circled digits (①); `problems:` flags characters it
  can't draw.
- **Images:** `image shot "/path/to/screen.png"` puts a real picture on the board (PNG, JPEG or
  WebP; a relative path is read from where you run `libreta`). It keeps its proportions: give `w=`
  or `h=` and the other follows, or neither and it fits in 960x720. `libreta read` prints the stored
  copy (`~/Libreta/.assets/<hash>-1440x900.png`, its pixel size in the name); open that file to see
  it full size. `update shot src="/path/after.png"` swaps the picture and keeps what's on it.
- **On an image:** `in=<image> rect=(x,y wxh)` puts a shape over the picture, measured in the
  picture's own pixels from its top-left corner, so a box stays on the same button however big the
  image is drawn. Shapes on an image move, scale and get deleted with it, arrows reach them across
  it, and `problems:` doesn't count them as overlapping it. A `box` has no fill, so
  `box hl "" in=shot rect=(320,600 800x60) red size=l` outlines that area and leaves it visible.
- **Changing things:** `update <id> key=value…`, `move <id> <placement>`, `delete <id> [id…]`.
- **Tables, rarely:** only when the exact rows are the point (the two example rows a migration
  produces), at most about 4 rows. Never for a comparison, a list of steps, or anything you could
  sketch. `table <id> "Caption"` followed by markdown rows. The first row is the header; columns
  size to their content; cells are named `<id>-r<row>c<col>`:
  ```
  table urls "urls table" green right-of=api
  | code | long_url | created |
  | aZ3x9 | https://example.com/a/long/path | 2026-10-17 |
  ```
  Change a cell with `update urls-r2c1 text="…"`. Add a row by creating one box per column
  `in=urls`.
- The whole batch is atomic: one error and nothing is applied. Errors name the line and what
  to change. `--dry-run` previews a batch without saving it. `libreta undo` takes back your last
  change.
- Placements are resolved after every frame in the batch has its final size, so
  `frame b right-of=a` is safe even when `a` grows later in the same batch.

## `libreta diagram` — automatic layout

For flows, architectures, trees, pipelines: list the nodes, groups and arrows, and ELK lays
them out with no overlaps and few crossings. Same line format; positions are ignored.

```
libreta diagram --frame oauth --title "OAuth code flow" --direction right <<'EOF'
ellipse user "User" blue
frame app "Your app"
box web "Web app" in=app
box server "App server" in=app
frame idp "Auth server" violet
box login "Login page" in=idp violet
box token "Token endpoint" in=idp violet
user -> web "clicks Log in"
web -> login "redirect"
login -> web "code"
web -> server "code"
server -> token "code + secret"
token -> server "access token"
EOF
```

- `--frame <id>` wraps the diagram in a frame. Running it again with the same id **revises**
  it in place: nodes with the same ids are kept and moved (so arrows the human drew to them
  survive), nodes you left out are removed, and the human's own shapes are never touched.
  `--dry-run` previews it.
- Where it goes: below your previous frame, so step-by-step frames read top to bottom. Or put it
  beside a shape with `--below <id>`, `--right <id>`, `--left <id>` or `--above <id>` (plus
  `--gap`).
- List the nodes in reading order: arrows back to an earlier node (a retry, a loop) are drawn
  as loops, and the rest of the flow keeps the order you wrote.
- `--direction right` suits flows and pipelines; `down` suits hierarchies and trees.
  `--spacing compact` packs it tighter. `--size l` gives the frame a bigger title.
- Keep one diagram to about 15 nodes. For more, draw several framed diagrams and connect them.
- To explain a diagram, add notes afterwards with `apply`: e.g. `text n1 "…" w=360 in=<frame>
  below=<node>`. Or put several notes side by side in a `layout=row` frame under the diagram.

## What to draw

Match the picture to the idea, and put in the effort: a good board often takes 20–60 shapes.
Mix forms on one board: a screen sketch next to the flow it triggers beats either one alone.

- **Screens and UI: sketch them.** `screen <id> "Name"` draws a phone (`device=tablet`, or
  `device=desktop url="app.acme.com/orders"` for a browser window) and stacks what you put `in=` it
  from the left; plain boxes, inputs and dividers fill its width. Controls: `button` (filled blue
  by default; `fill=none` for a secondary one), `input` (its text is the placeholder), `toggle` and
  `checkbox` (add `on` to switch them on), `pill` (a tag or status, e.g. `pill s "200 OK" green`),
  `divider` (a line across, with optional text: `divider d "or"`). Rows of a list are `group`s.
  Headings are `text … size=l`, small print `size=s grey`. Use real content ("Oat latte · €3.80",
  "ana@gmail.com"), never lorem ipsum. Connect screens with arrows named after what the user does:
  ```
  screen cart "Cart"
  text cart-title "Your order" size=l in=cart
  box cart-1 "Oat latte · €3.80" icon=coffee in=cart
  box cart-2 "Croissant · €2.50" in=cart
  input cart-code "Promo code" in=cart
  button cart-pay "Pay €6.30" icon=credit-card in=cart
  text cart-note "Receipt to ana@gmail.com" size=s grey in=cart
  screen paid "Paid" right-of=cart gap=140
  ellipse paid-tick "" icon=check w=80 h=80 green fill=light in=paid
  text paid-title "Ready in 4 min" size=l in=paid
  button paid-track "Track order" fill=none in=paid
  cart-pay -> paid-tick "taps Pay"
  ```
  A row in a list, as a group:
  ```
  group r1 layout=row in=web
  ellipse r1-dot "" w=14 h=14 green fill=solid in=r1
  text r1-t "order.created → POST /hooks/orders" in=r1
  pill r1-s "200 OK" green icon=circle-check in=r1
  ```
- **Screenshots: put the real screenshot on the board and mark it up.** To explain a change to
  something that exists (this line goes away, the button moves here), show the actual screen
  rather than a sketch of it. Outline the part that changes with a red box on the image, put the
  explanation in a note beside the image, and draw an arrow from the note to the box. Over a
  picture an arrow gets a light edge so it reads on any background; red ones stand out most.
  ```
  text t "When the call ends, the caption line goes away" size=l
  image call "/tmp/call-screen.png" w=720 below=t align=start
  box gone "" in=call rect=(320,600 800x60) red size=l
  text why "Captions stop with the call, so this line is hidden" w=240 right-of=call gap=80
  why -> gone red
  ```
  Measure `rect=` in the file's pixels: its size is in the stored name (`…-1440x900.png`). If you
  looked at a scaled-down copy (a 2880x1800 retina screenshot usually is), scale your numbers up
  to the file's size. Then `libreta look --scope <image>` to check each box sits on what you mean.
  Mark only what changes, in one color. For several spots, number them: `pill n1 "1" red
  fill=solid right-of=gone gap=10` sits on the image beside its box (a shape placed beside one on
  an image goes on that image too); explain the numbers in the note. For a before and
  after, put two screenshots of the same size side by side, each in a frame titled "Before" and
  "After". The human can paste or drop screenshots onto the board too: they arrive as
  `+ image h3 …`.
- **How something works:** a `libreta diagram` (below).
- **A sequence or timeline:** a `layout=row` frame of steps joined by arrows, with ellipses for
  where it starts and ends. Put the time or cost in the labels ("TLS 60 ms").
- **Numbers: bars, not digits.** One box per value with `w=` proportional to it, each bar
  `below=` the first one with `align=start` so they share a left edge, the name `left-of=` it
  and the value `right-of=` it. End with `update <frame> fit`:
  ```
  frame lat "p95 latency: the cache cuts it 7x"
  text lat-l1 "before" in=lat
  box lat-b1 "" w=420 h=36 fill=solid red right-of=lat-l1 gap=20 in=lat
  text lat-v1 "840 ms" grey right-of=lat-b1 gap=12 in=lat
  box lat-b2 "" w=60 h=36 fill=solid green below=lat-b1 align=start gap=14 in=lat
  text lat-l2 "after" left-of=lat-b2 gap=20 in=lat
  text lat-v2 "120 ms" grey right-of=lat-b2 gap=12 in=lat
  update lat fit
  ```
- **Options, or before and after:** two small sketches side by side, each showing how that option
  looks or works, plus a sticky or two for the trade-off. Not a feature matrix.
- **Data:** draw the records as cards (a box per thing, its 2–3 key fields on separate lines)
  joined by arrows, or follow one concrete record through the flow.
- **Structure and layers:** frames stacked or nested, with sizes that mean something (the big
  thing drawn big).
- **Lines anywhere:** `connect l1 (x1,y1) -- (x2,y2)` draws a line between two points (take
  coordinates from `libreta read`): dividers in a screen, an axis, a cross through an image
  placeholder.

## Drawing well (for a visual learner)

- One idea per frame. Give every frame a title that states the point ("Reads hit the cache
  first"), not just a category name.
- Labels are 1–4 words. Put the explanation in a `text` or `sticky` next to the diagram, not in
  the boxes.
- Color carries meaning. Pick one color per role and keep it: e.g. blue for clients, violet for
  services, green for data stores, orange for things that are new or changed, red for problems.
  Most shapes should stay black.
- Use `sticky` (yellow) for a short aside that belongs on the drawing, like an assumption or a
  caveat. Questions for the human go in chat.
- Use `dashed` arrows for async or optional paths and solid ones for the main path.
- Build big explanations step by step: frame 1, then frame 2 below it, and so on. The human
  watches each part appear (their view follows what you draw).
- Prefer a small picture over a paragraph: a sketch of the screen, a before/after pair, one
  concrete example that runs through every frame.
- Keep paragraphs short: 1–3 sentences per note.

## Working with the human

How their edits reach you (from `libreta changes`, `libreta read`, and at the top of your replies):
- `+ sticky h3 "…" · right of q3, outside frame qs`: a new shape and what it's next to. Their
  chat message usually says what it's for.
- `q4 text "…" → "…"` (or `text: appended "…"` for long texts): they edited your words.
- `+ pen h5 circles q2` / `crosses out q5` / `strikes through x` / `underlines x` /
  `line from a to b`: what a freehand stroke marks. Crossed out usually means "drop this",
  circled or underlined means "this one". If unsure, say how you read it on the board.
- `+ h7 h6 -> known`: they drew an arrow from their note to one of your shapes: the note is
  about that shape.
- When their chat message says "this", "here" or "why does it…", look at what they just marked or
  selected: that's what they mean. Answer in chat, and update the drawing if the answer changes it.
- `selection changed: nothing → [q1]`: they are pointing at q1 right now.
- Shapes they create get ids `h1`, `h2`, …
- `libreta history "<board>"` lists who changed what, newest first (`rev 21 · human · Connected
  “What if…” → “Google ID linked?”`). It's handy when you come back to a board after a while.
  They can also browse the history, replay it, and restore old versions in the browser. A restore
  reaches you as their change.

- `by=human` marks what they made. `pinned` marks shapes they placed by hand. Don't move, restyle
  or delete their things unless they ask. Add next to them instead.
- "This", "these" and "here" mean their selection, shown in the `human:` line of `libreta read`.
  `libreta read --scope selection` shows just that.
- If you try to change something they edited since you last looked, the engine skips it and
  says so. Read their version and adapt.
- They can reject your latest change with one click (an "Undo" button in the browser). If they
  do, you'll see it as their change: read it and ask, rather than redrawing the same thing.
- `libreta look --scope selection` (or `--scope frame:<id>`, or `--scope a,b`) shows a picture
  of that area of the board, including the human's pen marks over it. Use it when the words
  above aren't enough to understand a drawing.
