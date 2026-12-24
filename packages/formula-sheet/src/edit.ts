// Changes to a sheet. Each gives a new sheet and leaves the old one as it was, for undo.

import { mathBlock, newId, type Block, type Sheet } from "@scholarkit/formula";

const withBlocks = (sheet: Sheet, blocks: Block[]): Sheet => ({
  ...sheet,
  // A sheet without a line has nowhere to type.
  blocks: blocks.length ? blocks : [mathBlock()],
});

export const replaceBlock = (sheet: Sheet, block: Block): Sheet =>
  withBlocks(
    sheet,
    sheet.blocks.map((one) => (one.id === block.id ? block : one)),
  );

/** Puts a block after another, or at the end. */
export function insertAfter(sheet: Sheet, id: string | null, block: Block): Sheet {
  const at = sheet.blocks.findIndex((one) => one.id === id);
  const blocks = [...sheet.blocks];
  const old = blocks[at];
  // An empty line gives its place to what someone adds from there.
  if (old && old.kind === "math" && !old.tex.trim() && block.kind !== "math")
    blocks.splice(at, 1, block);
  else blocks.splice(at < 0 ? blocks.length : at + 1, 0, block);
  return withBlocks(sheet, blocks);
}

/** A plot stays when its line goes: it has curves of its own. */
export const removeBlock = (sheet: Sheet, id: string): Sheet =>
  withBlocks(
    sheet,
    sheet.blocks
      .filter((one) => one.id !== id)
      .map((one) =>
        one.kind === "plot" && one.of === id ? { ...one, of: null } : one,
      ),
  );

export function moveBlock(sheet: Sheet, id: string, by: -1 | 1): Sheet {
  const at = sheet.blocks.findIndex((one) => one.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= sheet.blocks.length) return sheet;
  const blocks = [...sheet.blocks];
  [blocks[at], blocks[to]] = [blocks[to], blocks[at]];
  return withBlocks(sheet, blocks);
}

export function copyBlock(sheet: Sheet, id: string): Sheet {
  const at = sheet.blocks.findIndex((one) => one.id === id);
  if (at < 0) return sheet;
  const blocks = [...sheet.blocks];
  blocks.splice(at + 1, 0, { ...blocks[at], id: newId() });
  return withBlocks(sheet, blocks);
}
