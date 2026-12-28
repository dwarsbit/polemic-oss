/**
 * The Tiptap extension set for the visual (.tex) editor.
 *
 * Everything here mirrors the JSON contract of `parseTex` /
 * `serializeTex`. Modelled content is real Tiptap nodes; everything
 * else is an atom carrying its exact LaTeX source in a `src` attr,
 * shown as raw text that becomes editable in place (double-click, or
 * selection for math — the Overleaf pattern).
 */

import {
  Extension,
  InputRule,
  Node,
  mergeAttributes,
  textblockTypeInputRule,
  type Editor,
  type NodeViewRendererProps,
} from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Heading } from "@tiptap/extension-heading";
import { ListItem } from "@tiptap/extension-list-item";
import {
  NodeSelection,
  Selection,
  TextSelection,
  Plugin,
  type Transaction,
} from "@tiptap/pm/state";
import { wrapIn } from "@tiptap/pm/commands";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Decoration,
  DecorationSet,
  type NodeView,
  type ViewMutationRecord,
} from "@tiptap/pm/view";
import type { PreambleAttrs } from "./doc-types";
import { REF_CMDS, THEOREM_ENVS, missingTheoremName, parseTex } from "./parse";
import { suggestInPreamble, visualSuggestAuthor } from "./track-changes";
import { reportSuggestMessage } from "@/lib/changes-view";
import { parseChanges } from "@/lib/changes";
import { showDirectNote } from "@/lib/direct-note";
import { editTitleText, titleFieldText } from "@/lib/title-edit";
import { assetKind } from "@/lib/assets";
import { includeInSnippet } from "@/lib/doc-structure";
import { ensurePackages, usepackage } from "@/lib/editor-figure";
import { moleculePicture, moleculesIn } from "@/lib/molecule";
import { ensureInMainFile } from "@/lib/main-preamble";
import { openIncludeTarget } from "@/lib/include-nav";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { VisualTable } from "@/components/VisualTable";
import { tablePackages } from "@/lib/table-borders";
import { tableIn } from "@/lib/table-float";
import type { TablePaste } from "@/lib/table-paste";
import { runPanelCommand } from "@/lib/panel-commands";
import { readAsset, readProjectFile, type FileEntry } from "@/lib/tauri";
import {
  diagramBehind,
  editableDiagram,
  editDiagram,
  editLabel,
  editMolecule,
  useDiagramsStore,
} from "@/store/diagrams";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";
import { useUiStore } from "@/store/ui";
import { renderMathHtml, splitMathSrc } from "./math-render";
import { t } from "@scholarkit/i18n";
import { withMoleculeCode } from "@scholarkit/molecule-editor/host";
import { openContextMenu, showMenu, type MenuItem } from "@scholarkit/menu";

// ---------------------------------------------------------------------------
// Generic editable-raw node view

interface RawViewSpec {
  className: string;
  /** The text offered for editing (full source, or the math body). */
  editText(src: string): string;
  /** Rebuild the source from edited text. */
  buildSrc(oldSrc: string, text: string): string;
  /** Enter editing when the node is (node-)selected, not on dblclick. */
  editOnSelect?: boolean;
  /** Preview element; defaults to the raw-source look. */
  preview?: (src: string) => HTMLElement;
  /** A context menu for the node, or null for the native default. */
  contextMenu?: (src: string) => MenuItem[] | null;
  /** Cmd/Ctrl+click on the preview, with the clicked offset into the
   *  source when known; true when handled. */
  modClick?: (src: string, offset: number | null) => boolean;
}

/**
 * An atom node view with a raw-source editing mode: a preview that
 * flips into a contenteditable div carrying the exact LaTeX. Commits
 * on blur or Escape as a single node-attr transaction, so undo stays
 * one step.
 */
class EditableRawView implements NodeView {
  dom: HTMLElement;
  protected editor: Editor;
  protected node: PMNode;
  protected getPos: () => number | undefined;
  private spec: RawViewSpec;
  private editing = false;
  private editable: HTMLDivElement | null = null;

  constructor(
    editor: Editor,
    node: PMNode,
    getPos: () => number | undefined,
    spec: RawViewSpec,
  ) {
    this.editor = editor;
    this.node = node;
    this.getPos = getPos;
    this.spec = spec;
    this.dom = document.createElement(node.isInline ? "span" : "div");
    this.dom.className = spec.className;
    // LaTeX, not prose: native spellcheck skips the atom entirely
    // (its raw editor opts out on its own).
    this.dom.setAttribute("spellcheck", "false");
    this.render();
    this.dom.addEventListener("dblclick", (event) => {
      // Double-clicks inside an in-place input (e.g. a meta pill's)
      // are the input's business — word selection, not raw editing.
      if ((event.target as HTMLElement | null)?.tagName === "INPUT") {
        return;
      }
      this.startEditing();
    });
    if (spec.modClick !== undefined) {
      // Ahead of ProseMirror's own mousedown (on an ancestor), which
      // would node-select the atom.
      this.dom.addEventListener("mousedown", (event) => {
        if (this.editing || !(event.metaKey || event.ctrlKey)) return;
        const offset = sourceOffsetAt(this.dom, event.clientX, event.clientY);
        if (spec.modClick?.(this.node.attrs.src, offset)) {
          event.preventDefault();
          event.stopPropagation();
        }
      });
    }
    if (spec.contextMenu !== undefined) {
      this.dom.addEventListener("contextmenu", (event) => {
        const items = spec.contextMenu?.(this.node.attrs.src);
        if (items === null || items === undefined || items.length === 0) return;
        openContextMenu(event, items, { text: true });
      });
    }
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    const srcChanged = node.attrs.src !== this.node.attrs.src;
    this.node = node;
    if (!this.editing && srcChanged) this.render();
    return true;
  }

  selectNode() {
    this.dom.classList.add("vis-selected");
    if (this.spec.editOnSelect) this.startEditing();
  }

  deselectNode() {
    this.dom.classList.remove("vis-selected");
    if (this.spec.editOnSelect) this.stopEditing();
  }

  stopEvent(event: Event): boolean {
    // Escape cancels the raw editor first — its editable is covered
    // by the in-place guard below, but it must keep its shortcut.
    if (this.editing && event instanceof KeyboardEvent && event.key === "Escape") {
      this.stopEditing();
      return true;
    }
    // The in-place editors of meta pills (the preamble card's
    // Title/Author/Date) manage their own events; letting them
    // through makes ProseMirror act on the node selection and eat
    // the whole node.
    const target = event.target as HTMLElement | null;
    if (target !== null && this.dom.contains(target)) {
      if (target.tagName === "INPUT" || target.isContentEditable) {
        return true;
      }
    }
    if (!this.editing) return false;
    return this.dom.contains(event.target as globalThis.Node);
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy() {}

  /** The preview element for a source (subclass hook). */
  protected preview(src: string): HTMLElement {
    const pre = document.createElement(nodeIsInline(this.node) ? "span" : "pre");
    pre.className = "vis-raw-src";
    pre.textContent = src;
    return pre;
  }

  private render() {
    const src = this.node.attrs.src;
    this.dom.replaceChildren(
      this.spec.preview !== undefined ? this.spec.preview(src) : this.preview(src),
    );
  }

  /** Re-render the preview (subclass state changes, e.g. collapsing). */
  protected refresh() {
    if (!this.editing) this.render();
  }

  private startEditing() {
    if (this.editing) return;
    this.editing = true;
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    editable.className = "vis-raw-edit";
    editable.setAttribute("spellcheck", "false");
    editable.textContent = this.spec.editText(this.node.attrs.src);
    editable.addEventListener("blur", () => this.stopEditing());
    this.dom.replaceChildren(editable);
    this.editable = editable;
    queueMicrotask(() => editable.focus());
  }

  private stopEditing() {
    if (!this.editing) return;
    const text = this.editable?.innerText ?? "";
    this.editable = null;
    this.editing = false;
    const src = this.spec.buildSrc(this.node.attrs.src, text);
    const pos = this.getPos();
    if (src !== this.node.attrs.src && pos !== undefined) {
      this.editor.view.dispatch(
        this.editor.view.state.tr.setNodeMarkup(pos, undefined, {
          ...this.node.attrs,
          src,
        }),
      );
      this.sourceChanged();
    } else {
      this.render();
    }
  }

  /** The raw source was edited (subclass hook). */
  protected sourceChanged() {}
}

function nodeIsInline(node: PMNode): boolean {
  return node.isInline;
}

/**
 * The character offset under a point within a raw preview, whose text
 * is the node's source verbatim; null when the browser cannot tell.
 */
function sourceOffsetAt(root: HTMLElement, x: number, y: number): number | null {
  let node: globalThis.Node | null = null;
  let offset = 0;
  const doc = root.ownerDocument as Document & {
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => {
      offsetNode: globalThis.Node;
      offset: number;
    } | null;
  };
  if (typeof doc.caretPositionFromPoint === "function") {
    const position = doc.caretPositionFromPoint(x, y);
    if (position !== null) ({ offsetNode: node, offset } = position);
  } else if (typeof doc.caretRangeFromPoint === "function") {
    const range = doc.caretRangeFromPoint(x, y);
    if (range !== null) ({ startContainer: node, startOffset: offset } = range);
  }
  if (node === null || node.nodeType !== 3 || !root.contains(node)) return null;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let before = 0;
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    if (text === node) return before + offset;
    before += text.textContent?.length ?? 0;
  }
  return null;
}

/** Cmd/Ctrl+click on a raw node: open the file an include names. */
function openIncludeIn(src: string, offset: number | null): boolean {
  const include = includeInSnippet(src, offset);
  if (include === null) return false;
  void openIncludeTarget(include.spec);
  return true;
}

// ---------------------------------------------------------------------------
// Math views

/** KaTeX preview, falling back to the raw source when it cannot render. */
function mathPreview(src: string, display: boolean): HTMLElement {
  const el = document.createElement(display ? "div" : "span");
  el.className = display ? "vis-math-display" : "vis-math-inline";
  const html = renderMathHtml(src, display);
  if (html !== null) {
    el.innerHTML = html;
    return el;
  }
  const raw = document.createElement("span");
  raw.className = "vis-math-error";
  raw.textContent = src;
  el.replaceChildren(raw);
  return el;
}

/** The math node view factory: KaTeX preview, raw body on selection. */
function mathNodeView(display: boolean) {
  return ({ editor, node, getPos }: NodeViewRendererProps) =>
    new EditableRawView(editor, node, getPos, {
      className: `vis-math${display ? " vis-math-block" : " vis-math-inline-node"}`,
      editText: (src) => splitMathSrc(src).body,
      buildSrc: (oldSrc, text) => {
        const { prefix, suffix } = splitMathSrc(oldSrc);
        return prefix + text + suffix;
      },
      editOnSelect: true,
      preview: (src) => mathPreview(src, display),
    });
}

// ---------------------------------------------------------------------------
// Figure views

/** The path inside the first `\includegraphics` in a float, if any. */
export function graphicsPath(src: string): string | null {
  const m = /\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(src);
  return m === null ? null : m[1];
}

/** Rough caption text: the first non-nested `{...}` of `\caption`. */
export function captionText(src: string): string | null {
  const m = /\\caption\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/.exec(src);
  return m === null || m[1].trim().length === 0 ? null : m[1].trim();
}

class FigureView extends EditableRawView {
  private objectUrl: string | null = null;
  private unfollow: () => void;

  constructor(editor: Editor, node: PMNode, getPos: () => number | undefined) {
    super(editor, node, getPos, {
      className: "vis-figure",
      editText: (src) => src,
      buildSrc: (_old, text) => text,
    });
    // A diagram that is drawn or saved again: the same path, a new picture.
    const show = () => {
      if (graphicsPath(this.node.attrs.src) !== null) this.refresh();
    };
    const stops = [
      useDiagramsStore.subscribe((now, before) => now.saves !== before.saves && show()),
      useProjectStore.subscribe((now, before) => {
        if (now.files === before.files) return;
        const path = graphicsPath(this.node.attrs.src);
        if (path !== null && (diagramBehind(path) === null) === this.isDiagram) show();
      }),
    ];
    this.unfollow = () => stops.forEach((stop) => stop());
  }

  /** Whether the picture on show is a diagram's. */
  private get isDiagram(): boolean {
    return this.dom.querySelector(".vis-figure-diagram") !== null;
  }

  destroy() {
    this.unfollow();
    if (this.objectUrl !== null) URL.revokeObjectURL(this.objectUrl);
  }

  update(node: PMNode): boolean {
    // A float that became a table the grid reads: the table view takes it.
    if (isTableFloat(node.attrs.src)) return false;
    return super.update(node);
  }

  protected preview(src: string): HTMLElement {
    const card = document.createElement("figure");
    card.className = "vis-figure-card";
    const path = graphicsPath(src);
    const caption = captionText(src);
    if (path !== null) {
      const frame = document.createElement("div");
      frame.className = "vis-figure-frame";
      const img = document.createElement("img");
      img.alt = path;
      img.className = "vis-figure-img";
      frame.replaceChildren(img);
      card.append(frame);
      const diagram = diagramBehind(path);
      const editable = editableDiagram(path);
      if (editable !== null) frame.append(this.editButton(editable));
      frame.classList.toggle("vis-figure-diagram", diagram !== null);
      void this.loadThumb(path, img, diagram);
    }
    const [molecule] = path === null ? moleculesIn(src) : [];
    if (molecule) {
      const code = src.slice(molecule.from, molecule.to);
      const frame = document.createElement("div");
      frame.className = "vis-figure-frame vis-figure-diagram";
      const img = document.createElement("img");
      img.alt = molecule.name;
      img.className = "vis-figure-img";
      frame.replaceChildren(img);
      if (this.editor.isEditable)
        frame.append(this.button(t("Edit molecule"), () => this.editMolecule(code)));
      card.append(frame);
      void this.drawMolecule(code, img);
    }
    const meta = document.createElement("figcaption");
    const badge = document.createElement("span");
    badge.className = "vis-figure-path";
    badge.textContent = path ?? (molecule ? t("Molecule") : "float");
    meta.append(badge);
    if (caption !== null) {
      const cap = document.createElement("span");
      cap.className = "vis-figure-caption";
      cap.textContent = caption;
      meta.append(cap);
    }
    card.append(meta);
    return card;
  }

  private editButton(diagram: string): HTMLButtonElement {
    return this.button(editLabel(diagram), () => editDiagram(diagram));
  }

  /** Opens the drawing in a figure's code, and puts what comes back in its place. */
  private editMolecule(code: string) {
    const { view } = this.editor;
    editMolecule(code, (next) => {
      // The text may have changed meanwhile, by someone else too.
      let done = false;
      view.state.doc.descendants((node, pos) => {
        if (done || typeof node.attrs.src !== "string") return !done;
        const src = node.attrs.src;
        const change = withMoleculeCode(src, code, next);
        if (!change) return true;
        const text = src.slice(0, change.from) + change.insert + src.slice(change.to);
        view.dispatch(
          view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: text }),
        );
        done = true;
        return false;
      });
      if (done) ensurePackages(["chemfig"]);
      return done;
    });
  }

  private async drawMolecule(code: string, img: HTMLImageElement) {
    const svg = await moleculePicture(code).catch(() => null);
    if (svg) img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  private button(label: string, act: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "vis-figure-edit";
    button.textContent = label;
    // The figure stays as it is: no selection, no source on a double click.
    for (const type of ["mousedown", "dblclick"])
      button.addEventListener(type, (event) => event.stopPropagation());
    button.addEventListener("click", act);
    return button;
  }

  private async loadThumb(path: string, img: HTMLImageElement, diagram: string | null) {
    const { project } = useProjectStore.getState();
    if (project === null || (diagram === null && assetKind(path) !== "raster")) return;
    try {
      const bytes = await readAsset(project.path, diagram ?? path);
      const type = diagram === null ? undefined : "image/svg+xml";
      const url = URL.createObjectURL(
        new Blob([bytes.slice().buffer as ArrayBuffer], { type }),
      );
      if (this.objectUrl !== null) URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = url;
      // The view may have moved on while loading.
      if (this.dom.isConnected && graphicsPath(this.node.attrs.src) === path) {
        img.src = url;
      } else {
        URL.revokeObjectURL(url);
        this.objectUrl = null;
      }
    } catch {
      // Missing file: the path badge already says everything.
    }
  }
}

// ---------------------------------------------------------------------------
// Table floats: edited in place

/** Set by an insert so the next table view starts in its first cell. */
let focusNextTable = false;

/** The next table float that appears starts with its first cell in edit. */
export function focusNextInsertedTable() {
  focusNextTable = true;
}

/** Set by the paste of a table so the next table view says so. */
let pastedNextTable: PastedTable | null = null;

/** A table that was pasted, with the clipboard's plain text. */
export type PastedTable = Pick<TablePaste, "rows" | "columns" | "plainLatex"> & {
  text: string;
};

/** The next table float that appears was pasted. */
export function noteNextPastedTable(pasted: PastedTable) {
  pastedNextTable = pasted;
}

/** Plain text as paragraphs, one per line, as a plain paste makes them. */
function plainParagraphs(text: string) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  return lines.map((line) =>
    line.length > 0
      ? { type: "paragraph", content: [{ type: "text", text: line }] }
      : { type: "paragraph" },
  );
}

/** Whether a float's source shows as an editable table. */
export function isTableFloat(src: string): boolean {
  return graphicsPath(src) === null && tableIn(src) !== null;
}

/**
 * A table float drawn as a table you edit where it stands (the
 * VisualTable component). Every change replaces the node's source in
 * one transaction; a source that stops being a table the grid reads
 * hands the node back to the figure view.
 */
class TableView implements NodeView {
  dom: HTMLElement;
  private editor: Editor;
  private node: PMNode;
  private getPos: () => number | undefined;
  private root: Root;
  private autoFocus: boolean;
  private pasted: PastedTable | null;
  private destroyed = false;

  constructor(editor: Editor, node: PMNode, getPos: () => number | undefined) {
    this.editor = editor;
    this.node = node;
    this.getPos = getPos;
    this.autoFocus = focusNextTable;
    focusNextTable = false;
    this.pasted = pastedNextTable;
    pastedNextTable = null;
    this.dom = document.createElement("div");
    this.dom.className = "vis-figure vis-table-float";
    this.dom.setAttribute("spellcheck", "false");
    this.root = createRoot(this.dom);
    // After the editor's own render: a React root may not render
    // from inside another component's render.
    queueMicrotask(() => this.render());
  }

  private render() {
    if (this.destroyed) return;
    const editor = this.editor;
    this.root.render(
      createElement(VisualTable, {
        src: this.node.attrs.src as string,
        readOnly: !editor.isEditable,
        autoFocus: this.autoFocus,
        onChange: (src: string) => this.setSource(src),
        onPackages: (packages: string[]) => {
          for (const pkg of packages) ensurePackage(editor, pkg);
        },
        onExit: (side: "before" | "after") => this.exit(side),
        onUndo: () => editor.commands.undo(),
        onRedo: () => editor.commands.redo(),
        onDelete: () => {
          const pos = this.getPos();
          if (pos === undefined) return;
          editor.view.dispatch(
            editor.view.state.tr.delete(pos, pos + this.node.nodeSize),
          );
          editor.view.focus();
        },
        pasted:
          this.pasted === null
            ? undefined
            : {
                rows: this.pasted.rows,
                columns: this.pasted.columns,
                onUnformatted:
                  this.pasted.plainLatex === null
                    ? undefined
                    : () => this.pasteWithoutFormatting(),
                onPlain:
                  this.pasted.text === "" ? undefined : () => this.pasteAsPlainText(),
              },
      }),
    );
    this.autoFocus = false;
  }

  private setSource(src: string) {
    const pos = this.getPos();
    if (pos === undefined || src === this.node.attrs.src) return;
    if (!/\\end\s*\{[^}]*\}\s*$/.test(src)) {
      // A note from under the table that is text after it now.
      this.editor.commands.insertContentAt(
        { from: pos, to: pos + this.node.nodeSize },
        parseTex(src).content ?? [],
      );
      return;
    }
    this.editor.view.dispatch(
      this.editor.view.state.tr.setNodeMarkup(pos, undefined, {
        ...this.node.attrs,
        src,
      }),
    );
  }

  /** Swap the pasted table for the one with only its text. */
  private pasteWithoutFormatting() {
    const latex = this.pasted?.plainLatex ?? null;
    if (latex === null) return;
    this.pasted = null;
    for (const pkg of tablePackages(latex)) ensurePackage(this.editor, pkg);
    this.setSource(latex);
  }

  /** Swap the pasted table for the clipboard's plain text. */
  private pasteAsPlainText() {
    const pos = this.getPos();
    if (pos === undefined || this.pasted === null) return;
    const text = this.pasted.text;
    this.pasted = null;
    this.editor
      .chain()
      .focus()
      .insertContentAt(
        { from: pos, to: pos + this.node.nodeSize },
        plainParagraphs(text),
      )
      .run();
  }

  /** Put the cursor in the text before or after the table. */
  private exit(side: "before" | "after") {
    const pos = this.getPos();
    if (pos === undefined) return;
    const { state } = this.editor.view;
    const at = side === "before" ? pos : pos + this.node.nodeSize;
    const selection = Selection.near(state.doc.resolve(at), side === "before" ? -1 : 1);
    this.editor.view.dispatch(state.tr.setSelection(selection).scrollIntoView());
    this.editor.view.focus();
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type || !isTableFloat(node.attrs.src)) return false;
    this.node = node;
    this.render();
    return true;
  }

  selectNode() {
    this.dom.classList.add("vis-selected");
  }

  deselectNode() {
    this.dom.classList.remove("vis-selected");
  }

  /** The table handles its own typing, clicks and menus. */
  stopEvent(event: Event): boolean {
    const target = event.target as globalThis.Node | null;
    if (target === null || !this.dom.contains(target)) return false;
    // A drag of the whole block still goes to the editor.
    return !(event.type === "dragstart" && target === this.dom);
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy() {
    this.destroyed = true;
    const root = this.root;
    // Not during the editor's own update: React may be rendering.
    queueMicrotask(() => root.unmount());
  }
}

// ---------------------------------------------------------------------------
// Modeled environments (quote family; theorems join with a name line)

/** The `\newtheorem` declarations in the preamble's raw source: env → display name. */
function newtheoremNames(editor: Editor): Map<string, string> {
  const names = new Map<string, string>();
  const preamble = findPreamble(editor);
  if (preamble === null) return names;
  const re = /\\newtheorem\*?\s*\{([^}]*)\}(?:\s*\[[^\]]*\])?\s*\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(preamble.attrs.src)) !== null) {
    names.set(m[1], m[2]);
  }
  return names;
}

/** Is an environment theorem-like: amsthm standard or `\newtheorem`-declared? */
function isTheoremEnv(editor: Editor, env: string): boolean {
  return THEOREM_ENVS.has(env) || newtheoremNames(editor).has(env);
}

/** The display name of a theorem environment ("Theorem", "Lemma", ...). */
function theoremDisplayName(editor: Editor, env: string): string {
  const declared = newtheoremNames(editor).get(env);
  if (declared !== undefined && declared.length > 0) return declared;
  return env.charAt(0).toUpperCase() + env.slice(1);
}

/** The chrome class of an environment block. */
function envBlockClass(editor: Editor, node: PMNode): string {
  const theorem = isTheoremEnv(editor, node.attrs.env) ? " vis-theorem" : "";
  return `vis-env vis-env-${node.attrs.env}${theorem}`;
}

/** A modeled environment: styled chrome around real content; theorem
 *  envs get a name line whose title (the `[...]` after `\begin{env}`)
 *  edits in place. */
class EnvBlockView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private editor: Editor;
  private node: PMNode;
  private getPos: () => number | undefined;
  private editingOpt = false;

  constructor(editor: Editor, node: PMNode, getPos: () => number | undefined) {
    this.editor = editor;
    this.node = node;
    this.getPos = getPos;
    this.dom = document.createElement("div");
    this.dom.className = envBlockClass(editor, node);
    this.contentDOM = document.createElement("div");
    this.contentDOM.className = "vis-env-content";
    this.dom.append(this.header(), this.contentDOM);
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    const envChanged = node.attrs.env !== this.node.attrs.env;
    const optChanged = node.attrs.opt !== this.node.attrs.opt;
    const theoremChanged =
      isTheoremEnv(this.editor, this.node.attrs.env) !==
      isTheoremEnv(this.editor, node.attrs.env);
    this.node = node;
    this.dom.className = envBlockClass(this.editor, node);
    if ((envChanged || optChanged || theoremChanged) && !this.editingOpt) {
      this.dom.replaceChildren(this.header(), this.contentDOM);
    }
    return true;
  }

  stopEvent(event: Event): boolean {
    // Keys typed into the title input are the input's business.
    const target = event.target as HTMLElement | null;
    return target !== null && target.tagName === "INPUT" && this.dom.contains(target);
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    // Content mutations are ProseMirror's; chrome mutations are ours.
    return !this.contentDOM.contains(mutation.target) && mutation.type !== "selection";
  }

  /** The theorem name line, or an empty span for non-theorem envs. */
  private header(): HTMLElement {
    const head = document.createElement("div");
    if (!isTheoremEnv(this.editor, this.node.attrs.env)) {
      head.hidden = true;
      return head;
    }
    head.className = "vis-env-theorem-name";
    const name = document.createElement("span");
    name.textContent = theoremDisplayName(this.editor, this.node.attrs.env);
    head.append(name, this.optPill());
    const dot = document.createElement("span");
    dot.textContent = ".";
    head.append(dot);
    return head;
  }

  /** The editable theorem title: the env's `[opt]`, or a "+" to add one. */
  private optPill(): HTMLElement {
    const value = this.node.attrs.opt;
    const pill = document.createElement("button");
    pill.type = "button";
    const empty = value === null || value === undefined || value.length === 0;
    pill.className = `vis-env-theorem-opt${empty ? " vis-env-theorem-add" : ""}`;
    pill.textContent = empty ? "+" : `(${value})`;
    pill.title = empty
      ? t("Add a title (the [..] after \\begin{env})")
      : t("Title: click to edit (the [..] after \\begin{env})");
    pill.addEventListener("click", () => {
      if (this.editingOpt) return;
      this.editingOpt = true;
      const input = document.createElement("input");
      input.type = "text";
      input.className = "vis-env-theorem-input";
      input.setAttribute("spellcheck", "false");
      input.value = value ?? "";
      pill.replaceChildren(input);
      queueMicrotask(() => input.focus());
      const commit = () => {
        if (!this.editingOpt) return;
        this.editingOpt = false;
        const pos = this.getPos();
        if (pos === undefined) {
          this.dom.replaceChildren(this.header(), this.contentDOM);
          return;
        }
        const next = input.value.trim().length > 0 ? input.value : null;
        if (next === this.node.attrs.opt) {
          this.dom.replaceChildren(this.header(), this.contentDOM);
          return;
        }
        this.editor.view.dispatch(
          this.editor.view.state.tr.setNodeMarkup(pos, undefined, {
            ...this.node.attrs,
            opt: next,
          }),
        );
      };
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        if (event.key === "Escape") {
          input.value = value ?? "";
          commit();
        }
      });
    });
    return pill;
  }
}

// ---------------------------------------------------------------------------
// Preamble view: the title card — title, author, and date, edited in
// place. The rest of the preamble stays out of sight (Code face,
// Document settings, Packages); double-clicking the card's padding
// still opens it as raw source.

/** The inner `{…}` content of a single command like `\author{A}`. */
export function commandContent(src: string | null): string | null {
  if (src === null) return null;
  const m = /^\\[a-zA-Z]+\*?\s*(?:\[[^\]]*\])?\s*\{([\s\S]*)\}$/.exec(src);
  if (m === null) return null;
  const inner = m[1].trim();
  return inner.length > 0 ? inner : null;
}

class PreambleView extends EditableRawView {
  /** A pill pressed while another was being edited: committing that
   *  edit re-renders the card and swallows the click, so the new
   *  card opens this one itself. */
  private pendingEdit: MetaKey | null = null;

  stopEvent(event: Event): boolean {
    // The card's own buttons (the summary bar, the metadata pills)
    // handle their clicks: letting a mousedown through node-selects
    // the preamble atom, and the next stray keypress would delete
    // the whole node.
    if (
      event.type === "mousedown" &&
      (event.target as HTMLElement | null)?.closest("button") !== null
    ) {
      return true;
    }
    return super.stopEvent(event);
  }

  constructor(editor: Editor, node: PMNode, getPos: () => number | undefined) {
    super(editor, node, getPos, {
      className: "vis-preamble",
      editText: (src) => src,
      buildSrc: (_old, text) => text,
    });
  }

  /** Suggest mode records the title, author and date, not the rest. */
  protected sourceChanged() {
    if (visualSuggestAuthor() === null) return;
    showDirectNote(
      this.dom.getBoundingClientRect(),
      this.editor.view.dom.getBoundingClientRect(),
    );
  }

  protected preview(): HTMLElement {
    const card = document.createElement("div");
    card.className = "vis-preamble-card";
    // The title sits centered on its own line, author and date below.
    const meta = document.createElement("div");
    meta.className = "vis-preamble-meta";
    // Double-clicks among the pills (their padding included) select
    // text in the inputs; they must not open the raw source editor.
    meta.addEventListener("dblclick", (event) => event.stopPropagation());
    const refresh = () => this.refresh();
    const pill = (
      key: MetaKey,
      label: string,
      iconPaths: string | null,
    ): HTMLElement => {
      const element = metaPill(
        this.editor,
        key,
        label,
        iconPaths,
        this.node.attrs[key],
        true,
        refresh,
      );
      element.addEventListener("mousedown", () => {
        const other = card.querySelector('[data-editing="true"]');
        if (other !== null && other !== element) this.pendingEdit = key;
      });
      if (this.pendingEdit === key) {
        this.pendingEdit = null;
        // After the focus change that triggered this render settles.
        setTimeout(() => element.click(), 0);
      }
      return element;
    };
    const titleRow = document.createElement("div");
    titleRow.className = "vis-preamble-meta-title";
    titleRow.append(pill("titleSrc", t("Title"), null));
    const pillsRow = document.createElement("div");
    pillsRow.className = "vis-preamble-meta-row";
    pillsRow.append(
      pill("authorSrc", t("Author"), USER_ICON),
      pill("dateSrc", t("Date"), CALENDAR_ICON),
    );
    meta.append(titleRow, pillsRow);
    card.append(meta);
    return card;
  }
}

// ---------------------------------------------------------------------------
// Title block: \maketitle has no visible marker; the preamble card is
// the title. When it is missing, the editor shows a warning banner.

/** Small inline SVG icon (lucide-style stroke icons). */
function svgIcon(paths: string, className = "vis-title-icon"): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return wrap;
}

/** Lucide "pilcrow" for the heading chip, which opens the heading-level menu. */
const PILCROW_ICON =
  '<path d="M13 4v16"/><path d="M17 4v16"/><path d="M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/>';

const USER_ICON =
  '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>';
const CALENDAR_ICON =
  '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>';

/** The preamble node of an editor, with its position, or null. */
function findPreamble(editor: Editor): { pos: number; attrs: PreambleAttrs } | null {
  let found: { pos: number; attrs: PreambleAttrs } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "preamble") {
      found = { pos, attrs: node.attrs as PreambleAttrs };
      return false;
    }
    return true;
  });
  return found;
}

/**
 * Set one of the title metadata commands in the preamble: `value`
 * becomes `\cmd{value}`; an empty value removes the command. In
 * suggest mode the change is a suggestion inside the command.
 */
export function setPreambleMeta(
  editor: Editor,
  key: "titleSrc" | "authorSrc" | "dateSrc",
  value: string,
): boolean {
  const preamble = findPreamble(editor);
  if (preamble === null) return false;
  const cmdName =
    key === "titleSrc" ? "title" : key === "authorSrc" ? "author" : "date";
  const author = visualSuggestAuthor();
  const src = preamble.attrs[key];
  const current = commandContent(src) ?? "";
  const edited = editTitleText(
    current,
    value.trim().length > 0 ? value : "",
    author?.id ?? null,
  );
  if (!edited.ok) {
    reportSuggestMessage(edited.message);
    return false;
  }
  if (edited.source === current) return true;
  // `\title[short]{…}` keeps its short form.
  const head =
    (current !== "" && /^\\[a-zA-Z]+\*?\s*(?:\[[^\]]*\])?\s*\{/.exec(src ?? "")?.[0]) ||
    `\\${cmdName}{`;
  const next = edited.source.trim().length > 0 ? `${head}${edited.source}}` : null;
  const attrs = { ...preamble.attrs, [key]: next };
  const { tr } = editor.view.state;
  editor.view.dispatch(
    author === null
      ? tr.setNodeMarkup(preamble.pos, undefined, attrs)
      : suggestInPreamble(tr, preamble.pos, attrs, author),
  );
  return true;
}

/** Insert a `\maketitle` block right after the preamble. */
export function insertMaketitle(editor: Editor): boolean {
  const preamble = findPreamble(editor);
  if (preamble === null) return false;
  const node = editor.state.schema.nodes.titleBlock.create({ src: "\\maketitle" });
  const tr = editor.view.state.tr.insert(preamble.pos + 1, node);
  editor.view.dispatch(tr);
  return true;
}

// ---------------------------------------------------------------------------
// The Insert menu: environments, packages, \newtheorem declarations

/** The quote family the Insert menu offers. */
export const INSERT_QUOTE_ENVS: { env: string; label: string }[] = [
  { env: "quote", label: t("Quote") },
  { env: "quotation", label: t("Quotation") },
  { env: "center", label: t("Center") },
  { env: "abstract", label: t("Abstract") },
];

/** The theorem family the Insert menu offers: the standard names plus
 *  whatever `\\newtheorem` declared in this document's preamble. */
export function insertTheoremEnvEntries(
  editor: Editor,
): { env: string; label: string; declared: boolean }[] {
  const standard = [...THEOREM_ENVS].map((env) => ({
    env,
    label: env.charAt(0).toUpperCase() + env.slice(1),
    declared: false,
  }));
  const declared = [...newtheoremNames(editor)]
    .filter(([env]) => !THEOREM_ENVS.has(env))
    .map(([env, name]) => ({
      env,
      label: name.length > 0 ? name : env,
      declared: true,
    }));
  return [...standard, ...declared];
}

/**
 * Insert an environment at the caret, context-dependent: an empty
 * paragraph is replaced by it, any other block is wrapped — the quote
 * button's semantics. A doc-level selection (a fresh mount
 * node-selects the preamble atom) appends at the document's end
 * instead of wrapping the preamble.
 */
export function insertEnvBlock(editor: Editor, env: string): void {
  const tr = envBlockInsertion(editor, env);
  if (tr !== null) editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/** The transaction of `insertEnvBlock`, null when the block can't be wrapped. */
function envBlockInsertion(editor: Editor, env: string): Transaction | null {
  const { $from } = editor.state.selection;
  if ($from.parent.type.name === "paragraph" && $from.parent.content.size === 0) {
    const block = editor.state.schema.nodes.envBlock.create({ env, opt: null }, [
      editor.state.schema.nodes.paragraph.create(),
    ]);
    const tr = editor.view.state.tr;
    tr.replaceWith($from.before(), $from.after(), block);
    tr.setSelection(TextSelection.near(tr.doc.resolve($from.before() + 2)));
    return tr;
  }
  if ($from.parent.type.name === "doc") {
    const block = editor.state.schema.nodes.envBlock.create({ env, opt: null }, [
      editor.state.schema.nodes.paragraph.create(),
    ]);
    const tr = editor.view.state.tr;
    const at = tr.doc.content.size;
    tr.insert(at, block);
    tr.setSelection(TextSelection.near(tr.doc.resolve(at + 2)));
    return tr;
  }
  let wrapped: Transaction | null = null;
  wrapIn(editor.state.schema.nodes.envBlock, { env, opt: null })(
    editor.view.state,
    (tr) => {
      wrapped = tr;
    },
  );
  return wrapped;
}

/**
 * Insert a theorem environment from the Insert menu, with what it needs
 * in the preamble to compile, as one undo step. In one transaction, so
 * that the preamble stays as it is when the insert doesn't go through:
 * suggest mode refuses to wrap a paragraph.
 */
export function insertTheorem(editor: Editor, env: string): void {
  const tr = envBlockInsertion(editor, env);
  if (tr !== null) {
    const before = editor.view.state.doc;
    const preamble = findPreamble(editor);
    const attrs = preamble === null ? null : withTheorem(preamble.attrs, env);
    if (preamble !== null && attrs !== null) {
      tr.setNodeMarkup(tr.mapping.map(preamble.pos), undefined, attrs);
    }
    editor.view.dispatch(tr.scrollIntoView());
    // A chapter: its main file holds the preamble.
    if (preamble === null && editor.view.state.doc !== before) {
      void ensureInMainFile({ packages: ["amsthm"], theorem: env });
    }
  }
  editor.view.focus();
}

/** Is a package loaded, judging by the preamble's `\\usepackage` block? */
function hasPackage(packagesSrc: string | null, pkg: string): boolean {
  if (packagesSrc === null) return false;
  const re = new RegExp(String.raw`\\usepackage(?:\[[^\]]*\])?\{[^}]*\b${pkg}\b`);
  return re.test(packagesSrc);
}

/** The preamble with `\\usepackage{pkg}`, the same one when it is loaded. */
function withPackage(attrs: PreambleAttrs, pkg: string): PreambleAttrs {
  const { packagesSrc } = attrs;
  if (hasPackage(packagesSrc, pkg)) return attrs;
  const line = usepackage(pkg);
  return {
    ...attrs,
    packagesSrc: packagesSrc === null ? line : `${packagesSrc}\n${line}`,
  };
}

/** Whether this document has the preamble, or its main file does. */
export function hasPreamble(editor: Editor): boolean {
  return findPreamble(editor) !== null;
}

/**
 * Load `\\usepackage{pkg}` when it is not there yet. One undo step;
 * false when it is already loaded, or when this is a chapter: then its
 * main file gets the package.
 */
export function ensurePackage(editor: Editor, pkg: string): boolean {
  const preamble = findPreamble(editor);
  if (preamble === null) {
    void ensureInMainFile({ packages: [pkg] });
    return false;
  }
  const attrs = withPackage(preamble.attrs, pkg);
  if (attrs === preamble.attrs) return false;
  editor.view.dispatch(
    editor.view.state.tr.setNodeMarkup(preamble.pos, undefined, attrs),
  );
  return true;
}

/**
 * Declare a theorem environment: `\\newtheorem{env}{Name}` joins the
 * preamble's raw source, with amsthm loaded first — one undo step.
 * `name` may be empty (the capitalized env name is used). Returns
 * false when the env name is not plain letters or the file has no
 * preamble to hold the declaration.
 */
export function addNewtheorem(editor: Editor, env: string, name: string): boolean {
  if (!/^[a-zA-Z]+$/.test(env)) return false;
  const preamble = findPreamble(editor);
  if (preamble === null) return false;
  editor.view.dispatch(
    editor.view.state.tr.setNodeMarkup(
      preamble.pos,
      undefined,
      withNewtheorem(preamble.attrs, env, name),
    ),
  );
  return true;
}

/** The preamble with amsthm and `\\newtheorem{env}{Name}`. */
function withNewtheorem(
  preamble: PreambleAttrs,
  env: string,
  name: string,
): PreambleAttrs {
  const display =
    name.trim().length > 0 ? name.trim() : env.charAt(0).toUpperCase() + env.slice(1);
  const attrs = withPackage(preamble, "amsthm");
  // A line of its own, after everything: also after a command that the
  // layout puts back at the end of the raw source, such as \title.
  const { layout } = attrs;
  const commandAtEnd =
    layout?.slots.some(({ at }) => at === layout.src.length) ?? false;
  const fresh = /(^|\n)$/.test(attrs.src) && !commandAtEnd;
  return {
    ...attrs,
    src: `${attrs.src}${fresh ? "" : "\n"}\\newtheorem{${env}}{${display}}`,
  };
}

/**
 * The preamble with which a theorem environment from the Insert menu
 * compiles: amsthm loaded, and the environment declared when nothing
 * defines it yet. Null when it has all of that.
 */
function withTheorem(preamble: PreambleAttrs, env: string): PreambleAttrs | null {
  const { documentclassSrc, packagesSrc, src } = preamble;
  const source = [documentclassSrc, packagesSrc, src].filter(Boolean).join("\n");
  const name = missingTheoremName(source, env);
  const attrs =
    name === null
      ? withPackage(preamble, "amsthm")
      : withNewtheorem(preamble, env, name);
  return attrs === preamble ? null : attrs;
}

type MetaKey = "titleSrc" | "authorSrc" | "dateSrc";

/** One metadata pill (author or date): a value chip that edits in place. */
const META_CMDS: Record<MetaKey, string> = {
  titleSrc: "title",
  authorSrc: "author",
  dateSrc: "date",
};

/** A title field at rest: its text, with the suggestions marked. */
function renderTitleText(into: HTMLElement, source: string) {
  into.replaceChildren();
  const roots = parseChanges(source).filter((c) => c.kind !== "highlight");
  let cursor = 0;
  const piece = (
    from: number,
    to: number,
    className?: string,
    author?: string | null,
  ) => {
    if (from >= to) return;
    const text = titleFieldText(source.slice(from, to));
    if (className === undefined) return into.append(text);
    const span = document.createElement("span");
    span.className = `vis-change ${className}`;
    if (author) span.dataset.author = author;
    span.textContent = text;
    into.append(span);
  };
  for (const change of roots) {
    // Nested in one that is already shown.
    if (change.range.from < cursor) continue;
    piece(cursor, change.range.from);
    const { added, deleted, author } = change;
    if (deleted) piece(deleted.from, deleted.to, "vis-del", author);
    if (deleted && added) into.append(" ");
    if (added) piece(added.from, added.to, "vis-ins", author);
    cursor = change.range.to;
  }
  piece(cursor, source.length);
}

function metaPill(
  editor: Editor,
  key: MetaKey,
  label: string,
  iconPaths: string | null,
  src: string | null,
  enabled: boolean,
  onCommit: () => void,
): HTMLElement {
  const isTitle = key === "titleSrc";
  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = `vis-title-pill${isTitle ? " vis-title-edit" : ""}`;
  pill.title = t("{label}: click to edit (stored as \\{value})", {
    label,
    value: META_CMDS[key],
  });
  if (!enabled) {
    pill.disabled = true;
    pill.title = t("The file has no preamble to store this in");
  }
  if (iconPaths !== null) pill.append(svgIcon(iconPaths));
  const text = document.createElement("span");
  const value = commandContent(src);
  /** What is edited: the text with every suggestion accepted. */
  const plain = value === null ? "" : titleFieldText(value);
  if (value === null) text.textContent = `Add ${label.toLowerCase()}`;
  else renderTitleText(text, value);
  if (value === null) text.classList.add("vis-title-pill-empty");
  pill.append(text);

  pill.addEventListener("click", () => {
    if (!enabled || pill.dataset.editing === "true") return;
    pill.dataset.editing = "true";
    // A node selection on the preamble (e.g. from clicking the card's
    // padding) must not outlive this edit: the next stray keypress
    // would delete the whole node. Park the caret in the text after
    // the preamble instead.
    const preamble = findPreamble(editor);
    const selection = editor.state.selection;
    if (
      preamble !== null &&
      selection instanceof NodeSelection &&
      selection.from === preamble.pos
    ) {
      const $after = editor.state.doc.resolve(
        Math.min(selection.from + 1, editor.state.doc.content.size),
      );
      editor.view.dispatch(
        editor.view.state.tr.setSelection(TextSelection.near($after)),
      );
    }
    // The text span itself becomes editable: the exact same element
    // in the exact same box, so focusing cannot shift anything — the
    // inline-edit feel, with no input metrics to fight.
    text.contentEditable = "true";
    text.spellcheck = false;
    text.textContent = plain;
    text.focus();
    // The caret lands after the text, like clicking into any prose.
    const range = document.createRange();
    range.selectNodeContents(text);
    range.collapse(false);
    const domSelection = window.getSelection();
    domSelection?.removeAllRanges();
    domSelection?.addRange(range);
    const commit = () => {
      const next = text.textContent ?? "";
      text.contentEditable = "false";
      setPreambleMeta(editor, key, next);
      // The attr transaction may not touch this node, so refresh here.
      onCommit();
    };
    text.addEventListener("blur", commit);
    text.addEventListener("keydown", (event) => {
      // Select all means this field: the browser would select the
      // whole document around it.
      if (event.key.toLowerCase() === "a" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        window.getSelection()?.selectAllChildren(text);
      }
      if (event.key === "Enter") {
        event.preventDefault();
        text.blur();
      }
      if (event.key === "Escape") {
        text.textContent = plain;
        text.blur();
      }
    });
    // Paste stays plain text, never markup.
    text.addEventListener("paste", (event) => {
      event.preventDefault();
      const paste = event.clipboardData?.getData("text/plain") ?? "";
      document.execCommand("insertText", false, paste);
    });
  });
  return pill;
}

/** \maketitle draws nothing: Title, Author, and Date show once, in
 *  the preamble card. The empty element keeps the node in the doc. */
class TitleCardView implements NodeView {
  dom: HTMLElement;
  private node: PMNode;

  constructor(node: PMNode) {
    this.node = node;
    this.dom = document.createElement("div");
    this.dom.className = "vis-title-card";
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    return true;
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy() {}
}

// ---------------------------------------------------------------------------
// Pill views (cite / ref / label)

/** An input rule turning a typed `\cmd{keys}` into a pill node, selected
 *  so its raw editor opens right away. The matched text becomes the
 *  node's verbatim src, spacing and optional argument included. */
function pillInputRule(find: RegExp, typeName: string) {
  return new InputRule({
    find,
    handler: ({ state, range }) => {
      const src = state.doc.textBetween(range.from, range.to);
      const node = state.schema.nodes[typeName]?.create({ src });
      if (node === undefined || node === null) return null;
      const tr = state.tr;
      tr.delete(range.from, range.to);
      tr.replaceWith(range.from, range.from, node);
      selectNodeAt(tr, range.from, typeName);
    },
  });
}

/** The keys argument of a command like \cite[p.3]{a,b}. */
function commandKeys(src: string): string {
  const m = /^\\([a-zA-Z]+)\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(src);
  if (m === null) return src;
  return m[2]
    .split(",")
    .map((k) => k.trim())
    .join(", ");
}

/** The pill preview: an @-icon chip with the command's keys. The pill
 *  chrome lives on the wrapper (EditableRawView's dom), so the
 *  content span carries no pill classes of its own. */
function pillPreview(src: string): HTMLElement {
  const dom = document.createElement("span");
  const icon = document.createElement("span");
  icon.className = "vis-pill-icon";
  icon.textContent = "@";
  const text = document.createElement("span");
  text.textContent = commandKeys(src);
  dom.replaceChildren(icon, text);
  return dom;
}

// --- Hygiene statuses, from the project's cross-file indexes ---

/** A pill's hygiene status: a class and a tooltip. */
interface PillStatus {
  cls: string;
  title: string;
}

/** The keys inside a pill command's braces, split on commas. */
function pillKeys(src: string): string[] {
  const m = /^\\[a-zA-Z]+\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(src);
  if (m === null) return [];
  return m[1]
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key.length > 0);
}

/** Does the current document carry a pill of `type` naming `key`? */
function docDefines(editor: Editor, type: string, key: string): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (node.type.name === type && pillKeys(node.attrs.src).includes(key)) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

/** Cited keys that no .bib file defines (only when a bibliography exists). */
function citeStatus(_editor: Editor, src: string): PillStatus | null {
  const defined = Object.values(useProjectStore.getState().citeKeysByFile).flat();
  if (defined.length === 0) return null;
  const known = new Set(defined);
  const missing = pillKeys(src).filter((key) => !known.has(key));
  if (missing.length === 0) return null;
  return {
    cls: "vis-pill-warn",
    title: t("No BibTeX entry with key {join}", {
      join: missing.map((key) => `"${key}"`).join(", "),
    }),
  };
}

/** A reference to a label no file defines. */
function refStatus(editor: Editor, src: string): PillStatus | null {
  const name = pillKeys(src)[0];
  if (name === undefined) return null;
  const known = new Set(Object.values(useProjectStore.getState().labelsByFile).flat());
  if (known.has(name) || docDefines(editor, "label", name)) return null;
  return { cls: "vis-pill-warn", title: t('Undefined label "{name}"', { name }) };
}

/** A label no file references. */
function labelStatus(editor: Editor, src: string): PillStatus | null {
  const name = pillKeys(src)[0];
  if (name === undefined) return null;
  const known = new Set(Object.values(useProjectStore.getState().refsByFile).flat());
  if (known.has(name) || docDefines(editor, "ref", name)) return null;
  return {
    cls: "vis-pill-unused",
    title: t('Label "{name}" is not referenced', { name }),
  };
}

/** A pill that recomputes its hygiene status when the project's
 *  cross-file indexes change (saves and file reads elsewhere). The
 *  status classes and tooltip land on the wrapper, the pill itself. */
class PillView extends EditableRawView {
  private statusFn: (editor: Editor, src: string) => PillStatus | null;
  private unsubscribe: () => void;

  constructor(
    editor: Editor,
    node: PMNode,
    getPos: () => number | undefined,
    className: string,
    contextMenu: ((src: string) => MenuItem[] | null) | undefined,
    status: (editor: Editor, src: string) => PillStatus | null,
  ) {
    super(editor, node, getPos, {
      className: `vis-pill ${className}`,
      editText: (src) => src,
      buildSrc: (_old, text) => text,
      editOnSelect: true,
      preview: (src) => pillPreview(src),
      contextMenu,
    });
    this.statusFn = status;
    this.applyStatus();
    this.unsubscribe = useProjectStore.subscribe(() => {
      this.applyStatus();
      this.refresh();
    });
  }

  update(node: PMNode): boolean {
    const ok = super.update(node);
    if (ok) this.applyStatus();
    return ok;
  }

  destroy() {
    this.unsubscribe();
  }

  private applyStatus(): void {
    const status = this.statusFn(this.editor, this.node.attrs.src);
    this.dom.classList.toggle("vis-pill-warn", status?.cls === "vis-pill-warn");
    this.dom.classList.toggle("vis-pill-unused", status?.cls === "vis-pill-unused");
    if (status !== null) {
      this.dom.title = status.title;
    } else {
      this.dom.removeAttribute("title");
    }
  }
}

/**
 * The cite/ref/label pill: keys as a chip, the full command editable
 * in place on selection (the math pattern), a context menu for
 * navigation, and a hygiene status badge.
 */
function pillNodeView(
  className: string,
  contextMenu: ((src: string) => MenuItem[] | null) | undefined,
  status: (editor: Editor, src: string) => PillStatus | null,
): (props: NodeViewRendererProps) => NodeView {
  return ({ editor, node, getPos }: NodeViewRendererProps) =>
    new PillView(editor, node, getPos, className, contextMenu, status);
}

/** Project .tex paths, depth first. */
function texFilePaths(entries: FileEntry[]): string[] {
  const paths: string[] = [];
  const walk = (list: FileEntry[]) => {
    for (const entry of list) {
      if (entry.isDir) walk(entry.children);
      else if (entry.path.toLowerCase().endsWith(".tex")) paths.push(entry.path);
    }
  };
  walk(entries);
  return paths;
}

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Jump to a \label definition: the active file's live buffer first,
 * then every .tex in the project (unsaved buffers over disk).
 */
async function jumpToLabel(name: string): Promise<void> {
  if (name.length === 0) return;
  const labelRe = new RegExp(`\\\\label\\s*\\{${escapeForRegExp(name)}\\}`);
  const lineOfLabel = (text: string): number | null => {
    const at = text.search(labelRe);
    return at === -1 ? null : text.slice(0, at).split("\n").length;
  };
  const jump = (file: string, line: number) => {
    const { activeFile } = useProjectStore.getState();
    const goTo = () => useEditorStore.getState().jumpTo(line);
    if (file === activeFile) {
      goTo();
      return;
    }
    void useProjectStore.getState().openFile(file).then(goTo);
  };

  const { project, files, buffers, activeFile } = useProjectStore.getState();
  const activeContent =
    activeFile !== null
      ? (buffers[activeFile] ?? useEditorStore.getState().content)
      : null;
  if (activeContent !== null) {
    const line = lineOfLabel(activeContent);
    if (line !== null && activeFile !== null) {
      jump(activeFile, line);
      return;
    }
  }
  if (project === null) return;
  for (const path of texFilePaths(files)) {
    if (path === activeFile) continue;
    const content =
      buffers[path] ?? (await readProjectFile(project.path, path).catch(() => null));
    if (content === null) continue;
    const line = lineOfLabel(content);
    if (line !== null) {
      jump(path, line);
      return;
    }
  }
}

/** A citation's context menu: reveal it in the Bibliography panel. */
function citeMenu(src: string): MenuItem[] | null {
  return [
    {
      label: t("Show in bibliography"),
      onSelect: () => {
        const key = commandKeys(src).split(",")[0]?.trim() ?? "";
        useUiStore.getState().setBibliographySearch(key);
        runPanelCommand("show-bibliography");
      },
    },
  ];
}

/** A reference's context menu: jump to the \label it points at. */
function refMenu(src: string): MenuItem[] | null {
  return [
    {
      label: t("Jump to definition"),
      onSelect: () => void jumpToLabel(commandKeys(src)),
    },
  ];
}

// ---------------------------------------------------------------------------
// Extensions

const TexDocument = Document.extend({
  addAttributes() {
    return {
      wrapped: { default: false },
      postamble: { default: "" },
    };
  },
});

// ---------------------------------------------------------------------------
// Headings: kind pairs, markdown rules, and the level chip

/** A sectioning kind: the command, its display level, and its menu label. */
export interface HeadingKind {
  cmd: string;
  level: number;
  label: string;
}

/** All sectioning commands in document order. */
export const HEADING_KINDS: HeadingKind[] = [
  { cmd: "part", level: 1, label: t("Part") },
  { cmd: "chapter", level: 2, label: t("Chapter") },
  { cmd: "section", level: 3, label: t("Section") },
  { cmd: "subsection", level: 4, label: t("Subsection") },
  { cmd: "subsubsection", level: 5, label: t("Subsubsection") },
  { cmd: "paragraph", level: 6, label: t("Paragraph") },
  { cmd: "subparagraph", level: 6, label: t("Subparagraph") },
];

/** The friendly name of a sectioning command, starred included. */
function headingLabel(cmd: string): string {
  const star = cmd.endsWith("*");
  const base = cmd.replace(/\*$/, "");
  const kind = HEADING_KINDS.find((k) => k.cmd === base);
  const name = kind?.label ?? base.charAt(0).toUpperCase() + base.slice(1);
  return `${name}${star ? "*" : ""}`;
}

/** Apply a sectioning kind at the cursor; null means body text. */
export function setHeadingKind(editor: Editor, kind: HeadingKind | null): void {
  if (kind === null) {
    if (editor.isActive("heading")) editor.chain().focus().setParagraph().run();
    return;
  }
  const attrs = { cmd: kind.cmd, level: kind.level };
  if (editor.isActive("heading")) {
    editor.chain().focus().updateAttributes("heading", attrs).run();
  } else {
    editor.chain().focus().setNode("heading", attrs).run();
  }
}

/** A heading with its level chip: `[section]` in the reserved left
 *  gutter, visible on hover and while the caret is in the heading;
 *  clicking it opens the level menu. */
class HeadingView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private editor: Editor;
  private node: PMNode;
  private chip: HTMLButtonElement;

  constructor(editor: Editor, node: PMNode) {
    this.editor = editor;
    this.node = node;
    this.dom = document.createElement(`h${node.attrs.level}`);
    this.dom.className = "vis-heading";
    this.chip = this.makeChip();
    this.dom.append(this.chip);
    this.contentDOM = document.createElement("span");
    this.dom.append(this.contentDOM);
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    if (node.attrs.level !== this.node.attrs.level) return false; // recreate as h{level}
    if (node.attrs.cmd !== this.node.attrs.cmd) {
      this.node = node;
      this.chip.title = t("{headingLabel}: click to change the heading level", {
        headingLabel: headingLabel(node.attrs.cmd),
      });
      return true;
    }
    this.node = node;
    return true;
  }

  stopEvent(event: Event): boolean {
    const target = event.target as HTMLElement | null;
    return target !== null && target.closest(".vis-heading-chip") === this.chip;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    // Content mutations are ProseMirror's; chip mutations are ours.
    return !this.contentDOM.contains(mutation.target) && mutation.type !== "selection";
  }

  private makeChip(): HTMLButtonElement {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "vis-heading-chip";
    const label = headingLabel(this.node.attrs.cmd);
    chip.title = t("{label}: click to change the heading level", { label });
    chip.append(svgIcon(PILCROW_ICON, "vis-heading-chip-icon"));
    chip.addEventListener("mousedown", (event) => event.preventDefault());
    chip.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const current = this.node.attrs.cmd;
      const items: MenuItem[] = [
        ...HEADING_KINDS.map((kind) => ({
          label: kind.label,
          checked: kind.cmd === current,
          onSelect: () => setHeadingKind(this.editor, kind),
        })),
        "separator" as const,
        {
          label: t("Body text"),
          onSelect: () => setHeadingKind(this.editor, null),
        },
      ];
      const box = chip.getBoundingClientRect();
      showMenu({ x: box.left, y: box.bottom + 2, entries: items });
    });
    return chip;
  }
}

/** The `#`-shortcut pairs: article-document mapping, section first. */
const MARKDOWN_HEADINGS: { hashes: number; kind: HeadingKind }[] = [
  { hashes: 1, kind: HEADING_KINDS[2]! }, // # → section
  { hashes: 2, kind: HEADING_KINDS[3]! }, // ## → subsection
  { hashes: 3, kind: HEADING_KINDS[4]! }, // ### → subsubsection
  { hashes: 4, kind: HEADING_KINDS[5]! }, // #### → paragraph
  { hashes: 5, kind: HEADING_KINDS[6]! }, // ##### → subparagraph
];

const TexHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      cmd: { default: "section" },
      opt: { default: null },
    };
  },
  addNodeView() {
    return ({ editor, node }: NodeViewRendererProps) => new HeadingView(editor, node);
  },
  // Replace the built-in `#` rules: they create level-1..6 headings
  // with a mismatched cmd. Ours write consistent cmd/level pairs.
  addInputRules() {
    return MARKDOWN_HEADINGS.map(({ hashes, kind }) =>
      textblockTypeInputRule({
        find: new RegExp(`^#{${hashes}}\\s$`),
        type: this.type,
        getAttributes: () => ({ cmd: kind.cmd, level: kind.level }),
      }),
    );
  },
});

/** Marks the heading that holds the caret, so its chip stays visible. */
const HeadingCaret = Extension.create({
  name: "headingCaret",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const { $from } = state.selection;
            if ($from.parent.type.name !== "heading") return DecorationSet.empty;
            const start = $from.before();
            return DecorationSet.create(state.doc, [
              Decoration.node(start, start + $from.parent.nodeSize, {
                class: "vis-has-caret",
              }),
            ]);
          },
        },
      }),
    ];
  },
});

/**
 * A list item's `\item[label]`: a chip that reads as the item's
 * marker (LaTeX replaces the bullet with it), edited in place with
 * the meta-pill input pattern. Items without a label carry a "+" in
 * the left gutter, revealed on hover.
 */
class ListItemView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private editor: Editor;
  private node: PMNode;
  private getPos: () => number | undefined;
  private editing = false;
  private chip: HTMLElement | null = null;

  constructor(editor: Editor, node: PMNode, getPos: () => number | undefined) {
    this.editor = editor;
    this.node = node;
    this.getPos = getPos;
    this.dom = document.createElement("li");
    this.contentDOM = document.createElement("div");
    this.contentDOM.className = "vis-item-content";
    this.applyClass();
    this.rebuildChip();
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    const labelChanged = node.attrs.label !== this.node.attrs.label;
    this.node = node;
    if (labelChanged && !this.editing) {
      this.applyClass();
      this.rebuildChip();
    }
    return true;
  }

  /** The label replaces the bullet marker when one exists. */
  private applyClass(): void {
    const value = this.node.attrs.label;
    const has = value !== null && value !== undefined && value.length > 0;
    this.dom.className = `vis-item${has ? " has-label" : ""}`;
  }

  stopEvent(event: Event): boolean {
    // The chip and its input are ours; everything else is content.
    const target = event.target as HTMLElement | null;
    if (target === null) return false;
    if (target.tagName === "INPUT" && this.dom.contains(target)) return true;
    return this.chip !== null && target.closest(".vis-item-label") === this.chip;
  }

  ignoreMutation(mutation: ViewMutationRecord): boolean {
    // Content mutations are ProseMirror's; chip mutations are ours.
    return !this.contentDOM.contains(mutation.target) && mutation.type !== "selection";
  }

  /** The label chip replaces itself and stays referenced for stopEvent. */
  private rebuildChip(): void {
    this.chip = this.makeChip();
    this.dom.replaceChildren(this.chip, this.contentDOM);
  }

  /** The label chip: the current `[label]`, or a "+" to add one. */
  private makeChip(): HTMLElement {
    const value = this.node.attrs.label;
    const empty = value === null || value === undefined || value.length === 0;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `vis-item-label${empty ? " vis-item-label-add" : ""}`;
    chip.textContent = empty ? "+" : `(${value})`;
    chip.title = empty
      ? t("Add a label (the [..] after \\item)")
      : t("Label: click to edit (the [..] after \\item)");
    chip.addEventListener("mousedown", (event) => event.preventDefault());
    chip.addEventListener("click", () => {
      if (this.editing) return;
      this.editing = true;
      chip.classList.add("vis-item-editing");
      const input = document.createElement("input");
      input.type = "text";
      input.className = "vis-item-input";
      input.setAttribute("spellcheck", "false");
      input.value = value ?? "";
      chip.replaceChildren(input);
      queueMicrotask(() => input.focus());
      const commit = () => {
        if (!this.editing) return;
        this.editing = false;
        const next = input.value.trim().length > 0 ? input.value : null;
        const pos = this.getPos();
        if (pos === undefined || next === this.node.attrs.label) {
          this.rebuildChip(); // no change: drop the stale input
          return;
        }
        this.editor.view.dispatch(
          this.editor.view.state.tr.setNodeMarkup(pos, undefined, {
            ...this.node.attrs,
            label: next,
          }),
        );
      };
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        if (event.key === "Escape") {
          input.value = value ?? "";
          commit();
        }
      });
    });
    return chip;
  }
}

const TexListItem = ListItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      label: { default: null },
    };
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new ListItemView(editor, node, getPos);
  },
});

const TexHardBreak = HardBreak.extend({
  addAttributes() {
    return {
      src: { default: "\\\\" },
    };
  },
});

/** The comment body as the preview shows it: the text after the `%`. */
function commentText(src: string): string {
  return src.replace(/^%+\s?/, "");
}

/** The comment preview: a muted `%` line; empty comments read "%". */
function commentPreview(src: string): HTMLElement {
  const el = document.createElement("span");
  el.className = "vis-comment-line";
  const sigil = document.createElement("span");
  sigil.className = "vis-comment-sigil";
  sigil.textContent = "%";
  const text = document.createElement("span");
  text.textContent = commentText(src);
  el.replaceChildren(sigil, text);
  return el;
}

/**
 * A `%` comment: an atom, not editable text, so typing or Enter can
 * never turn commented-out text into live LaTeX, and two comment
 * lines never merge. Selecting it opens the raw line for editing.
 */
const TexComment = Node.create({
  name: "texComment",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "%" } };
  },
  parseHTML() {
    return [{ tag: "vis-comment" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-comment", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new EditableRawView(editor, node, getPos, {
        className: "vis-comment",
        editText: (src) => src,
        // One line, still a comment: a newline would end it and a
        // missing % would make the rest live LaTeX.
        buildSrc: (_old, text) => {
          const line = text.replace(/\s*\n\s*/g, " ").trimEnd();
          return line.startsWith("%") ? line : `% ${line}`.trimEnd();
        },
        editOnSelect: true,
        preview: commentPreview,
      });
  },
});

const Preamble = Node.create({
  name: "preamble",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      documentclassSrc: { default: null },
      packagesSrc: { default: null },
      titleSrc: { default: null },
      authorSrc: { default: null },
      dateSrc: { default: null },
      src: { default: "" },
      layout: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: "vis-preamble" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-preamble", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new PreambleView(editor, node, getPos);
  },
});

/** Select a freshly inserted atom node so its raw editor opens. */
function selectNodeAt(tr: Transaction, pos: number, type: string): boolean {
  const node = tr.doc.nodeAt(pos);
  if (node === null || node.type.name !== type) return false;
  tr.setSelection(NodeSelection.create(tr.doc, pos));
  return true;
}

/** A `\maketitle` in the body: the document's rendered title card. */
const TitleBlock = Node.create({
  name: "titleBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return { src: { default: "\\maketitle" } };
  },
  parseHTML() {
    return [{ tag: "vis-title-block" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-title-block", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ node }: NodeViewRendererProps) => new TitleCardView(node);
  },
});

const MathInline = Node.create({
  name: "mathInline",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "$$" } };
  },
  parseHTML() {
    return [{ tag: "vis-math-inline" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-math-inline", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return mathNodeView(false);
  },
  // Typing $x$ turns into math. The input-rule engine hands the
  // handler a transaction whose document already contains the typed
  // text, at `range`; the handler only mutates that transaction.
  addInputRules() {
    return [
      new InputRule({
        find: /\$([^$\n]+)\$$/,
        handler: ({ state, range, match }) => {
          const src = `$${match[1]}$`;
          const node = state.schema.nodes.mathInline.create({ src });
          const tr = state.tr;
          tr.delete(range.from, range.to);
          tr.replaceWith(range.from, range.from, node);
          selectNodeAt(tr, range.from, this.name);
        },
      }),
    ];
  },
});

const MathBlock = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return { src: { default: "\\[\\]" } };
  },
  parseHTML() {
    return [{ tag: "vis-math-block" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-math-block", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return mathNodeView(true);
  },
  // Typing $$ in a paragraph that holds nothing else opens display
  // math; text after the $$ stays (the case is ambiguous).
  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$$/,
        handler: ({ state, range }) => {
          const $after = state.doc.resolve(range.to);
          if ($after.parent.type.name !== "paragraph") return null;
          const trailing = $after.parent.textBetween(
            $after.parentOffset,
            $after.parent.content.size,
          );
          if (trailing.length > 0) return null;
          const node = state.schema.nodes.mathBlock.create({ src: "\\[\\]" });
          const $from = state.doc.resolve(range.from);
          const start = $from.before();
          const tr = state.tr;
          tr.replaceWith(start, $from.after(), node);
          selectNodeAt(tr, start, this.name);
        },
      }),
    ];
  },
});

const FigureBlock = Node.create({
  name: "figureBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-figure-block" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-figure-block", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      isTableFloat(node.attrs.src)
        ? new TableView(editor, node, getPos)
        : new FigureView(editor, node, getPos);
  },
});

const EnvBlock = Node.create({
  name: "envBlock",
  group: "block",
  content: "block+",
  addAttributes() {
    return {
      env: { default: "quote" },
      opt: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: "vis-env-block" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-env-block", mergeAttributes(HTMLAttributes), 0];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new EnvBlockView(editor, node, getPos);
  },
  // Typing "> " in a paragraph that holds nothing else opens a quote.
  addInputRules() {
    return [
      new InputRule({
        find: /^>\s$/,
        handler: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== "paragraph") return null;
          const $after = state.doc.resolve(range.to);
          const trailing = $after.parent.textBetween(
            $after.parentOffset,
            $after.parent.content.size,
          );
          if (trailing.length > 0) return null;
          const env = state.schema.nodes.envBlock.create({ env: "quote", opt: null }, [
            state.schema.nodes.paragraph.create(),
          ]);
          const tr = state.tr;
          tr.replaceWith($from.before(), $from.after(), env);
          tr.setSelection(TextSelection.near(tr.doc.resolve($from.before() + 2)));
        },
      }),
    ];
  },
});

const RawTexBlock = Node.create({
  name: "rawTexBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-raw-block" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-raw-block", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new EditableRawView(editor, node, getPos, {
        className: "vis-raw-block",
        editText: (src) => src,
        buildSrc: (_old, text) => text,
        // A block can hold several lines: the include under the click.
        modClick: openIncludeIn,
      });
  },
});

const RawTexInline = Node.create({
  name: "rawTexInline",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-raw-inline" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-raw-inline", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new EditableRawView(editor, node, getPos, {
        className: "vis-raw-inline",
        editText: (src) => src,
        buildSrc: (_old, text) => text,
        // The whole pill is the command: any spot on it opens the file.
        modClick: (src) => openIncludeIn(src, null),
      });
  },
});

const Cite = Node.create({
  name: "cite",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-cite" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-cite", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return pillNodeView("vis-cite", citeMenu, citeStatus);
  },
  // Typing \cite{...} — the bibtex, natbib, and biblatex families —
  // turns into a cite pill on the closing brace.
  addInputRules() {
    return [
      pillInputRule(
        /\\(?:cite[a-zA-Z]*|[a-zA-Z]+cite)\*?\s*(?:\[[^\]\n]*\])?\s*\{([^{}\n]*)\}$/,
        this.name,
      ),
    ];
  },
});

const Ref = Node.create({
  name: "ref",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-ref" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-ref", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return pillNodeView("vis-ref", refMenu, refStatus);
  },
  // Typing \ref{...} (and the reference family) turns into a pill.
  addInputRules() {
    const cmds = [...REF_CMDS].join("|");
    return [
      pillInputRule(
        new RegExp(String.raw`\\(?:${cmds})\*?\s*(?:\[[^\]\n]*\])?\s*\{([^{}\n]*)\}$`),
        this.name,
      ),
    ];
  },
});

const Label = Node.create({
  name: "label",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-label" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-label", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return pillNodeView("vis-label", undefined, labelStatus);
  },
  // Typing \label{...} turns into a pill.
  addInputRules() {
    return [pillInputRule(/\\label\*?\s*\{([^{}\n]*)\}$/, this.name)];
  },
});

/** The note body of a `\footnote{...}` source, nested braces kept. */
function footnoteText(src: string): string {
  const m = /^\\footnote\*?\s*\{([\s\S]*)\}$/.exec(src);
  return m === null ? src : m[1]!;
}

/** The footnote preview: a superscript chip carrying the note, the
 *  hover title showing it in full. */
function footnotePreview(src: string): HTMLElement {
  const sup = document.createElement("sup");
  sup.className = "vis-footnote-note";
  const text = footnoteText(src);
  sup.textContent = text;
  sup.title = text;
  return sup;
}

const Footnote = Node.create({
  name: "footnote",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes() {
    return { src: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "vis-footnote" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["vis-footnote", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ editor, node, getPos }: NodeViewRendererProps) =>
      new EditableRawView(editor, node, getPos, {
        className: "vis-footnote",
        editText: (src) => src,
        buildSrc: (_old, text) => text,
        editOnSelect: true,
        preview: footnotePreview,
      });
  },
  // Typing \footnote{...} turns into the chip on the closing brace,
  // node-selected so its raw editor opens right away.
  addInputRules() {
    return [pillInputRule(/\\footnote\*?\s*\{([^{}\n]*)\}$/, this.name)];
  },
});

export const visualTexExtensions = [
  TexDocument,
  TexHeading,
  HeadingCaret,
  TexListItem,
  TexHardBreak,
  TexComment,
  Preamble,
  TitleBlock,
  MathInline,
  MathBlock,
  FigureBlock,
  EnvBlock,
  RawTexBlock,
  RawTexInline,
  Cite,
  Ref,
  Label,
  Footnote,
];
