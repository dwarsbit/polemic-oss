import katex from "katex";
import { useMemo } from "react";

/** LaTeX as HTML, without trust: a sheet from someone else can't add links or styles. */
export function texHtml(latex: string, display = false): string | null {
  try {
    return katex.renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      trust: false,
      strict: "ignore",
      maxSize: 20,
      maxExpand: 200,
      output: "htmlAndMathml",
    });
  } catch {
    return null;
  }
}

/** A formula; LaTeX that doesn't render shows as it was written. */
export function Tex({ latex, display }: { latex: string; display?: boolean }) {
  const html = useMemo(() => texHtml(latex, display), [latex, display]);
  if (html === null) return <code className="fs-raw">{latex}</code>;
  // KaTeX with trust off gives its own markup only.
  return <span className="fs-tex" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Text with formulas between dollar signs. A lone one, as in a price, stays text. */
export function TextWithTex({ text }: { text: string }) {
  return (
    <>
      {partsOf(text).map((part, n) =>
        part.tex ? <Tex key={n} latex={part.text} /> : <span key={n}>{part.text}</span>,
      )}
    </>
  );
}

export function partsOf(text: string): { tex: boolean; text: string }[] {
  return text
    .split(/(\$(?!\s)[^$\n]+?(?<!\s)\$(?!\d))/)
    .map((part, n) =>
      n % 2 ? { tex: true, text: part.slice(1, -1) } : { tex: false, text: part },
    )
    .filter((part) => part.text);
}
