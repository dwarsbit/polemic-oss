import { UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDialogsStore } from "@/store/dialogs";
import { t } from "@scholarkit/i18n";

/** The toolbar's Share button: it opens the Share dialog, as in Cursive and Binder. */
export function ShareButton() {
  return (
    <Button
      variant="outline"
      size="sm"
      title={t("Share this project")}
      onClick={() => useDialogsStore.getState().setShareOpen(true)}
    >
      <UserRoundPlus />
      {t("Share")}
    </Button>
  );
}
