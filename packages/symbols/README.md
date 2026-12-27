# @scholarkit/symbols

Find a symbol by its command, its name or a drawing of it. Polemic shows it in the Symbols panel, Cursive in the equation field.

- `src/SymbolFinder.tsx`: the panel, with the search field, the drawing area (`src/DrawingPad.tsx`) and what they find.
- `src/symbols.ts`: the list (`SYMBOLS`), and what a symbol writes (`insertionOf`). Polemic's autocomplete reads it too.
- `src/find.ts`: search, and the symbols for what the recognizer saw.
- `src/recognize.ts`: the recognizer. It runs in the page itself, so a drawing never leaves the device and it works offline.
- `src/symbols.css`: the styles. Import it in the app's CSS. It is plain CSS on the page's own tokens.
- `data/names.txt`: the commands, their packages and their names in five languages. Written by hand.
- `src/data/`: made from `names.txt` by `scripts/build.mjs`. Don't change it by hand.

Only the list of commands is in an app's first download (8 kB). The names and signs load with the first search (130 kB) and the recognizer when the drawing area opens (0.5 MB).

## Using it

```tsx
<SymbolFinder packages onPick={(symbol) => insert(insertionOf(symbol))}>
  {/* What shows while nobody searches or draws. */}
</SymbolFinder>
```

The package's own text goes into each app's catalogs: list `node_modules/@scholarkit/symbols/src` in the app's `i18n` script and catalog test. The names of the symbols are in `src/data/names`, not in the catalogs.

## Changing the list

Change `data/names.txt` and run the script. It needs a TeX installation with `latex`, `dvisvgm` and the packages in the list, and the Hand-TeX package from PyPI:

```sh
pip download handtex==1.0.5 --no-deps
unzip handtex-*.whl -d /tmp/handtex
pnpm --filter @scholarkit/symbols run data /tmp/handtex/handtex
```

The script typesets every command, so it stops at one that LaTeX doesn't know. The outlines it gets back are the signs in the list. It also asks KaTeX which commands it can show, because Cursive offers only those.

Of symbols that look the same, the one that comes first in `names.txt` is shown first. Packages that change the fonts of the whole document, such as MnSymbol and stix, are left out.

## Where the recognizer comes from

The network and the table of symbols that look alike come from [Hand-TeX](https://github.com/VoxelCubes/Hand-TeX) 1.0.5 (GPL-3.0), here in 8 bits and with only the symbols in our list. Hand-TeX learned from the drawings that people gave to [Detexify](https://github.com/kirel/detexify-data), which are available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

Because of Hand-TeX, this package is GPL-3.0 and not MIT as most shared packages are. An app or a package that uses it has to be GPL-3.0 too. `@scholarkit/editor` gets it from Cursive, through its workspace, so Binder doesn't carry it.
