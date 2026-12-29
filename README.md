<p align="center">
  <a href="https://scholarkit.app/polemic"><img src="assets/readme/polemic-icon.svg" alt="Polemic website" height="80"></a>
</p>

<h1 align="center">Polemic</h1>

<p align="center">
  <strong>Write, compile, revise</strong><br>
  A modern LaTeX editing experience, with a live PDF preview, comments and review links.
</p>

<p align="center">
  <a href="https://github.com/dwarsbit/polemic-oss/actions/workflows/ci.yml"><img src="https://github.com/dwarsbit/polemic-oss/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/dwarsbit/polemic-oss/releases"><img src="https://img.shields.io/github/v/tag/dwarsbit/polemic-oss?label=version&sort=semver&color=623E64" alt="Latest version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/dwarsbit/polemic-oss?color=623E64" alt="License"></a>
  <a href="https://scholarkit.app/download"><img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-623E64" alt="Platforms: macOS, Windows and Linux"></a>
</p>

<p align="center">
  <a href="https://scholarkit.app/polemic">Website</a> ·
  <a href="https://scholarkit.app/docs/polemic/">Documentation</a> ·
  <a href="https://scholarkit.app/download">Download</a>
</p>

<p align="center">
  <img src="assets/readme/editor.png" alt="The editor with the files of a paper on the left, a LaTeX file in the middle and the PDF preview on the right" width="800">
</p>

Polemic is an open-source desktop editor for LaTeX, for macOS, Windows and
Linux. It compiles with the TeX distribution on your machine and keeps your
files where they are. A free Scholarkit account adds online services: review
links, grammar checking in almost every language and cloud compile, with
more storage and compile time on the Plus and Pro plans. The
[documentation](https://scholarkit.app/docs/polemic/) covers installation, your first
project and every feature below.

## Features

### Write

- **Code editor**: completion for commands, environments, labels and
  citations across your whole project, with math previews as you write.
- **Visual editor**: your paper as a document, with headings, lists, math
  and figures shown as they look. Anything Polemic doesn't model stays
  exactly as you wrote it.
- **Assets**: all your images and PDFs in one place, with tags and search.
  Insert a figure with the right path and width.
- **BibTeX and Zotero**: every entry in your bibliography, searchable, with
  unused and missing entries marked. Cite from Zotero too, and from the
  binders in your Scholarkit account.
- **Grammar checking**: spelling and grammar underlined as you write, in
  English. With a free Scholarkit account, almost every language.
- **Templates**: start a project as an article, a report, a thesis, a
  Beamer presentation, a conference poster with a QR code, or a paper for
  ACM, IEEE, Springer LNCS or Elsevier.
- **Draft talk or poster**: the assistant drafts a Beamer talk or a poster
  from your paper, next to it, using only the paper's text, figures,
  tables and citations. Each frame and block says which section it comes
  from, and the draft names any number the paper doesn't have. Undo the
  draft, or keep it.

### Compile

- **Live PDF with SyncTeX**: the PDF updates next to your source. Go from
  the PDF to the LaTeX and back.
- **Fixes for compile errors**: one-click fixes for common errors. For the
  rest, ask the assistant.
- **Assistant** (optional, your own AI provider): a chat that reads your
  project and helps with LaTeX errors, packages, tables and layout. You
  review every change.
- **Cloud compile** (Scholarkit account): compile online, with no TeX
  distribution to install. Your plan sets how much cloud compile you get.

### Revise

- **Comments**: mark passages with comments by category, from "Source
  needed" to "Wording", without touching the LaTeX.
- **Review links** (Scholarkit account): reviewers read your paper in
  their browser and comment, and their comments arrive in your editor.
- **Snapshots and Git**: keep the history of your project with built-in
  snapshots or Git, and push to GitHub or GitLab.

Projects you receive from others are safe to open and compile: Polemic runs
`latexmk` with `-norc`, so a `latexmkrc` inside the project never runs
(your own `~/.latexmkrc` still applies), and Git runs with every
command-running setting of the project's `.git/config` blanked and hooks
switched off. See the [security page](https://scholarkit.app/docs/polemic/reference/security).

## Compared with Overleaf and TeXstudio

|                                | Polemic              | Overleaf | TeXstudio |
| ------------------------------ | -------------------- | -------- | --------- |
| Runs on                        | Desktop and browser  | Browser  | Desktop   |
| Works offline                  | Yes                  | No       | Yes       |
| Files on your own machine      | Yes                  | No       | Yes       |
| Open source                    | Yes                  | Yes      | Yes       |
| Visual editor                  | Yes                  | Yes      | No        |
| Live PDF preview               | Yes                  | Yes      | Yes       |
| SyncTeX                        | Yes                  | Yes      | Yes       |
| Compile without installing TeX | Yes, with an account | Yes      | No        |
| Comments                       | Yes                  | Yes      | No        |
| Review links                   | Yes, with an account | Yes      | No        |
| Edit together in real time     | Yes, with Pro        | Yes      | No        |

- **Compared with Overleaf**: Overleaf runs in the browser. Polemic runs on
  your desktop and works offline, and with a free account also in your
  browser. With Pro, co-authors edit together in real time in both, with
  each other's cursors and names in the text. Reviewers comment from a
  link, and their comments come back to your editor.
- **Compared with TeXstudio**: both are desktop editors that compile with
  your own TeX distribution. Polemic adds a visual editor, comments, Zotero
  and review links.
- **Switching to Polemic**: your projects work as they are. Polemic opens
  any folder of LaTeX files, whether it comes from Overleaf or TeXstudio.

The full comparison is on the [compare page](https://scholarkit.app/compare).

## The Scholarkit apps

Polemic is one of eleven open-source apps for students and academics. One free
Scholarkit account keeps your projects together.

| App                                         | What it's for                                                   | Source code                                              |
| ------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| [Binder](https://scholarkit.app/binder)     | Collect, read and understand your sources                       | [binder-oss](https://github.com/dwarsbit/binder-oss)     |
| [Polemic](https://scholarkit.app/polemic)   | Write, compile and revise your paper in LaTeX                   | [polemic-oss](https://github.com/dwarsbit/polemic-oss)   |
| [Cursive](https://scholarkit.app/cursive)   | Turn your notes into talks, tutorials and sites                 | [cursive-oss](https://github.com/dwarsbit/cursive-oss)   |
| [Waypoint](https://scholarkit.app/waypoint) | Plan your courses, keep up and know what to review              | [waypoint-oss](https://github.com/dwarsbit/waypoint-oss) |
| [Primer](https://scholarkit.app/primer)     | Practice for your exams and keep what you learn on cards        | [primer-oss](https://github.com/dwarsbit/primer-oss)     |
| [Rapport](https://scholarkit.app/rapport)   | Turn an interview recording into a checked transcript           | [rapport-oss](https://github.com/dwarsbit/rapport-oss)   |
| [Automata](https://scholarkit.app/automata) | Build and test automata, parse with grammars and draw L-systems | [automata-oss](https://github.com/dwarsbit/automata-oss) |
| [Figure](https://scholarkit.app/figure)     | Draw diagrams for your paper, slides and notes                  | [figure-oss](https://github.com/dwarsbit/figure-oss)     |
| [Logic](https://scholarkit.app/logic)       | Make truth tables and write proofs that are checked as you go   | [logic-oss](https://github.com/dwarsbit/logic-oss)       |
| [Formula](https://scholarkit.app/formula)   | Solve equations, plot functions and check your own steps        | [formula-oss](https://github.com/dwarsbit/formula-oss)   |
| [Chart](https://scholarkit.app/chart)       | Make charts from your data, with the numbers behind them        | [chart-oss](https://github.com/dwarsbit/chart-oss)       |

## Develop

Polemic is a Tauri app: a React front end in `src/` and a Rust back end in
`src-tauri/`.

This repository mirrors Polemic's folder in the Scholarkit monorepo, where
it is developed, and is updated with every change there. Pull requests are
welcome here: an accepted one is applied in Scholarkit and comes back with
the next update. [CONTRIBUTING.md](CONTRIBUTING.md) says how.

### Requirements

- Node.js 26 or later and pnpm
- Rust (stable) with cargo
- A TeX distribution on your PATH: TeX Live, MacTeX or MiKTeX, including
  `latexmk`

### Run

```bash
pnpm install
pnpm tauri dev
```

### Check

CI runs the same checks on every pull request.

```bash
pnpm lint
pnpm test
cd src-tauri && cargo test
```

### Build

```bash
pnpm tauri build
```

### More

- [Sign in with GitHub and GitLab](docs/sign-in.md): how the sign-in
  buttons work and how a fork uses its own OAuth apps
- [The browser build](docs/web.md): the same front end in a browser,
  for the Polemic server
- [Releasing](docs/releasing.md): how a version is built and published
- [Code signing](docs/signing.md): the secrets that sign the macOS and
  Windows builds
- [Content style](CONTENT.md): the rules for all public text, from the
  Polemic design system. Change them there first.
- [Interface languages](packages/i18n/README.md): every message goes
  through `t()`; `pnpm i18n` updates the catalogs in `src/locales`

## License

[GPL-3.0](LICENSE)

Polemic recognizes drawn symbols with the model of [Hand-TeX](https://github.com/VoxelCubes/Hand-TeX)
(GPL-3.0). It learned from the drawings of [Detexify](https://github.com/kirel/detexify-data), which are
available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
