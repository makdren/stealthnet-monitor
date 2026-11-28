use crate::{App, Error, Result};
use axum::{
    Json,
    extract::{Query, State},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::Row;
use std::collections::BTreeMap;

#[derive(Deserialize)]
pub struct Window {
    hours: Option<i64>,
    minutes: Option<i64>,
    node_id: Option<String>,
}

pub async fn load(State(app): State<App>, Query(window): Query<Window>) -> Result<Json<Value>> {
    let (duration, bucket_ms) = match (window.hours, window.minutes) {
        (None, Some(15)) => (900_000_i64, 15_000_i64),
        (Some(1), None) => (3_600_000, 15_000),
        (Some(6), None) => (6 * 3_600_000, 60_000),
        (Some(24) | None, None) => (24 * 3_600_000, 300_000),
        (Some(168), None) => (168 * 3_600_000, 1_800_000),
        _ => return Err(Error::bad("Неизвестный период истории метрик")),
    };
    if window.node_id.as_ref().is_some_and(|id| id.len() > 250) {
        return Err(Error::bad("Некорректный идентификатор ноды"));
    }
    let to = stealthnet_core::now();
    let from = to - duration;
    let postgres = app.db.acquire().await?.backend_name() == "PostgreSQL";
    let field = |name: &str| {
        if postgres {
            format!("CAST(payload::jsonb ->> '{name}' AS DOUBLE PRECISION)")
        } else {
            format!("CAST(json_extract(payload,'$.{name}') AS DOUBLE PRECISION)")
        }
    };
    let node_filter = if window.node_id.is_some() {
        "AND node_id = $4"
    } else {
        ""
    };
    // Equal weight for each node, even when agents report at different rates.
    let sql = format!(
        "WITH per_node AS (
            SELECT node_id, (time / $1) * $1 AS bucket,
                AVG({cpu}) AS cpu, AVG({ram}) AS ram, AVG({disk}) AS disk,
                AVG({rx}) AS rx, AVG({tx}) AS tx
            FROM telemetry
            WHERE time BETWEEN $2 AND $3 {node_filter}
            GROUP BY node_id, (time / $1) * $1
         )
         SELECT bucket, AVG(cpu) AS cpu, AVG(ram) AS ram, AVG(disk) AS disk,
             SUM(rx) AS rx, SUM(tx) AS tx
         FROM per_node GROUP BY bucket ORDER BY bucket",
        cpu = field("cpu"),
        ram = field("ram"),
        disk = field("disk"),
        rx = field("rx_bytes_per_sec"),
        tx = field("tx_bytes_per_sec"),
    );
    let query = sqlx::query(&sql).bind(bucket_ms).bind(from).bind(to);
    let query = if let Some(node_id) = window.node_id {
        query.bind(node_id)
    } else {
        query
    };
    let mut series: BTreeMap<_, Vec<(i64, f64)>> = ["cpu", "ram", "disk", "rx", "tx"]
        .map(|metric| (metric, Vec::new()))
        .into();
    for row in query.fetch_all(&app.db).await? {
        let time = row.try_get::<i64, _>("bucket")?.max(from);
        for (metric, points) in &mut series {
            if let Some(mut value) = row.try_get::<Option<f64>, _>(*metric)? {
                if matches!(*metric, "rx" | "tx") {
                    value = value * 8. / 1e9;
                }
                points.push((time, value));
            }
        }
    }
    Ok(Json(
        json!({"from":from,"to":to,"bucket_ms":bucket_ms,"series":series}),
    ))
}
