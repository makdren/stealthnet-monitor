import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, BarChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  GraphicComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useStore } from "../data/store";
import { series } from "../data/demo";
import type { Node } from "../data/demo";
import { metricSeries, periodHours, withGaps } from "../data/metrics";
import { useMetricHistory } from "../data/metricHistory";
import { gigabitScale } from "../data/speed";
echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  GraphicComponent,
  CanvasRenderer,
]);
const noDemoNodes: Node[] = [];
export function Chart({
  height = 225,
  kind = "traffic",
  seed = 1,
  compact = false,
  nodeId,
  points: suppliedPoints,
  label,
  valueUnit,
}: {
  height?: number;
  kind?: string;
  seed?: number;
  compact?: boolean;
  nodeId?: string;
  points?: [number, number | null][];
  label?: string;
  valueUnit?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { period, demo, data } = useStore();
  const hours = periodHours(period);
  const agentHistory =
    !demo &&
    !suppliedPoints &&
    ["traffic", "cpu", "ram", "disk"].includes(kind);
  const { history, pending, failed } = useMetricHistory(
    agentHistory,
    hours,
    data.updated_at,
    nodeId,
  );
  const snapshotTime = agentHistory || suppliedPoints ? 0 : data.updated_at;
  const demoNodes = demo ? data.nodes : noDemoNodes;
  const localMetrics = agentHistory || demo || suppliedPoints ? undefined : data.metrics;
  const instance = useRef<ReturnType<typeof echarts.init> | null>(null);
  useEffect(() => {
    const container = ref.current!;
    const chart = echarts.init(container);
    instance.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, []);
  useEffect(() => {
    const chart = instance.current!;
    const palette = ["#63f1b4", "#5ca8fa", "#a584eb"];
    const metric = kind === "traffic" ? "rx" : kind;
    const historyPoints = (name: string) =>
      history ? withGaps(history.series[name] ?? [], history.bucket_ms) : [];
    const first: [number, number | null][] =
      suppliedPoints ??
      (demo
        ? series(period, seed, snapshotTime)
        : agentHistory
          ? historyPoints(metric)
          : metricSeries(localMetrics ?? [], metric, hours, snapshotTime, nodeId));
    const names = suppliedPoints
      ? [label || "Трафик пользователя"]
      : kind === "traffic"
        ? ["Входящий", "Исходящий"]
        : [
            kind === "users"
              ? "Пользователи онлайн"
              : kind === "cpu"
                ? "CPU"
                : kind === "ram"
                  ? "RAM"
                  : kind === "disk"
                    ? "Диск"
                    : "Задержка",
          ];
    const scope = nodeId
      ? demoNodes.filter((n) => n.id === nodeId)
      : demoNodes;
    const total = (key: "rx" | "tx" | "users" | "cpu" | "ram" | "disk") => {
      const known = scope.filter((n) => n[key] != null);
      const sum = known.reduce((s, n) => s + (n[key] || 0), 0);
      return ["cpu", "ram", "disk"].includes(key)
        ? sum / Math.max(1, known.length)
        : sum;
    };
    const demoTarget =
      kind === "traffic"
        ? total("rx")
        : kind === "users"
          ? total("users")
          : ["cpu", "ram", "disk"].includes(kind)
            ? total(kind as "cpu")
            : 25;
    const last = first.at(-1)?.[1] || 1;
    const points: [number, number | null][] =
      demo && !suppliedPoints
        ? first.map(([t, v]) => [t, ((v || 0) / last) * demoTarget])
        : first;
    const rawSeries = [
      points,
      ...(names.length > 1
        ? [
            demo
              ? first.map(([t, v]): [number, number | null] => [
                  t,
                  ((v || 0) / last) * total("tx"),
                ])
              : historyPoints("tx"),
          ]
        : []),
    ];
    const hasData = rawSeries.some((points) =>
      points.some(([, value]) => value != null),
    );
    const scale =
      kind === "traffic" && !suppliedPoints && valueUnit == null
        ? gigabitScale(
            rawSeries.reduce(
              (peak, points) =>
                points.reduce(
                  (max, [, value]) => Math.max(max, value ?? 0),
                  peak,
                ),
              0,
            ),
          )
        : null;
    const unit =
      valueUnit ??
      (scale
        ? ` ${scale.unit}`
        : ["cpu", "ram", "disk"].includes(kind)
          ? "%"
          : kind === "users"
            ? ""
            : " мс");
    const formatValue = (value: number) =>
      value.toLocaleString("ru-RU", {
        maximumFractionDigits:
          kind === "users" ? 0 : Math.abs(value) < 1 ? 3 : 2,
      });
    const axisEnd = history?.to ?? (snapshotTime || Date.now());
    const axisStart = history?.from ?? axisEnd - hours * 3_600_000;
    const dateLabel = new Intl.DateTimeFormat(
      "ru-RU",
      hours > 24
        ? { day: "numeric", month: "short" }
        : {
            ...(hours > 6 ? { day: "numeric", month: "numeric" } : {}),
            hour: "2-digit",
            minute: "2-digit",
          },
    );
    chart.setOption(
      {
        animation: false,
        graphic: hasData
          ? []
          : [
              {
                type: "text",
                left: "center",
                top: "middle",
                style: {
                  text: pending
                    ? "Загружаем историю…"
                    : failed
                      ? "Не удалось загрузить историю"
                      : "За этот период нет данных",
                  fill: "#a6b6c7",
                  font: "12px Roboto",
                },
              },
            ],
        color: kind === "users" ? [palette[2]] : palette,
        textStyle: { fontFamily: "Roboto, sans-serif", color: "#aebccd" },
        grid: {
          left: compact ? 49 : 56,
          right: 12,
          top: compact ? 13 : 30,
          bottom: 25,
        },
        legend: {
          show: !compact && kind === "traffic",
          right: 12,
          top: 0,
          icon: "circle",
          itemWidth: 9,
          itemHeight: 9,
          textStyle: { color: "#b6c4d4", fontSize: 11 },
        },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "#101a23",
          borderColor: "#3a4c5d",
          textStyle: { color: "#e6edf7", fontSize: 12 },
          axisPointer: {
            type: "line",
            lineStyle: { color: "#a9bacb", type: "dashed" },
          },
          valueFormatter: (v: unknown) =>
            typeof v === "number" ? formatValue(v) + unit : "—",
        },
        xAxis: {
          type: "time",
          min: suppliedPoints ? "dataMin" : axisStart,
          max: suppliedPoints ? "dataMax" : axisEnd,
          axisLabel: {
            color: "#a6b6c7",
            fontSize: 11,
            hideOverlap: true,
            formatter: (v: number) => dateLabel.format(v),
          },
          axisLine: { lineStyle: { color: "#42515e" } },
          splitLine: {
            show: true,
            lineStyle: { color: "#28343f", type: "solid" },
          },
        },
        yAxis: {
          type: "value",
          min: 0,
          name: unit.trim(),
          nameTextStyle: { color: "#a6b6c7", fontSize: 11 },
          nameGap: 8,
          splitNumber: 3,
          axisLabel: {
            color: "#a6b6c7",
            fontSize: 11,
            formatter: formatValue,
          },
          splitLine: { lineStyle: { color: "#2b3843", type: "dashed" } },
        },
        dataZoom: [
          {
            id: `zoom-${nodeId ?? "fleet"}-${kind}-${hours}`,
            type: "inside",
            zoomOnMouseWheel: "ctrl",
            moveOnMouseWheel: false,
          },
        ],
        series: names.map((name, i) => ({
          name,
          type: "line",
          showSymbol: rawSeries[i].some(
            ([, value], index, points) =>
              value != null &&
              points[index - 1]?.[1] == null &&
              points[index + 1]?.[1] == null,
          ),
          symbolSize: 6,
          smooth: 0.15,
          lineStyle: { width: 1.65 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              {
                offset: 0,
                color:
                  kind === "users"
                    ? "#a584eb55"
                    : i === 0
                      ? "#63f1b438"
                      : "#5ca8fa2a",
              },
              { offset: 1, color: "#111a2200" },
            ]),
          },
          data: rawSeries[i].map(([time, value]) => [
            time,
            value == null ? null : value * (scale?.factor ?? 1),
          ]),
        })),
      },
      { replaceMerge: ["graphic", "series", "dataZoom"] },
    );
  }, [
    period,
    demo,
    localMetrics,
    demoNodes,
    snapshotTime,
    hours,
    agentHistory,
    history,
    pending,
    failed,
    kind,
    seed,
    compact,
    nodeId,
    suppliedPoints,
    label,
    valueUnit,
  ]);
  return (
    <div
      className="chart"
      ref={ref}
      style={{ height }}
      role="img"
      aria-busy={pending}
      aria-label={
        suppliedPoints
          ? `График: ${label || "Трафик пользователя"}`
          : kind === "traffic"
            ? "График входящего и исходящего трафика. Наведите для точных значений."
            : `График ${kind}`
      }
    />
  );
}
