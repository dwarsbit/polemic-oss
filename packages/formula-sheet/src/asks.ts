import { hasHead, head, isRelation, type Ask, type Line } from "@scholarkit/formula";
import type { MenuItem } from "@scholarkit/menu";
import { t } from "@scholarkit/i18n";
import { askLabel } from "./words";

/** What else can be done with a line. */
export function asksFor(line: Line): Ask[] {
  if (line.kind !== "task") return [];
  const { tree, task, unknowns } = line;
  if (task.do === "ode" || head(tree) === "List") return [];
  // Eigenvalues are solved for λ, which the matrix doesn't have.
  if (head(tree) === "Matrix" || hasHead(tree, "Matrix"))
    return head(tree) === "Matrix"
      ? (["determinant", "inverse", "eigenvalues", "reduce"] as const).map((one) => ({
          do: one,
        }))
      : [];
  if (head(tree) === "Equal")
    return [
      ...unknowns.map((name): Ask => ({ do: "solve", name })),
      ...(unknowns.length ? [{ do: "equal" } as Ask] : []),
    ];
  if (isRelation(tree) || ["And", "Or"].includes(head(tree) ?? "")) return [];
  if (hasHead(tree, "Integrate", "D", "Limit", "Sum", "Product")) return [];
  if (!unknowns.length) return [];
  return [
    { do: "simplify" },
    { do: "expand" },
    { do: "factor" },
    ...unknowns.map((name): Ask => ({ do: "derive", name })),
    ...unknowns.map((name): Ask => ({ do: "integrate", name })),
    ...(unknowns.length === 1 ? [{ do: "series", name: unknowns[0] } as Ask] : []),
  ];
}

const sameAsk = (a: Ask, b: Ask | null): boolean =>
  !!b && a.do === b.do && (a.name ?? null) === (b.name ?? null);

/** What a line does when nobody chose: the entry to check in the menu. */
function byItself(line: Line): Ask | null {
  if (line.kind !== "task") return null;
  const { task } = line;
  if (task.do === "solve") return { do: "solve", name: task.name };
  if (task.do === "simplify") return { do: "simplify" };
  if (task.do === "equal") return { do: "equal" };
  return null;
}

export function askMenu(
  line: Line,
  ask: Ask | null,
  onAsk: (ask: Ask | null) => void,
): MenuItem[] {
  const now = ask ?? byItself(line);
  const all = asksFor(line);
  if (ask && !all.some((one) => sameAsk(one, ask))) all.push(ask);
  if (!all.length) return [];
  const items: MenuItem[] = all.map((one) => ({
    label: askLabel(one),
    checked: sameAsk(one, now),
    onSelect: () => onAsk(one),
  }));
  if (ask)
    items.push("separator", {
      label: t("Let the formula decide"),
      onSelect: () => onAsk(null),
    });
  return items;
}
