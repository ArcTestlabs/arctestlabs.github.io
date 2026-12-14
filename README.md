<div align="center">
<a id="top"></a>

<a href="https://arctestlabs.github.io" target="_blank">
  <img src="images/banner-mwqf5br8.jpg" alt="Arc Testlabs — Arc Visual" width="100%" />
</a>

<br /><br />

<a href="https://arctestlabs.github.io" target="_blank">
  <img src="assets/readme-hero.svg" alt="TESTLABS" width="380" />
</a>

<br />

**3D Visuals · Interactive Drops · Network Hub — by Arc Testlabs**

<p>
  <a href="https://arctestlabs.github.io"><img src="https://img.shields.io/badge/LIVE_SITE-arctestlabs.github.io-df3649?style=flat-square&labelColor=0e0e0e" alt="Live Site" /></a>
  <a href="https://arctestlabs.github.io/#work"><img src="https://img.shields.io/badge/WORK-Portfolio-181818?style=flat-square&labelColor=0e0e0e" alt="Work Showcase" /></a>
  <a href="https://arctestlabs.github.io/#shop"><img src="https://img.shields.io/badge/THE_SHOP-Drops-181818?style=flat-square&labelColor=0e0e0e" alt="The Shop" /></a>
  <a href="https://arctestlabs.github.io/#network"><img src="https://img.shields.io/badge/NETWORK-Links-181818?style=flat-square&labelColor=0e0e0e" alt="Network Hub" /></a>
</p>

<p>
  <a href="https://www.behance.net/ArcTestlabs"><img src="https://img.shields.io/badge/Behance-ArcTestlabs-0e0e0e?style=flat-square&logo=behance&logoColor=d9d9d9" alt="Behance" /></a>
  <a href="https://www.instagram.com/arc.testlabs/"><img src="https://img.shields.io/badge/Instagram-@arc.testlabs-0e0e0e?style=flat-square&logo=instagram&logoColor=d9d9d9" alt="Instagram" /></a>
  <a href="https://x.com/3dripper"><img src="https://img.shields.io/badge/X-@3dripper-0e0e0e?style=flat-square&logo=x&logoColor=d9d9d9" alt="X" /></a>
  <a href="https://wa.me/201026885453"><img src="https://img.shields.io/badge/WhatsApp-Hire_%2F_Contact-0e0e0e?style=flat-square&logo=whatsapp&logoColor=df3649" alt="WhatsApp" /></a>
</p>

<sub>
  <a href="#explore-the-site">Explore</a> &nbsp;·&nbsp;
  <a href="#architecture-highlights">Architecture</a> &nbsp;·&nbsp;
  <a href="#built-in-visual-editor">Visual Editor</a> &nbsp;·&nbsp;
  <a href="#owner-playbook">Owner Playbook</a> &nbsp;·&nbsp;
  <a href="#repository-map">Files</a>
</sub>

</div>

<br />

> **Zero-build interactive studio website** hosted on GitHub Pages. No bundlers, no framework overhead, no build step — powered by plain HTML, CSS, modular vanilla JS, and `site.json`, with an integrated visual editor that publishes updates straight back to this repository.

<br />

<a id="explore-the-site"></a>
<img src="assets/readme-h-explore.svg" alt="01 — Explore the Site" width="100%" />

<br />

| Section | Direct URL | What's Inside |
| :--- | :--- | :--- |
| **Main Stage** | [`arctestlabs.github.io`](https://arctestlabs.github.io) | Entry screen with **Work**, **Network**, and **The Shop** cards, marquee ticker, local clock, and custom cursor |
| **Work** | [`arctestlabs.github.io/#work`](https://arctestlabs.github.io/#work) | Project showcase featuring *Credit is art*, *Prismarine*, *Coffee depresso*, and interactive media galleries |
| **The Shop** | [`arctestlabs.github.io/#shop`](https://arctestlabs.github.io/#shop) | Digital drops and products including [**Prismarine**](https://whop.com/linktr-e070/buy-prismarine/) with multi-slide previews and checkout buttons |
| **Network** | [`arctestlabs.github.io/#network`](https://arctestlabs.github.io/#network) | Link hub (**X**, **Behance**, **Instagram**, **WhatsApp**) and the swipeable *Work with us!* card deck |

<br />

<a id="architecture-highlights"></a>
<img src="assets/readme-h-architecture.svg" alt="02 — Architecture & Highlights" width="100%" />

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Single-Row Directional Stage</h3>
      <p>
        Primary screens sit on one continuous strip (<strong>Work ◀ Main ▶ Network</strong>) while sub-pages like <strong>The Shop</strong> and custom pages slide vertically into view. Browser back/forward, swipes, and arrow keys stay synced with URL hashes.
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>FLIP Project &amp; Shop Modals</h3>
      <p>
        Cards expand smoothly from their exact grid position into media modals supporting crisp images, untouched animated GIFs, 1:1 or custom-aspect videos, Google Drive / YouTube / Vimeo embeds, audio players, and downloadable files.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Brutalist Monochrome System</h3>
      <p>
        Built around strict tokens: dark neutral base (<code>#0e0e0e</code>), elevated cards (<code>#181818</code>), <code>1px</code> hairlines, hard <code>45°</code> shadows, square <code>0px</code> corners, pixel typography (<code>Edit Undo</code> &amp; <code>Silkscreen</code>), and Testlabs red (<code>#df3649</code>) accents.
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>Zero-Build Static Delivery</h3>
      <p>
        No <code>npm install</code>, no compilation pipeline, and no backend server. Everything runs straight from static files in this repository with smooth inertia scrolling via Lenis.
      </p>
    </td>
  </tr>
</table>

<br />

<a id="built-in-visual-editor"></a>
<img src="assets/readme-h-editor.svg" alt="03 — Built-In Visual Editor" width="100%" />

<br />

Testlabs includes a full on-page visual editor so content, layouts, colors, and media can be updated directly in the browser — **completely hidden from regular visitors**.

- **Click-to-Edit Everything** — Click any red-outlined card, button, heading, or gallery item to focus-edit only that element.
- **Quick Live Preview (`Eye` Button)** — Preview what any button, link, or card triggers straight from edit mode without exiting the editor.
- **Universal Drag-and-Drop Gallery** — Drop single or multiple files of **any type** onto gallery dropzones:
  - **Images & Vectors:** JPG, PNG, WebP, SVG
  - **Animated GIFs:** Uploaded untouched so animations keep playing
  - **Video:** MP4, WebM, MOV (up to `50 MB` direct upload, or paste Google Drive / YouTube / Vimeo links for larger reels)
  - **Audio & Downloads:** MP3, WAV, ZIP, PDF, `.blend`, and asset packs rendered as playable audio or downloadable file slides
- **Shop Window Scaling & Links** — Adjust Shop popup scale separately for **Desktop** and **Phone**, style modal colors, and add custom CTA buttons or links.
- **Custom Access Triggers** — Set your preferred desktop keyboard + mouse shortcut and mobile gesture preset inside **Page Settings → Editor**.

<br />

<a id="owner-playbook"></a>
<img src="assets/readme-h-playbook.svg" alt="04 — Owner Playbook" width="100%" />

<br />

<details>
<summary><strong>1. Opening the Editor (Desktop &amp; Mobile Shortcuts)</strong></summary>
<br />

Open or toggle the editor anytime using your configured shortcut or by visiting `https://arctestlabs.github.io/#edit`:

| Device | Current / Default Trigger | Customizable Options (`Page Settings → Editor`) |
| :--- | :--- | :--- |
| **Desktop** | **`Ctrl + Shift + E`** *(configured in `site.json`; fallback `Shift + E`)* | Custom keyboard combo (`Alt + E`, `F2`, `` ` ``, etc.) + optional mouse trigger (middle click, mouse side button, Ctrl/Alt/Shift+Click, triple-click) |
| **Mobile** | **Triple-tap top brand** *(fallback: Long-press corner)* | `Triple-tap brand`, `Long-press corner`, `Three-finger tap`, `Corner edit button`, `5-tap footer`, or `Off` |

</details>

<details>
<summary><strong>2. Publishing Changes Live to GitHub</strong></summary>
<br />

1. Open the editor (`Ctrl + Shift + E` or `/#edit`).
2. Make edits, drag-and-drop new media, and preview changes.
3. Click **Save** (or open **Page Settings → Publish → GitHub connection**).
4. Enter your GitHub **Username** (`ArcTestlabs`), **Repository** (`arctestlabs.github.io`), and a **Fine-grained Personal Access Token**:
   - GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens*
   - Choose **Only select repositories** → `ArcTestlabs/arctestlabs.github.io`
   - Set permission **Contents: Read and write**
5. Your token is stored only in your browser's local storage on your device — it is **never** committed into `site.json` or any public file.
6. Hit **Save** to push `site.json` and any uploaded media; GitHub Pages updates the live site within ~1 minute.

> **Backup tip:** You can export or import a full `site.json` backup anytime from the **Publish** tab.

</details>

<details>
<summary><strong>3. Visitor Navigation &amp; Keyboard Controls</strong></summary>
<br />

| Input | Action |
| :--- | :--- |
| `←` / `→` Arrow keys | Slide horizontally between **Work**, **Main**, and **Network** |
| Horizontal swipe (touch) | Switch between primary panels |
| `Esc` | Close an open project or shop modal |
| `←` / `→` inside a modal | Step through gallery media slides |
| Back button | Return cleanly to the main stage |

</details>

<details>
<summary><strong>4. CSS Design Tokens (`styles.css`) &amp; Local Preview</strong></summary>
<br />

Core visual tokens live at the top of `styles.css` (and can also be overridden visually from the editor):

| Token | Default | Role |
| :--- | :--- | :--- |
| `--bg` | `#0e0e0e` | Stage background |
| `--card` | `#181818` | Card &amp; button surfaces |
| `--fg` / `--line` | `#d9d9d9` | Primary text &amp; `1px` borders |
| `--muted` | `#a6a6a6` | Secondary labels &amp; captions |
| `--accent` | `#df3649` | Brand highlight &amp; primary actions |
| `--sh` | `6px` | Hard `45°` box shadow offset |
| `--col` | `560px` | Centered column width |

**Preview locally in one command** (`fetch('site.json')` requires a local HTTP server rather than `file://`):

```bash
python -m http.server 8000
# Open http://localhost:8000
```

</details>

<br />

<a id="repository-map"></a>
<img src="assets/readme-h-files.svg" alt="05 — Repository Map" width="100%" />

<br />

```text
arctestlabs.github.io/
├── index.html              # Single-page stage shell (Work, Choose, Network, Shop)
├── styles.css              # Design tokens, brutalist layout, modals, and editor chrome
├── site.json               # Live site content, colors, buttons, projects, shop & shortcuts
├── router.js               # Hash routing, horizontal/sub-page transitions & swipe/key nav
├── project-transition.js   # FLIP card-to-modal engine, embeds, video, audio & file slides
├── smooth-scroll.js        # Lenis inertia scrolling bound to active view containers
├── editor-trigger.js       # Desktop keyboard/mouse & mobile gesture rules to open editor
├── editor.js               # On-page visual editor, drag-and-drop uploader & GitHub API sync
├── images/                 # Banners, covers, GIFs, and project artwork
├── videos/                 # Self-hosted MP4/WebM project reels
└── assets/                 # Favicons, fonts & README vector headings
```

---

<div align="center">

**© 2025 Arc testlabs** &nbsp;·&nbsp; Fast, raw, zero-build.

<a href="https://arctestlabs.github.io">Visit Live Site ↗</a> &nbsp;·&nbsp; <a href="#top">Back to Top ↑</a>

</div>
