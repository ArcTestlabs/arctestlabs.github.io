# Testlabs

One site, three screens: a choose screen, a work showcase, and the link-in-bio
network page. Square boxes, hard shadows, greyscale only.

## The three screens

| Screen | URL | What it is |
| --- | --- | --- |
| Choose | `/` | Two halves, WORK and NETWORK, split by a diagonal seam |
| Work | `/#work` | Grid of project cards |
| Network | `/#network` | The link-in-bio page, and the editor |

They are one page, not three. All three panels sit in a single row —
**WORK, then CHOOSE, then NETWORK** — and choosing a side slides the row by one
panel width. The panel order in `index.html` must stay in that order, because
`router.js` moves them by their position in that row.

Ways to move: click a half, swipe sideways, press the arrow keys, or use the
small back button in the bottom-left corner. The URLs are real, so the browser's
back button works and you can link straight to a screen.

## Files

| File | What it is | Do you edit it? |
| --- | --- | --- |
| `index.html` | The shell: head tags, the three panels, the back button | Rarely |
| `styles.css` | The whole look, for all three screens | Yes, by hand |
| `router.js` | Which panel shows, the slide, and the work grid | Sometimes |
| `editor.js` | Draws the network page and runs the editor | Rarely |
| `site.json` | Your content, including the work projects | Through the editor |
| `assets/` | Edit Undo font, favicon | No |
| `images/` | Your pictures | Add to it |

Upload all of them to the repository, keeping `assets/` and `images/` as folders.

## Editing the choose and work screens

**Same as the network page: open the editor, then click the thing you want to
change.** Anything clickable gets a blue outline and its own panel.

| Click this | You get |
| --- | --- |
| Either half of the choose screen | Label, note, background, text colour, label size |
| The work screen's small line, title or intro | That screen's words, colours, title size, card width |
| Any project card | Video, picture, title, small line, link — plus its arrange bar |

A selected card gets the same arrange bar the network buttons have: up, down,
duplicate, delete. **+ Add project** appends a card.

The editor is no longer a dead end:

- The **back button stays usable**, so you can walk back to the choose screen.
- **Arrow keys** still move between the three screens while editing.
- **Open this screen**, in either half's panel, jumps straight to that screen.
- The inspector no longer covers the page — the stage shrinks to make room.

**Screens** in Page settings remains for the things you cannot click: the shared
brand line, the seam colour, and the **slide transition** — six presets plus a
draggable curve graph and a duration slider.

The editor toolbar also carries a **Main / Work / Network** switch, so you can
jump between screens without closing the editor, and the back arrow sits on the
side you came from (right on the work screen, left on the network screen).

A colour left on **Default** follows the page colours, so "left half darker than
right" is one override: set the left Background darker, leave the right on
Default. That is how the shipped copy is set — left `#0e0e0e`, right on Default,
against a `#181818` page.

## Videos

A project card shows a video instead of a picture when it has one. Select the
card → **Media**:

- **A link** — YouTube or Vimeo. It is embedded and nothing is added to the
  repository. Best for anything large.
- **A file** — **Choose video file** uploads it like a picture, up to 20 MB.

The card's picture is still used as the poster frame before a video plays, so
give it one for a clean first paint.

Projects are stored in `site.json` under `projects.items`, but you no longer need
to touch it by hand.

## Opening a project

A project card opens to a detail view with its description and a gallery of
images, GIFs, videos and links. **Work screen settings → Opening a project**
chooses how it opens:

| Mode | Behaviour |
| --- | --- |
| **Sheet** | Covers the grid, with a close button; back to the grid exactly as it was |
| **In place** | Grows the card where it sits and pushes the rest of the grid down |

Gallery items live in the project's **Media → Gallery**: add an image or GIF, add
a video, or paste a link. Rows can be moved up and down or removed. GIFs and
videos are uploaded untouched so animation survives; ordinary photos are shrunk
like other pictures.

## Choose-screen background

**Screens → Choose screen background** adds a picture behind both halves. The
same image is drawn on both, so it lines up across the seam. With a picture set
the half colours are covered, so use **Dim** to darken it. Leave the picture
empty for the flat greyscale version.

## Opening the editor

Tap the footer on the network screen **five times**, or open `/#edit`.

The editor writes its choices as inline styles on `<html>`, so anything set
there beats the defaults in `styles.css`. Use **Default** in the editor to undo
one of its choices and fall back to the stylesheet.

## Change the look by hand

All of it is at the top of `styles.css`, in `:root`.

| Variable | Controls | Default |
| --- | --- | --- |
| `--sh` | Shadow distance, right and down | `6px` |
| `--shade` | Shadow colour — also the choose-screen seam | `#d4d4d4` |
| `--lift` | How far a button rises before it is pressed | `2px` |
| `--col` | Column width on the network screen | `560px` |
| `--gap` | Space between blocks | `24px` |
| `--bg` | Page background, all three screens | `#f2f2f2` |
| `--card` | Buttons and cards | `#ffffff` |
| `--line` | Hairlines and borders | `#d9d9d9` |
| `--fg` | Body text | `#111111` |
| `--muted` | Secondary text | `#707070` |
| `--ph` | Empty picture area | `#e2e2e2` |
| `--font` | Everything except headings | system UI |
| `--font-head` | Name, work title, choose labels | follows `--font` |

Dark mode repeats the same names further down, one step darker. Change both
blocks (`@media (prefers-color-scheme: dark)` and `:root[data-theme="dark"]`)
or dark mode will drift out of step.

The choose screen lives under `/* ---------- the choose screen ---------- */`.
The diagonal seam is the gap between the two clipped halves, and it takes
`--shade`. The halves are full-screen layers clipped with `clip-path`; the
percentages there are of the whole screen, which is why both use full-width
padding instead of a two-column grid.

## The rules

These are the identity, not preferences:

- Greyscale only — black, white, greys. Solid fills, no gradients.
- Square corners. `border-radius` stays `0`.
- One hard shadow, 45° down-right, never blurred.
- Blue `#3b82f6` belongs to the editor and must never appear on the page.

The press is what makes the shadow feel physical: a button rises `--lift` on
hover, then drops by `--sh` when clicked and lands exactly on its own shadow, so
the shadow disappears at the moment it bottoms out. Change `--sh` and the press
follows.

## Publishing

**Save** in the editor writes `site.json` (and any new pictures) into the
repository through the GitHub API. GitHub Pages shows it about a minute later.
The access token lives in `localStorage` on the device that entered it — never
in these files.

Connect once from **Page settings → Publish → GitHub connection**. The token
needs *Contents: Read and write* on that repository and nothing else.

**Download backup** and **Load a backup** work without GitHub at all.

### Testing locally

Opening `index.html` straight from disk shows fallback content — a browser
blocks a local file from reading `site.json`, so the page falls back to its
built-in defaults. To see the real thing locally, serve the folder over HTTP:

```
python -m http.server 8000
```

then open `http://127.0.0.1:8000/`.

## Keyboard

| Keys | Does |
| --- | --- |
| `←` `→` | Move between the three screens |
| `Ctrl`/`Cmd` + `S` | Save and publish, in the editor |
| `Ctrl`/`Cmd` + `Z` | Undo, in the editor |
| `Ctrl`/`Cmd` + `Shift` + `Z` | Redo, in the editor |
| `Esc` | Close a pop-up, then deselect |
