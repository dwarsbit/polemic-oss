import { currentLanguage } from "@scholarkit/i18n";
import type { Model } from "./recognize";

/** Width and height in hundredths of a point at 10 pt, and the outline as an SVG path. */
export type Sign = [width: number, height: number, path: string];

/** What the list shows of each symbol, in the order of `SYMBOLS`. */
export interface Listing {
  names: string[];
  /** The English names, to search by in every language. */
  english: string[];
  signs: Sign[];
}

const NAMES: Record<string, () => Promise<{ default: string[] }>> = {
  en: () => import("./data/names/en.json"),
  nl: () => import("./data/names/nl.json"),
  de: () => import("./data/names/de.json"),
  fr: () => import("./data/names/fr.json"),
  es: () => import("./data/names/es.json"),
};

/** Loads once, and again after a failure. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null;
  return () => {
    loading ??= load().catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };
}

/** The names in the interface's language and the signs. */
export const loadListing = once(async (): Promise<Listing> => {
  const english = import("./data/names/en.json");
  const [names, en, signs] = await Promise.all([
    NAMES[currentLanguage()]?.() ?? english,
    english,
    import("./data/signs.json"),
  ]);
  return {
    names: names.default,
    english: en.default,
    signs: signs.default as unknown as Sign[],
  };
});

/** The recognizer: about half a megabyte, so only for who draws. */
export const loadModel = once(async (): Promise<Model> => {
  const [{ readModel }, data] = await Promise.all([
    import("./recognize"),
    import("./data/model.json"),
  ]);
  return readModel(data.default);
});
