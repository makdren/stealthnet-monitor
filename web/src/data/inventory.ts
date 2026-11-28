import { useEffect, useState } from "react";
import { Row } from "./demo";
import { api, useStore } from "./store";

export type InventoryKind = "user" | "connection" | "device" | "detection";
const inventoryPageSize = 50;

export function useInventory(
  kind: InventoryKind,
  q = "",
  filter = "all",
  userId = "",
) {
  const { data, demo } = useStore();
  const term = q.trim();
  const scope = JSON.stringify([kind, term, filter, userId, demo]);
  const [cursor, setCursor] = useState({ scope, page: 1 });
  const page = cursor.scope === scope ? cursor.page : 1;
  const [result, setResult] = useState<{
    scope: string;
    page: number;
    rows: Row[];
    total: number;
  }>();
  const [failure, setFailure] = useState<{
    scope: string;
    page: number;
    message: string;
  }>();
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    setCursor((current) =>
      current.scope === scope ? current : { scope, page: 1 },
    );
  }, [scope]);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        q: term,
        filter,
        user_id: userId,
        offset: String((page - 1) * inventoryPageSize),
        limit: String(inventoryPageSize),
      });
      api<{ rows: Row[]; total: number }>(`/inventory/${kind}?${params}`, {
        signal: controller.signal,
      })
        .then((v) => {
          if (controller.signal.aborted) return;
          const last = Math.max(1, Math.ceil(v.total / inventoryPageSize));
          if (page > last) setCursor({ scope, page: last });
          setResult({ ...v, scope, page });
          setFailure(undefined);
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setFailure({ scope, page, message: (e as Error).message });
          }
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    kind,
    term,
    filter,
    userId,
    scope,
    page,
    demo,
    data.updated_at,
    retryCount,
  ]);
  const matching = result?.scope === scope ? result : undefined;
  const current = matching?.page === page ? matching : undefined;
  const error =
    !demo && failure?.scope === scope && failure.page === page
      ? failure.message
      : "";
  const linkedName =
    demo && userId ? data.users.find((u) => u.id === userId)?.name : undefined;
  const demoRows = demo
    ? data[
        (
          {
            user: "users",
            connection: "connections",
            device: "devices",
            detection: "detections",
          } as const
        )[kind]
      ].filter(
        (r) =>
          Object.values(r)
            .join(" ")
            .toLowerCase()
            .includes(term.toLowerCase()) &&
          (filter === "all" ||
            r.node === filter ||
            r.node_id === filter ||
            r.os === filter) &&
          (!userId ||
            r.user_id === userId ||
            r.user === userId ||
            (linkedName != null && r.user === linkedName)),
      )
    : [];
  const total = demo ? demoRows.length : (matching?.total ?? 0);
  return {
    rows: demo ? demoRows : (current?.rows ?? []),
    total,
    error,
    loading: !demo && !current && !error,
    retry: () => {
      setFailure(undefined);
      setRetryCount((count) => count + 1);
    },
    pageSize: inventoryPageSize,
    remote: demo
      ? undefined
      : {
          page,
          total,
          onPage: (page: number) => {
            setCursor({ scope, page });
          },
        },
  };
}

export type TrafficTotals = {
  hours: number;
  rx_bytes: number;
  tx_bytes: number;
  total_bytes: number;
  nodes: {
    id: string;
    rx_bytes: number;
    tx_bytes: number;
    observed_seconds: number;
    peak_gbps: number;
  }[];
};
export function useTraffic(hours: number) {
  const { data, demo } = useStore();
  const [totals, setTotals] = useState<TrafficTotals>();
  const ready = !demo && data.updated_at > 0;
  const tick = Math.floor(data.updated_at / (hours >= 6 ? 60_000 : 15_000));
  useEffect(() => {
    if (!ready) {
      setTotals(undefined);
      return;
    }
    const controller = new AbortController();
    const period = hours === 0.25 ? "minutes=15" : `hours=${hours}`;
    api<TrafficTotals>(`/traffic-summary?${period}`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setTotals(result);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hours, ready, tick]);
  return ready && totals?.hours === hours ? totals : undefined;
}
export function volume(bytes?: number) {
  if (bytes == null) return "—";
  const divisor = bytes >= 1e12 ? 1e12 : bytes >= 1e9 ? 1e9 : 1e6;
  return `${(bytes / divisor).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ${divisor === 1e12 ? "ТБ" : divisor === 1e9 ? "ГБ" : "МБ"}`;
}
