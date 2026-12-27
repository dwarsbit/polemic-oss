# @scholarkit/formula-sheet

The page of Formula, on the engine in [`packages/formula`](../formula/README.md). It draws what the
engine finds and holds all its words. Formula, Cursive and Polemic use it, so a change here is a
change to all three.

- `SheetView`: a sheet on its paper, with its answers, steps, plots and the bar to add to it.
  `useResults(sheet, solver)` keeps up with its answers
- `FormulaDialog`: a sheet over a document. What it saves is the plot as SVG and PDF, with the sheet
  inside for the next time
- `FormulaCard`: what shows under an equation in a text: solve it, plot it, see the steps. The
  formulas above it count
- `sharedSolver()`: one engine for the whole page. It asks `POST /api/math` what the browser can't
  work out
- `serverThrough(post)`: our server for a desktop app, whose Rust side sends the question
- `src/shown.ts`: whether readers see Formula in Cursive and Polemic, in every build
- `src/words.tsx`: every answer, problem and step in words

Import `@scholarkit/formula-sheet/formula.css` in the app's CSS, after KaTeX's. It uses the app's own
tokens, such as `--tint`, and follows dark mode by the class `dark`.

New texts go in the catalogs of each app that shows them: run `pnpm i18n` there.
