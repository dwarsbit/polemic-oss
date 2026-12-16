import type { UpgradeOffer } from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";

/** What the upgrade dialog says for Polemic's own features on Plus and Pro. */

export const reviewLinksOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Review links"),
  title: t("Get unlimited review links and more with Plus"),
  sentence: t(
    "Free has one active review link. With Plus, share as many drafts for review as you like.",
  ),
  highlight: t("Unlimited review links in Polemic"),
});

export const grammarOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Grammar"),
  title: t("Get grammar checking on our server and more with Plus"),
  sentence: t(
    "Grammar and style checks as you write, on our server, with nothing to set up.",
  ),
  highlight: t("Grammar checking on our server in Polemic"),
});

export const compileOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Cloud compile"),
  title: t("Get more cloud compile with Plus"),
  sentence: t(
    "You've used this month's cloud compile on Free. Plus has 10 times as much, and it starts again every week.",
  ),
  highlight: t("10× more cloud compile in Polemic"),
});

export const moreCompileOffer = (): UpgradeOffer => ({
  plan: "pro",
  feature: t("Cloud compile"),
  title: t("Get unlimited cloud compile with Pro"),
  sentence: t("You've used this week's cloud compile on Plus. On Pro, it's unlimited."),
  highlight: t("Unlimited cloud compile in Polemic"),
});
