// A bucket first averages samples for each node, then combines nodes. Frequent
// samples from one agent must never multiply fleet traffic or bias CPU averages.
type MetricRow = Record<string, string | number | boolean | null>;
export type MetricPoint = [number, number | null];
export const chartPeriods = {
  "15 мин": 0.25,
  "1 ч": 1,
  "6 ч": 6,
  "24 ч": 24,
  "7 д": 168,
} as const;

export function periodHours(period: string) {
  return chartPeriods[period as keyof typeof chartPeriods] ?? 24;
}

export function withGaps(points: MetricPoint[], bucketMs: number) {
  const result: MetricPoint[] = [];
  let previousBucket: number | undefined;
  for (const point of points) {
    const bucket = Math.floor(point[0] / bucketMs);
    if (previousBucket !== undefined && bucket - previousBucket > 1) {
      result.push([(previousBucket + 1) * bucketMs, null]);
    }
    result.push(point);
    previousBucket = bucket;
  }
  return result;
}
export function metricSeries(
  rows: MetricRow[],
  metric: string,
  hours: number,
  now: number,
  nodeId?: string,
): [number, number | null][] {
  const width =
    metric === "users"
      ? 300000
      : hours <= 1
        ? 15000
        : hours <= 24
          ? 60000
          : 300000;
  const buckets = new Map<number, Map<string, [number, number]>>();
  for (const row of rows) {
    const time = Number(row.time),
      value = Number(row.value);
    if (
      row.metric !== metric ||
      (nodeId && row.node_id !== nodeId) ||
      row.value == null ||
      !Number.isFinite(value) ||
      time < now - hours * 3600000 ||
      time > now
    )
      continue;
    const bucket = Math.floor(time / width) * width;
    const nodes = buckets.get(bucket) || new Map<string, [number, number]>();
    const id = String(row.node_id),
      sample = nodes.get(id) || [0, 0];
    nodes.set(id, [sample[0] + value, sample[1] + 1]);
    buckets.set(bucket, nodes);
  }
  const result: MetricPoint[] = [];
  for (const [time, nodes] of [...buckets].sort((a, b) => a[0] - b[0])) {
    const sum = [...nodes.values()].reduce((s, [v, count]) => s + v / count, 0);
    result.push([
      Math.max(time, now - hours * 3600000),
      ["rx", "tx", "users"].includes(metric) ? sum : sum / nodes.size,
    ]);
  }
  return withGaps(result, width);
}
