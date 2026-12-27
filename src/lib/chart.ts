import { useChart, type ChartHost } from "@scholarkit/chart-editor/host";

/** Whether Chart is on: vite.config.ts says when. While it is off, a build has none of it. */
export const hasChart = __CHART__;

/** Making and changing charts. Null while Chart is hidden. */
export const useChartHere: (host: ChartHost) => ReturnType<typeof useChart> | null =
  __CHART__ ? useChart : () => null;
