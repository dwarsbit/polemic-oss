import type { ReactNode } from "react";
import katex from "katex";
import { hasChart } from "@/lib/chart";

/**
 * What an entry of the Insert menu looks like in the PDF: a small piece
 * of paper in the document's own type. It is a picture, not interface:
 * the paper stays white in dark mode, and its sample text stays in
 * English, as LaTeX prints "Lemma" and "Figure" without babel.
 */

/** Math in a sample sentence sits between dollar signs. */
const STATEMENTS: Record<string, string> = {
  theorem: "There are infinitely many primes.",
  lemma: "If $n^2$ is even, then $n$ is even.",
  corollary: "The number $\\sqrt{2}$ is irrational.",
  proposition: "The sum of two even numbers is even.",
  definition: "A prime is a number with exactly two divisors.",
  remark: "Not every odd number is prime.",
  example: "The number $7$ is prime: only $1$ and $7$ divide it.",
  fact: "The number $\\pi$ is irrational.",
  conjecture: "Every even number above $2$ is the sum of two primes.",
};

const PROOF = "Write $n = 2k$. Then $n^2 = 4k^2$ is even.";

function Tex({ src, display }: { src: string; display?: boolean }) {
  return (
    <span
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(src, {
          displayMode: display,
          output: "html",
          throwOnError: false,
        }),
      }}
    />
  );
}

function Sentence({ text }: { text: string }) {
  return text
    .split("$")
    .map((part, i) => (i % 2 === 1 ? <Tex key={i} src={part} /> : part));
}

/** Lines of text, drawn as bars. `widths` are percentages. */
function Lines({ widths, indent }: { widths: number[]; indent?: boolean }) {
  return (
    <div className="flex flex-col gap-[5px]">
      {widths.map((width, i) => (
        <span
          key={i}
          className="h-[3px] rounded-full bg-[#c9c5ca]"
          style={{
            width: `${indent && i === 0 ? width - 8 : width}%`,
            marginLeft: indent && i === 0 ? "8%" : 0,
          }}
        />
      ))}
    </div>
  );
}

function Caption({ name }: { name: string }) {
  return (
    <div className="flex items-center justify-center gap-1.5 text-[11px]">
      {name}
      <span className="h-[3px] w-20 rounded-full bg-[#c9c5ca]" />
    </div>
  );
}

function Statement({ name, text }: { name: string; text: string | undefined }) {
  return (
    <div>
      <strong>{`${name} 1. `}</strong>
      {text === undefined ? (
        <div className="mt-2">
          <Lines widths={[100, 70]} />
        </div>
      ) : (
        <em>
          <Sentence text={text} />
        </em>
      )}
    </div>
  );
}

function Picture() {
  return (
    <svg width="112" height="62" viewBox="0 0 112 62" className="mx-auto">
      <rect x="0.5" y="0.5" width="111" height="61" fill="#eef1ee" stroke="#c9cfc9" />
      <circle cx="84" cy="17" r="7" fill="#d9c27a" />
      <path d="M1 61 32 28l21 21 15-13 43 25z" fill="#7f9a83" />
    </svg>
  );
}

function Boxes() {
  return (
    <svg
      width="168"
      height="56"
      viewBox="0 0 168 56"
      fill="none"
      stroke="#111"
      className="mx-auto"
    >
      <rect x="1" y="17" width="44" height="22" rx="3" />
      <rect x="123" y="1" width="44" height="22" rx="3" />
      <rect x="123" y="33" width="44" height="22" rx="3" />
      <path d="M45 28h39M84 12v32M84 12h35M84 44h35" />
      <path d="m115 9 5 3-5 3M115 41l5 3-5 3" />
    </svg>
  );
}

function Plot() {
  return (
    <svg
      width="150"
      height="72"
      viewBox="0 0 150 72"
      fill="none"
      stroke="#111"
      className="mx-auto"
    >
      <path d="M8 2v62h138M5 18h3M5 34h3M5 50h3M42 64v3M76 64v3M110 64v3" />
      <path d="m14 56 28-10 34 3 34-23 28-12" stroke="#623e64" strokeWidth="1.5" />
      <g fill="#623e64" stroke="none">
        <circle cx="14" cy="56" r="2" />
        <circle cx="42" cy="46" r="2" />
        <circle cx="76" cy="49" r="2" />
        <circle cx="110" cy="26" r="2" />
        <circle cx="138" cy="14" r="2" />
      </g>
    </svg>
  );
}

/** Caffeine, as Molecule draws it. */
function Caffeine() {
  return (
    <svg
      width="126"
      height="104"
      viewBox="0 0 105 86"
      fill="none"
      stroke="#111"
      strokeWidth="0.8"
      strokeLinecap="round"
      className="mx-auto"
    >
      <path d="M99.7 42L88.8 35.7M82.4 25.9L81.1 13.3M81.1 13.3L68.7 10.7M77.8 16.2L68 14.1M59 15L52.7 26M52.7 26L65.5 40.2M57 25.6L66.4 36M77.1 35.1L65.5 40.2M65.5 40.2L59.6 58.5M58.3 59.6L66.7 68.9M60.9 57.3L69.3 66.6M59.6 58.5L47.2 61.1M38.8 68.7L34.9 80.7M36.4 57.6L28 48.2M27.6 46.5L15.6 49.1M28.3 49.9L16.3 52.5M28 48.2L31.9 36.2M52.7 26L40.3 28.6M29.5 25.1L21.1 15.7" />
      <g
        fill="#111"
        stroke="none"
        fontSize="13.3"
        fontFamily="Helvetica, Arial, sans-serif"
      >
        <text x="78.3" y="37.2">
          N
        </text>
        <text x="57.5" y="14.1">
          N
        </text>
        <text x="67.3" y="77.5">
          O
        </text>
        <text x="36" y="67.3">
          N
        </text>
        <text x="4" y="57">
          O
        </text>
        <text x="29.1" y="34.8">
          N
        </text>
      </g>
    </svg>
  );
}

function Rows() {
  const row = (values: string[]) => (
    <tr key={values[0]}>
      {values.map((value) => (
        <td key={value} className="px-3 py-px">
          {value}
        </td>
      ))}
    </tr>
  );
  return (
    <table className="mx-auto border-y-[1.5px] border-[#111] text-[11px]">
      <thead className="border-b border-[#111]">{row(["City", "Trees"])}</thead>
      <tbody>{[row(["Delft", "310"]), row(["Leiden", "275"])]}</tbody>
    </table>
  );
}

function paper(id: string, name: string): ReactNode {
  switch (id) {
    case "figure":
      return (
        <div className="flex flex-col gap-2">
          <Picture />
          <Caption name="Figure 1:" />
        </div>
      );
    case "diagram":
      return (
        <div className="flex flex-col gap-2.5">
          <Boxes />
          <Caption name="Figure 1:" />
        </div>
      );
    case "table":
      return (
        <div className="flex flex-col gap-2.5">
          <Rows />
          <Caption name="Table 1:" />
        </div>
      );
    case "chart":
      return (
        <div className="flex flex-col gap-2.5">
          <Plot />
          <Caption name="Figure 1:" />
        </div>
      );
    case "molecule":
      return (
        <div className="flex flex-col gap-2.5">
          <Caffeine />
          <Caption name="Figure 1:" />
        </div>
      );
    case "csv":
      return hasChart ? <Rows /> : <Plot />;
    case "math":
      return (
        <div>
          <Lines widths={[100, 60]} />
          <Tex src="\int_a^b f(x)\,dx = F(b) - F(a)" display />
          <Lines widths={[100, 80]} />
        </div>
      );
    case "citation":
      return (
        <div>
          <Lines widths={[100, 100]} />
          <div className="mt-[5px] flex items-center gap-1">
            <span className="h-[3px] w-2/5 rounded-full bg-[#c9c5ca]" />
            <span className="text-[9px] leading-none">{"[1]"}</span>
          </div>
          <div className="mt-6 text-[9px] leading-none font-semibold">
            {"References"}
          </div>
          <div className="mt-2 flex items-start gap-1">
            <span className="text-[9px] leading-none">{"[1]"}</span>
            <span className="mt-1 h-[3px] w-3/5 rounded-full bg-[#c9c5ca]" />
          </div>
        </div>
      );
    case "footnote":
      return (
        <div>
          <Lines widths={[100, 100]} />
          <div className="mt-[5px] flex items-start gap-0.5">
            <span className="mt-1 h-[3px] w-2/5 rounded-full bg-[#c9c5ca]" />
            <span className="text-[9px] leading-none">{"1"}</span>
          </div>
          <div className="mt-7 w-1/3 border-t border-[#111]" />
          <div className="mt-1.5 flex items-start gap-1">
            <span className="text-[9px] leading-none">{"1"}</span>
            <span className="mt-1 h-[3px] w-3/5 rounded-full bg-[#c9c5ca]" />
          </div>
        </div>
      );
    case "abstract":
      return (
        <div className="px-6">
          <div className="mb-2 text-center text-[11px] font-bold">{"Abstract"}</div>
          <Lines widths={[100, 100, 100, 55]} indent />
        </div>
      );
    case "quote":
      return (
        <div className="flex flex-col gap-3">
          <Lines widths={[100, 70]} />
          <div className="px-7">
            <Lines widths={[100, 60]} />
          </div>
          <Lines widths={[100, 85]} />
        </div>
      );
    case "quotation":
      return (
        <div className="flex flex-col gap-3">
          <Lines widths={[70]} />
          <div className="flex flex-col gap-[5px] px-7">
            <Lines widths={[100, 100, 50]} indent />
            <Lines widths={[100, 100, 70]} indent />
          </div>
          <Lines widths={[100]} />
        </div>
      );
    case "center":
      return (
        <div className="flex flex-col gap-3">
          <Lines widths={[100, 70]} />
          <div className="flex flex-col items-center gap-[5px]">
            <span className="h-[3px] w-1/2 rounded-full bg-[#c9c5ca]" />
            <span className="h-[3px] w-1/3 rounded-full bg-[#c9c5ca]" />
          </div>
          <Lines widths={[100, 85]} />
        </div>
      );
    case "proof":
      return (
        <div>
          <em>{"Proof. "}</em>
          <Sentence text={PROOF} />
          <span className="float-right mt-1.5 size-2 border border-[#111]" />
        </div>
      );
    case "new-theorem":
      return <Statement name="Conjecture" text={STATEMENTS.conjecture} />;
    default:
      return <Statement name={name} text={STATEMENTS[id]} />;
  }
}

/** `name` heads the statement of a theorem environment. */
export function InsertPreview({ id, name }: { id: string; name: string }) {
  return (
    <div
      style={{ fontFamily: "KaTeX_Main, serif" }}
      className="grid h-[132px] content-center overflow-hidden rounded-md bg-white px-4 text-xs leading-normal text-[#111] shadow-[inset_0_0_0_1px_var(--border)] [&_.katex-display]:my-1.5 [&_.katex]:text-[1.05em]"
    >
      {paper(id, name)}
    </div>
  );
}
