import { useEffect, useState } from "react";
import { api } from "./store";
import type { MetricPoint } from "./metrics";

type MetricHistory = {
  from: number;
  to: number;
  bucket_ms: number;
  series: Partial<Record<string, MetricPoint[]>>;
};

const requests = new Map<string, Promise<MetricHistory>>();

function loadHistory(path: string) {
  const active = requests.get(path);
  if (active) return active;
  const request = api<MetricHistory>(path).finally(() => requests.delete(path));
  requests.set(path, request);
  return request;
}

export function useMetricHistory(
  enabled: boolean,
  hours: number,
  updatedAt: number,
  nodeId?: string,
) {
  const params = new URLSearchParams(
    hours === 0.25 ? { minutes: "15" } : { hours: String(hours) },
  );
  if (nodeId) params.set("node_id", nodeId);
  const path = enabled ? `/metric-history?${params}` : "";
  const tick = Math.floor(updatedAt / (hours >= 24 ? 60_000 : 15_000));
  const [state, setState] = useState<{
    path: string;
    history?: MetricHistory;
    failed?: boolean;
  }>();
  useEffect(() => {
    if (!path) {
      setState(undefined);
      return;
    }
    let active = true;
    loadHistory(path)
      .then((history) => {
        if (active) setState({ path, history });
      })
      .catch(() => {
        if (active)
          setState((previous) => ({
            path,
            history: previous?.path === path ? previous.history : undefined,
            failed: true,
          }));
      });
    return () => {
      active = false;
    };
  }, [path, tick]);
  const current = state?.path === path ? state : undefined;
  return {
    history: current?.history,
    pending: !!path && !current,
    failed: current?.failed,
  };
}
