import { useState } from "react"

import { Icon } from "./ui"

type Incident = {
  id?: string
  user?: string
  email?: string
  rule?: string
  ruleType?: string
  type?: string
  severity?: string
  date?: any
  createdAt?: any
  timestamp?: any
}
export type Analytics = {
  scanned?: number
  warning?: number
  violation?: number
  confidential?: number
  prevented?: number
  corrected?: number
  rewritten?: number
  rule_triggers?: Record<string, number>
  ruleTriggers?: Record<string, number>
  recent_incidents?: Incident[]
  recentIncidents?: Incident[]
  recent_activity?: Incident[]
  incidents?: Incident[]
}

function incidentTime(incident: Incident) {
  const value = incident.date ?? incident.createdAt ?? incident.timestamp
  if (value == null) return NaN
  return new Date(
    value.toDate?.() ?? (value.seconds != null ? value.seconds * 1000 : value)
  ).getTime()
}

function severity(incident: Incident) {
  return (incident.severity || incident.type || "Unspecified").toLowerCase()
}

export function Activity({
  data,
  admin,
  incidentsOnly
}: {
  data: Analytics
  admin: boolean
  incidentsOnly: boolean
}) {
  const [filter, setFilter] = useState("all")
  const [query, setQuery] = useState("")
  const [expanded, setExpanded] = useState("")
  const incidents = [
    ...(data.recent_incidents ||
      data.recentIncidents ||
      data.recent_activity ||
      data.incidents ||
      [])
  ]
    .sort((a, b) => (incidentTime(b) || 0) - (incidentTime(a) || 0))
    .slice(0, 10)
  const personalCount = (kind: string) =>
    incidents.filter((item) => severity(item) === kind).length
  const metrics = [
    {
      label: admin ? "Draft checks" : "Recent incidents",
      value: admin ? data.scanned : incidents.length,
      icon: "layers",
      tone: "neutral"
    },
    {
      label: "Warnings",
      value: admin ? data.warning : personalCount("warning"),
      icon: "alert",
      tone: "warning"
    },
    {
      label: "Violations",
      value: admin ? data.violation : personalCount("violation"),
      icon: "flag",
      tone: "violation"
    },
    {
      label: "Confidential findings",
      value: admin ? data.confidential : personalCount("confidential"),
      icon: "lock",
      tone: "confidential"
    }
  ] as const
  const prevented = data.prevented ?? data.corrected ?? data.rewritten
  const rules = Object.entries(data.rule_triggers || data.ruleTriggers || {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
  const search = incidentsOnly ? query.trim().toLowerCase() : ""
  const visible = incidents.filter(
    (item) =>
      (filter === "all" || severity(item) === filter) &&
      (!search ||
        [item.rule, item.ruleType, item.email, item.user, item.id].some(
          (value) => value?.toLowerCase().includes(search)
        ))
  )
  return (
    <>
      {!incidentsOnly && (
        <>
          <div className="metrics">
            {metrics.map((metric) => (
              <div key={metric.label} className="metric">
                <span className={"metric-icon " + metric.tone}>
                  <Icon name={metric.icon} />
                </span>
                <strong>{metric.value?.toLocaleString() ?? "—"}</strong>
                <span>{metric.label}</span>
              </div>
            ))}
          </div>
          {prevented != null && (
            <p className="muted">
              {prevented.toLocaleString()} prevented in real time
            </p>
          )}
        </>
      )}
      <div className={incidentsOnly || !admin ? "stack" : "insight-grid"}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{incidentsOnly ? "Incident log" : "Recent incidents"}</h2>
              <p>
                {admin ? "Latest workspace findings" : "Your latest findings"}
              </p>
            </div>
            <select
              className="filter"
              aria-label="Filter by severity"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All severities</option>
              {Array.from(new Set(incidents.map(severity))).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {incidentsOnly && (
            <div className="incident-search">
              <input
                type="search"
                aria-label="Search incidents"
                placeholder="Search by policy, account or incident ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          {visible.length ? (
            visible.map((item, index) => {
              const time = incidentTime(item)
              const date = Number.isFinite(time)
                ? new Date(time).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })
                : "Date unavailable"
              const kind = severity(item)
              const id =
                item.id || [time, item.email, item.rule, index].join("-")
              const title = item.rule || item.ruleType || "Policy finding"
              return (
                <div key={id} className="incident">
                  <button
                    aria-expanded={expanded === id}
                    onClick={() => setExpanded(expanded === id ? "" : id)}>
                    <span className={"severity " + kind}>{kind}</span>
                    <strong>{title}</strong>
                    <time>{date}</time>
                    <Icon name="chevron" size={14} />
                  </button>
                  <div
                    className="incident-reveal"
                    data-open={expanded === id}
                    aria-hidden={expanded !== id}>
                    <div>
                      <dl className="details">
                        <dt>Triggered rule</dt>
                        <dd>{title}</dd>
                        <dt>Account</dt>
                        <dd>{item.email || item.user || "Unavailable"}</dd>
                        <dt>Incident ID</dt>
                        <dd>{item.id || "Unavailable"}</dd>
                      </dl>
                    </div>
                  </div>
                </div>
              )
            })
          ) : (
            <div className="empty">
              <Icon name="activity" size={26} />
              <strong>
                {incidents.length
                  ? "No matching incidents"
                  : "No incidents recorded"}
              </strong>
              <span>
                {incidents.length
                  ? "Adjust your filters to view other findings."
                  : "Policy findings will appear here after detection."}
              </span>
            </div>
          )}
        </section>
        {!incidentsOnly && admin && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Rule triggers</h2>
                <p>Recorded matches by policy rule</p>
              </div>
            </div>
            {rules.length ? (
              <div className="ranking">
                {rules.map(([name, count]) => (
                  <div key={name}>
                    <div>
                      <span>{name}</span>
                      <b>{count.toLocaleString()}</b>
                    </div>
                    <meter
                      value={count}
                      min="0"
                      max={rules[0][1]}
                      aria-label={name}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">
                <Icon name="rules" size={26} />
                <strong>No rule triggers recorded</strong>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  )
}
