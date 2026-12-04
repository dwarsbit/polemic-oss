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

/** The assistant's memory in Polemic and in the open project: Settings, Assistant, Memory. */
export function MemorySettingsSection() {
  const memory = useAssistantStore((s) => s.memory);
  const projectName = useProjectStore((s) => s.project?.name);
  const account = useAccountStore((s) => s.status);
  if (!memory) return null;
  const openPlans = () => {
    if (isWeb) window.location.assign("/account#plan");
    else if (account) void openUrl(`${account.server}/account#plan`);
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
