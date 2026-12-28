/**
 * What a table needs to know about the document it stands in, from the
 * main file's preamble: whether its pages are set in two columns, and
 * the words for a table that goes on, in the document's language.
 */

export interface DocumentSetup {
  twoColumns: boolean;
  /** `Continued on the next page` in the document's language. */
  continued: string;
}

/** Classes that set the page in two columns unless told otherwise. */
const TWO_COLUMN_CLASSES = /^(?:IEEEtran|sig-alternate|aastex\d*|cas-dc)$/;
/** Options that do so in the classes that offer both. */
const TWO_COLUMN_OPTIONS = /^(?:twocolumn|reprint|5p|sigconf|sigplan|sigchi|acmtog)$/;

const optionsOf = (text: string | undefined) =>
  (text ?? "").split(",").map((option) => option.trim());

/** Whether a document's pages are set in two columns. */
export function hasTwoColumns(source: string): boolean {
  const m = /^[^%\n]*\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/m.exec(source);
  if (m === null) return false;
  const options = optionsOf(m[1]);
  if (options.includes("onecolumn")) return false;
  if (TWO_COLUMN_CLASSES.test(m[2].trim())) return true;
  return (
    options.some((option) => TWO_COLUMN_OPTIONS.test(option)) ||
    /^[^%\n]*\\twocolumn\b/m.test(source)
  );
}

// These go into the document, so they follow its language rather than
// the interface's.
const CONTINUED: [languages: RegExp, text: string][] = [
  [/^dutch$/, "Vervolg op de volgende pagina"],
  [/^n?(?:german|austrian|swissgerman)$/, "Fortsetzung auf der nächsten Seite"],
  [/^(?:french|frenchb|francais|acadian|canadien)$/, "Suite à la page suivante"],
  [/^(?:spanish|mexican)$/, "Continúa en la página siguiente"],
];

/** The document's main language, as babel or polyglossia names it. */
function mainLanguage(source: string): string | null {
  const poly = /^[^%\n]*\\setdefaultlanguage\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/m.exec(
    source,
  );
  if (poly !== null) return poly[1].trim();
  const babel = /^[^%\n]*\\usepackage\s*(?:\[([^\]]*)\])?\s*\{babel\}/m.exec(source);
  if (babel === null) return null;
  const document = /^[^%\n]*\\documentclass\s*\[([^\]]*)\]/m.exec(source);
  const options = [...optionsOf(document?.[1]), ...optionsOf(babel[1])];
  const main = options.find((option) => /^main\s*=/.test(option));
  if (main !== undefined) return main.replace(/^main\s*=\s*/, "");
  // Otherwise the last one counts.
  const known = options.filter(
    (option) =>
      /^(?:english|british|american|UKenglish|USenglish)$/.test(option) ||
      CONTINUED.some(([languages]) => languages.test(option)),
  );
  return known[known.length - 1] ?? null;
}

export function documentSetup(source: string): DocumentSetup {
  const language = mainLanguage(source) ?? "english";
  return {
    twoColumns: hasTwoColumns(source),
    continued:
      CONTINUED.find(([languages]) => languages.test(language))?.[1] ??
      "Continued on the next page",
  };
}
