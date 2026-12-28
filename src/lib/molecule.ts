import { isShown } from "@scholarkit/features";
import {
  askLookup,
  moleculeCodes,
  moleculePicture as pictureOf,
  useMolecule,
  type MoleculeCode,
  type MoleculeHost,
} from "@scholarkit/molecule-editor/host";
import { accountLookup, accountLookupPost } from "@/lib/tauri";

/** Whether Molecule is shown. */
export const hasMolecule = __MOLECULE__ && isShown("molecule");

/** Making and changing drawings of molecules. Null while Molecule is hidden. */
export const useMoleculeHere: (
  host: MoleculeHost,
) => ReturnType<typeof useMolecule> | null =
  __MOLECULE__ && hasMolecule ? useMolecule : () => null;

/** The drawings that are in LaTeX code. None while Molecule is hidden. */
export const moleculesIn: (text: string) => MoleculeCode[] =
  __MOLECULE__ && hasMolecule ? moleculeCodes : () => [];

/** The drawing in LaTeX code as an SVG picture, or null when there is none. */
export const moleculePicture = (code: string): Promise<string | null> =>
  __MOLECULE__ && hasMolecule ? pictureOf(code) : Promise.resolve(null);

/** Asks for names through the account's server, on the desktop too. */
export const moleculeNames =
  __MOLECULE__ && hasMolecule
    ? askLookup(async (address, init) => {
        const path = String(address);
        const { status, body } =
          init?.method === "POST"
            ? await accountLookupPost(
                "/api/lookup/molecule-names",
                JSON.parse(String(init.body)) as object,
              )
            : await accountLookup(path);
        return new Response(JSON.stringify(body), { status });
      })
    : undefined;
