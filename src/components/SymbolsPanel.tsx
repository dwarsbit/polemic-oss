import { useState } from "react";
import { X } from "lucide-react";
import { insertionOf, SymbolFinder } from "@scholarkit/symbols";
import { MATH_SYMBOL_CATEGORIES } from "@/lib/math-symbols";
import { usepackage } from "@/lib/editor-figure";
import { insertSymbol, type AddedPackage } from "@/lib/symbols";
import { SectionHeader } from "@/components/SectionHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t } from "@scholarkit/i18n";
import { rich } from "@scholarkit/i18n/react";

export function SymbolsPanel({
  collapsed = false,
  onToggle,
}: {
  collapsed?: boolean;
  onToggle?: () => void;
}) {
  const [categoryId, setCategoryId] = useState(MATH_SYMBOL_CATEGORIES[0].id);
  const category =
    MATH_SYMBOL_CATEGORIES.find((c) => c.id === categoryId) ??
    MATH_SYMBOL_CATEGORIES[0];
  /** The package the last symbol brought along. */
  const [added, setAdded] = useState<AddedPackage | null>(null);

  const insert = (symbol: Parameters<typeof insertSymbol>[0]) =>
    void insertSymbol(symbol).then(setAdded);

  return (
    <div className="flex h-full flex-col">
      <SectionHeader label={t("Symbols")} collapsed={collapsed} onToggle={onToggle} />
      {collapsed === false && (
        <>
          <SymbolFinder
            packages
            onPick={(symbol) =>
              insert({
                ...insertionOf(symbol),
                package: symbol.package,
                asMath: !symbol.text,
              })
            }
          >
            <div className="px-3 pb-2">
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger
                  className="h-7 w-full px-2 text-xs"
                  aria-label={t("Symbols")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MATH_SYMBOL_CATEGORIES.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id} className="text-xs">
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-6 gap-1 px-1.5 pb-1.5">
              {category.symbols.map((symbol) => (
                <button
                  key={symbol.insert}
                  type="button"
                  title={symbol.label ?? symbol.insert}
                  className="flex h-8 items-center justify-center rounded border border-transparent text-base hover:border-border hover:bg-accent"
                  onClick={() =>
                    insert({
                      text: symbol.insert,
                      caret: symbol.cursorOffset,
                      package: symbol.package,
                      asMath: true,
                    })
                  }
                >
                  {symbol.glyph}
                </button>
              ))}
            </div>
          </SymbolFinder>
          {added !== null && (
            <div
              role="status"
              className="m-2 flex items-start gap-2 rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground"
            >
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="max-w-full break-words">
                  {rich(
                    "Added <0>{command}</0> for this symbol",
                    [
                      (command) => (
                        <code className="font-mono text-[11px]">{command}</code>
                      ),
                    ],
                    { command: usepackage(added.name) },
                  )}
                </span>
                <button
                  type="button"
                  className="font-medium text-foreground hover:underline"
                  onClick={() => {
                    setAdded(null);
                    void added.undo();
                  }}
                >
                  {t("Undo")}
                </button>
              </div>
              <button
                type="button"
                title={t("Dismiss")}
                aria-label={t("Dismiss")}
                className="flex size-4 shrink-0 items-center justify-center hover:text-foreground"
                onClick={() => setAdded(null)}
              >
                <X className="size-3" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
