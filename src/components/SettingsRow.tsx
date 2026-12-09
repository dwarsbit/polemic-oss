import type { ReactNode } from "react";
import { SettingsRow as Row } from "@scholarkit/settings";

/**
 * One settings row, as the shared settings dialog draws it: label on the left, with its
 * explanation behind an info button, the control on the right. For a section that draws its own rows.
 */
export function SettingsRow({
  label,
  description,
  note,
  control,
  children,
}: {
  label: string;
  /** The explanation, behind the info button. */
  description?: ReactNode;
  /** A line that stays in view: a state, a warning, where the text goes. */
  note?: ReactNode;
  /** null for a row that is only a label (its content goes below). */
  control: ReactNode;
  /** Content under the row (a path, a second field, a status). */
  children?: ReactNode;
}) {
  return (
    <Row label={label} description={description} note={note} control={control}>
      {children}
    </Row>
  );
}
