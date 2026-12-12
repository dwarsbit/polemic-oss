/** Where Polemic help leads, in the menu and the browser build. */
export const HELP_URL = "https://scholarkit.app/docs/polemic/";
/** The getting started tutorial, from the Help menu and the empty start page. */
export const START_URL = "https://scholarkit.app/docs/polemic/getting-started/";
/** Where the browser sends people for the desktop app. */
export const DOWNLOAD_URL = "https://scholarkit.app/download";
/** Opens a project of the account in the desktop app, which registers the scheme. */
export const desktopProjectUrl = (projectId: string) =>
  `polemic://open?project=${encodeURIComponent(projectId)}`;
/** The guide to common LaTeX errors; its sections are the catalog's topics. */
export const LATEX_ERRORS_URL =
  "https://scholarkit.app/docs/polemic/guides/latex-errors";
