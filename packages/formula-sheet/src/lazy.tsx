// What an app loads once someone opens an equation, with its styles.
import "./formula.css";
import { FormulaCard, type FormulaCardProps } from "./FormulaCard";
import { FormulaDialog, type FormulaDialogProps } from "./FormulaDialog";
import { askServer, sharedSolver } from "./server";

/** How an app reaches our server: from its own page, or with a fetch and an address of its own. */
export interface ServerAt {
  fetch?: typeof fetch;
  address?: string;
}

const solverAt = (server: ServerAt | null) =>
  sharedSolver(server && askServer(server.fetch, server.address));

type With<Props> = Omit<Props, "solver"> & { server: ServerAt | null };

export const CardHere = ({ server, ...props }: With<FormulaCardProps>) => (
  <FormulaCard {...props} solver={solverAt(server)} />
);

export const DialogHere = ({ server, ...props }: With<FormulaDialogProps>) => (
  <FormulaDialog {...props} solver={solverAt(server)} />
);
