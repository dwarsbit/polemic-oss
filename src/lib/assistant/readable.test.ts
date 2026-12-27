import { describe, expect, it } from "vitest";
import { paragraphEnd } from "@/lib/editor-insert";
import { readableText } from "./readable";

describe("the text of a selection, to draw", () => {
  it("keeps the numbers in math and leaves the markup out", () => {
    expect(
      readableText(
        "We \\emph{assessed} $1{,}412$ students~\\cite{mill1859}. A course ($n = 160$) or \\(n \\geq 150\\) others, 5\\% of all.\n\nThen we % why?\nanalyzed them.",
      ),
    ).toMatch(
      /^We assessed 1,412 students\. A course \(n = 160\) or n ≥ 150 others, 5% of all\.\n\nThen we analyzed them\.$/,
    );
  });
});

describe("where a figure goes under a paragraph", () => {
  const under = (source: string) => source.slice(0, paragraphEnd(source, 3));
  it("is where the paragraph ends", () => {
    expect(under("One two\nthree.\n\nFour.")).toBe("One two\nthree.");
    expect(under("One two\n\\end{document}")).toBe("One two");
    expect(under("One two\n  \\section{Next}")).toBe("One two");
    expect(under("One two")).toBe("One two");
  });
});
