import { AppSwitcher } from "@scholarkit/account-menu";
import { pageAddress } from "@scholarkit/account-menu/addresses";
import { t } from "@scholarkit/i18n";
import { openUrl } from "@tauri-apps/plugin-opener";
import { DEFAULT_ACCOUNT_SERVER } from "@/components/AccountSettingsSection";
import { PolemicMark } from "@/components/PolemicLogo";
import { isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";

/** Opens a page of Scholarkit on its host, in the browser. */
const openPage = (path: string) => {
  const server = useAccountStore.getState().status?.server ?? DEFAULT_ACCOUNT_SERVER;
  void openUrl(pageAddress(path, server));
};

/**
 * Polemic's icon at the start of the header, with the list of Scholarkit's apps, as in the other
 * apps. In the browser the list starts with the Scholarkit home. On the desktop it starts with
 * All projects, which closes the open project to the projects view.
 */
export function HomeIcon({ onClose }: { onClose?: () => void }) {
  return (
    <AppSwitcher
      app="polemic"
      place="header"
      openPage={isWeb ? undefined : openPage}
      list={
        !isWeb && onClose ? { label: t("All projects"), onSelect: onClose } : undefined
      }
    >
      <PolemicMark className="size-[22px]" />
    </AppSwitcher>
  );
}
