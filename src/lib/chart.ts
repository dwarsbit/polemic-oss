import { isShown } from "@scholarkit/features";
import { useChart, type ChartHost } from "@scholarkit/chart-editor/host";

/** Whether Chart is shown. */
export const hasChart = __CHART__ && isShown("chart");

/** Making and changing charts. Null while Chart is hidden. */
export const useChartHere: (host: ChartHost) => ReturnType<typeof useChart> | null =
  __CHART__ && hasChart ? useChart : () => null;
