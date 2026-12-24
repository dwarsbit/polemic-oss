import {
  answerTex,
  writeName,
  writeTex,
  type Answer,
  type Condition,
  type Step,
  type Tree,
} from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import { rich, type Part } from "@scholarkit/i18n/react";
import type { ReactNode } from "react";
import { Tex } from "./Tex";
import { stepWords, unsolvedWords } from "./words";

const tex: Part = (latex) => <Tex latex={String(latex)} />;

/** In the reader's language: x = 1 or x = 6. */
export const orTex = (latex: string): string =>
  latex
    .replaceAll(" \\lor ", "\\quad\\text{or}\\quad ")
    .replaceAll("\\text{or}", `\\text{${t("or")}}`);

/** An answer: the formula in a box, the number beside it, or words when it isn't one. */
export function AnswerLine({
  answer,
  asked,
  onRetry,
}: {
  answer: Answer;
  /** What was asked, to say so when the answer is the same. */
  asked?: Tree | null;
  onRetry?: (() => void) | undefined;
}) {
  const box = (exact: string, approx: string | null, more?: ReactNode) => (
    <>
      <span className="fs-exact">
        <Tex latex={orTex(exact)} />
      </span>
      {approx && approx !== exact && (
        <span className="fs-approx">
          <Tex latex={orTex(`\\approx ${approx}`)} />
        </span>
      )}
      {more && <span className="fs-said">{more}</span>}
    </>
  );
  const said = (text: ReactNode) => <span className="fs-said">{text}</span>;
  const written = answerTex(answer);
  const unsure = t("We couldn’t check this answer.");

  switch (answer.kind) {
    case "value":
      if (answer.same && !written?.approx && asked !== undefined)
        return said(t("This is its shortest form."));
      return box(written!.exact, written!.approx, answer.checked ? undefined : unsure);
    case "solutions": {
      if (!answer.found.length) return said(t("No solution among the real numbers."));
      const more = answer.complex
        ? t("There is no real solution. These are the complex ones.")
        : answer.whole
          ? rich("For every whole number <0>{name}</0>", [tex], {
              name: writeName(answer.whole),
            })
          : answer.between
            ? rich(
                "Found by trying numbers from <0>{from}</0> to <0>{to}</0>.",
                [tex],
                {
                  from: answer.between[0],
                  to: answer.between[1],
                },
              )
            : answer.checked
              ? undefined
              : unsure;
      return box(written!.exact, written!.approx, more);
    }
    case "always":
      return said(
        answer.is ? (
          <>
            {t("This is true for every value.")} <Holds holds={answer.holds} />
          </>
        ) : (
          t("This is never true, so there is no solution.")
        ),
      );
    case "ranges":
      return answer.ranges.length
        ? box(written!.exact, null)
        : said(t("No value makes this true."));
    case "function":
      return box(written!.exact, null, answer.checked ? undefined : unsure);
    case "equal":
      return <Equal answer={answer} />;
    case "unsolved":
      return (
        <span className="fs-said">
          {unsolvedWords(answer.why)}
          {onRetry && (answer.why === "offline" || answer.why === "busy") && (
            <button type="button" className="fs-link" onClick={onRetry}>
              {t("Try again")}
            </button>
          )}
        </span>
      );
  }
}

function Equal({ answer }: { answer: Extract<Answer, { kind: "equal" }> }) {
  if (answer.is === null)
    return (
      <span className="fs-said">
        {t("We couldn’t tell whether both sides are equal.")}
      </span>
    );
  if (answer.is)
    return <span className="fs-said is-good">{t("Both sides are equal.")}</span>;
  const { example } = answer;
  const values = example
    ? Object.entries(example.values)
        .map(([name, value]) => `${writeName(name)}=${writeTex(value)}`)
        .join(",\\;")
    : "";
  const sides = example && {
    values,
    left: writeTex(Number(example.left.toPrecision(5))),
    right: writeTex(Number(example.right.toPrecision(5))),
  };
  return (
    <span className="fs-said is-bad">
      {t("The sides aren’t equal.")}{" "}
      {sides &&
        (values
          ? rich(
              "For <0>{values}</0>, the left is <0>{left}</0> and the right is <0>{right}</0>.",
              [tex],
              sides,
            )
          : rich(
              "The left is <0>{left}</0> and the right is <0>{right}</0>.",
              [tex],
              sides,
            ))}
    </span>
  );
}

/** Where two sides that are equal both have a value. */
export function Holds({ holds }: { holds: Condition[] }) {
  if (!holds.length) return null;
  return rich("It holds where <0>{conditions}</0>.", [tex], {
    conditions: holds.map(writeTex).join(",\\;"),
  });
}

/** The way to an answer, a formula and what was done on each line. */
export function Steps({ steps, holds }: { steps: Step[]; holds?: Condition[] }) {
  return (
    <div className="fs-steps">
      <ol>
        {steps.map((step, n) => (
          <li key={n}>
            <span className="fs-step-tex">
              <Tex latex={orTex(writeTex(step.tree))} />
            </span>
            <span className="fs-step-why">{stepWords(step)}</span>
          </li>
        ))}
      </ol>
      {holds && holds.length > 0 && (
        <p className="fs-holds">
          <b>{t("Where it holds.")}</b> <Holds holds={holds} />
        </p>
      )}
    </div>
  );
}
