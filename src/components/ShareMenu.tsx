import { ChevronDown, Sparkles, Upload, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportPdfAs } from "@/lib/pdf-export";
import { formatShortcut } from "@/lib/platform";
import { useDialogsStore } from "@/store/dialogs";
import { t } from "@scholarkit/i18n";
import { showMenu } from "@scholarkit/menu";

const ICON = "size-4! text-muted-foreground";

/**
 * Everything that takes the paper out of Polemic, under one button in the top bar, as in
 * Cursive: people and review links, the PDF, and a talk or poster drafted from the paper.
 */
export function ShareMenu({ onDraft }: { onDraft: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-haspopup="menu"
      onClick={(event) => {
        const { right, bottom } = event.currentTarget.getBoundingClientRect();
        showMenu({
          x: right,
          y: bottom + 4,
          end: true,
          entries: [
            {
              label: t("Share with people…"),
              icon: <Users className={ICON} />,
              onSelect: () => useDialogsStore.getState().setShareOpen(true),
            },
            "separator",
            {
              label: t("Export PDF…"),
              icon: <Upload className={ICON} />,
              shortcut: formatShortcut("Mod+E"),
              onSelect: () => void exportPdfAs(),
            },
            {
              label: t("Draft talk or poster…"),
              icon: <Sparkles className={ICON} />,
              onSelect: onDraft,
            },
          ],
        });
      }}
    >
      <Users />
      {t("Share")}
      <ChevronDown className="size-3 text-muted-foreground" />
    </Button>
  );
}
