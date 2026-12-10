import { openUrl } from "@tauri-apps/plugin-opener";
import { MemorySettings, type MemoryValue } from "@scholarkit/settings";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";
import { useAssistantStore } from "@/store/assistant";
import { useProjectStore } from "@/store/project";
import { pageAddress } from "@scholarkit/account-menu/addresses";

/** The assistant's memory in Polemic and in the open project: Settings, Assistant, Memory. */
export function MemorySettingsSection() {
  const memory = useAssistantStore((s) => s.memory);
  const projectName = useProjectStore((s) => s.project?.name);
  const account = useAccountStore((s) => s.status);
  if (!memory) return null;
  const openPlans = () => {
    if (isWeb) window.location.assign(pageAddress("/account#plan"));
    else if (account) void openUrl(pageAddress("/account#plan", account.server));
  };
  return (
    <MemorySettings
      memory={memory}
      appName="Polemic"
      projectName={projectName}
      onPlans={openPlans}
      select={(props) => (
        <Select
          value={props.value}
          disabled={props.disabled}
          onValueChange={(value) => props.onChange(value as MemoryValue)}
        >
          <SelectTrigger id={props.id} className="w-56" aria-label={props.label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {props.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}
