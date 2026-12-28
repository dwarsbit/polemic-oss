# @scholarkit/formula

The engine of [Formula](../../apps/formula): it reads formulas, solves them, shows the steps, checks someone's own work and draws plots. It has no interface and no text of its own. What it finds comes back as data, such as the rule behind a step, and the app puts it into words. The interface that the apps share is in [`@scholarkit/formula-sheet`](../formula-sheet).

## Three rounds

1. **In the browser.** [Compute Engine](https://cortexjs.io/compute-engine/) (MIT) works in a web worker, so the page never waits for it. Most of what students ask ends here, also offline.
2. **On the server.** What the browser can't do goes to `POST /api/math`, where SymPy works on it.
3. **By numbers.** An equation that no formula solves, such as cos x = x, gets its solutions as decimals.

Every answer is checked before anyone sees it, whoever found it: a solution is filled in, an integral is differentiated back, and two forms of a formula are compared at a few places. A reply from the server that doesn't hold is dropped.

## Files

| File                                           | What it does                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `tree.ts`                                      | A formula as a tree, with the heads that both sides know                     |
| `read.ts`, `write.ts`                          | LaTeX to a tree and back                                                     |
| `evaluate.ts`, `check.ts`                      | Works a tree out in numbers, and checks answers with it                      |
| `solve.ts`, `work.ts`, `poly.ts`, `ce.ts`      | The answers: equations, systems, inequalities, calculus, matrices            |
| `isolate.ts`, `steps.ts`                       | How an equation or a derivative is worked out, step by step                  |
| `equal.ts`, `holds.ts`, `where.ts`             | Shows that two sides are equal, and where that holds                         |
| `verify.ts`                                    | Check my steps: whether each line follows from the one before                |
| `mark.ts`                                      | Marks a whole worked solution, and works out the answer and one way to it    |
| `vary.ts`                                      | The same exercise with other numbers, whose answer is as neat                |
| `model.ts`, `open.ts`, `link.ts`               | The sheet, the check of one that comes from outside, and a sheet in a link   |
| `line.ts`, `scope.ts`, `run.ts`                | What each line asks, and what it leaves for the lines below                  |
| `jobs.ts`, `worker.ts`, `host.ts`, `solver.ts` | The work in a web worker, with a time limit, and the three rounds            |
| `curve.ts`, `limits.ts`, `runs.ts`             | What a curve is: a function, an equation or inequality in x and y, or a path |
| `sight.ts`                                     | What part of the plane a plot shows when nobody says                         |
| `shade.ts`                                     | The area under or between curves, and how large it is                        |
| `table.ts`, `fitting.ts`, `numbers.ts`         | Measured points as they were typed, and the function that fits them          |
| `plot.ts`                                      | The picture of all that, which `@scholarkit/plots` draws                     |
| `node.ts`, `node-worker.ts`                    | The same jobs on a server, on threads that can be stopped                    |
| `latex.ts`, `page.ts`, `kept.ts`               | A sheet as LaTeX and as one picture, and the sheet kept in a file            |

`src/index.ts` is what a page loads. It never imports Compute Engine, which is large: that only loads in the worker, and a test keeps it so.

`src/problems.ts` holds the problems that the tests solve, with the answers as the page shows them. Apps use the source as it is. `pnpm build` makes `dist` for the API, which imports `@scholarkit/formula/node`: Primer's worked solutions are marked there.
