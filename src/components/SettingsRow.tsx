import type { ReactNode } from "react";
import { SettingsRow as Row } from "@scholarkit/settings";

/**
 * One settings row, as the shared settings dialog draws it: label and description on the
 * left, the control on the right. For a section that draws its own rows.
 */
export function SettingsRow({
  label,
  description,
  control,
  children,
}: {
  label: string;
  description?: ReactNode;
  /** null for a row that is only a label (its content goes below). */
  control: ReactNode;
  /** Content under the row (a path, a second field, a status). */
  children?: ReactNode;
}) {
  return (
    <Row label={label} description={description} control={control}>
      {children}
    </Row>
  );
}
