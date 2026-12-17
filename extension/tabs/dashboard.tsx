import { useEffect, useState } from "react"

import { useStorage } from "@plasmohq/storage/hook"

import { Activity, type Analytics } from "../activity"
import { Login, type Account } from "../login"
import { Directory, Policies, type Settings } from "../policies"
import { Brand, Icon, useAppearance } from "../ui"
import { activityChannel, getBackendUrl } from "../utils/api"

import "../style.css"

const sections = {
  overview: { title: "Overview", icon: "overview" },
  incidents: { title: "Incidents", icon: "activity" },
  policies: { title: "Policies", icon: "rules" },
  directory: { title: "Directory", icon: "people" }
} as const
type Section = keyof typeof sections

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(await getBackendUrl(path), {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      ...(options.body ? { "Content-Type": "application/json" } : {})
    }
  })
  if (!res.ok)
    throw new Error(
      res.status === 401
        ? "Your session has expired. Sign out and sign in again."
        : "The workspace request failed (" + res.status + "). Please try again."
    )
  return res.json()
}

function Workspace({ user, logout }: { user: Account; logout: () => void }) {
  const [section, setSection] = useState<Section>(() =>
    location.hash === "#incidents" ? "incidents" : "overview"
  )
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [updated, setUpdated] = useState("")
  const management = section === "directory" || section === "policies"
  useEffect(() => {
    const controller = new AbortController()
    setError("")
    setLoading(true)
    const options = { signal: controller.signal }
    async function load() {
      try {
        if (management) {
          const data = await request<Settings>(
            "/api/config/settings",
            user.token,
            options
          )
          if (!controller.signal.aborted) setSettings(data)
        } else {
          const data = await request<Analytics>(
            "/api/analytics",
            user.token,
            options
          )
          if (!controller.signal.aborted) {
            setAnalytics(data)
            setUpdated(
              new Date().toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit"
              })
            )
          }
        }
      } catch (reason) {
        if (!controller.signal.aborted)
          setError(
            reason instanceof TypeError
              ? "Couldn’t reach the workspace. Check your connection and retry."
              : reason.message
          )
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [management, refresh, user.token])

  useEffect(() => {
    if (management) return
    const channel = new BroadcastChannel(activityChannel)
    let timer: ReturnType<typeof setTimeout> | undefined
    let dirty = false
    const schedule = () => {
      if (!dirty || document.hidden || timer) return
      timer = setTimeout(() => {
        timer = undefined
        if (!document.hidden) {
          dirty = false
          setRefresh((n) => n + 1)
        }
      }, 1200)
    }
    channel.onmessage = () => {
      dirty = true
      schedule()
    }
    document.addEventListener("visibilitychange", schedule)
    return () => {
      channel.close()
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", schedule)
    }
  }, [management])

  async function saveSettings(patch: Settings) {
    await request("/api/config/settings", user.token, {
      method: "POST",
      body: JSON.stringify(patch)
    })
    setSettings((previous) => ({ ...previous, ...patch }))
  }
  const available: Section[] = user.isAdmin
    ? ["overview", "incidents", "policies", "directory"]
    : ["overview", "incidents"]
  const name = user.name || user.email
  const description = {
    overview: user.isAdmin
      ? "Screening activity across your workspace."
      : "A summary of your latest compliance findings.",
    incidents: "Review findings from recent draft checks.",
    policies: "Manage the rules and exclusions used during detection.",
    directory: "View workspace membership and access."
  }
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Workspace">
          {available.map((key) => (
            <button
              key={key}
              aria-current={section === key ? "page" : undefined}
              onClick={() => setSection(key)}>
              <Icon name={sections[key].icon} />
              {sections[key].title}
            </button>
          ))}
        </nav>
        <div className="account-block">
          <span className="avatar">{name?.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{name}</strong>
            <small>
              {user.isAdmin ? "Administrator" : user.role || "Employee"}
            </small>
          </div>
          <button aria-label="Sign out" title="Sign out" onClick={logout}>
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <div className="work-area">
        <header className="topbar">
          <span>Workspace</span>
          <Icon name="chevron" size={12} />
          <strong>{sections[section].title}</strong>
          <span className="mode">
            <i />
            Real-time detection
          </span>
        </header>
        <main className="work-content" key={section}>
          <div className="page-title">
            <div>
              <h1>
                {section === "overview"
                  ? "Compliance overview"
                  : sections[section].title}
              </h1>
              <p>{description[section]}</p>
            </div>
            {!management && (
              <div className="refresh">
                {updated && <small>Updated {updated}</small>}
                <button
                  className="btn"
                  disabled={loading}
                  onClick={() => setRefresh((n) => n + 1)}>
                  <Icon name="refresh" size={15} />
                  {loading ? "Refreshing…" : "Refresh"}
                </button>
              </div>
            )}
          </div>
          {error && (
            <div role="alert" className="error">
              {error}{" "}
              <button
                className="text-button"
                onClick={() => setRefresh((n) => n + 1)}>
                Retry
              </button>
            </div>
          )}
          {loading && !(management ? settings : analytics) && (
            <div className="panel empty" role="status">
              Loading workspace data…
            </div>
          )}
          {!management && analytics && (
            <Activity
              data={analytics}
              admin={!!user.isAdmin}
              incidentsOnly={section === "incidents"}
            />
          )}
          {management &&
            settings &&
            !error &&
            !loading &&
            (section === "policies" ? (
              <Policies data={settings} onSave={saveSettings} />
            ) : (
              <Directory employees={settings.employees || []} />
            ))}
        </main>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { applied } = useAppearance()
  const [user, setUser, { isLoading }] = useStorage<Account | null>(
    "adminUser",
    null
  )
  return (
    <div className={"app theme-" + applied}>
      {isLoading ? (
        <main className="empty" role="status">
          Opening workspace…
        </main>
      ) : user ? (
        <Workspace key={user.token} user={user} logout={() => setUser(null)} />
      ) : (
        <Login onLogin={setUser} />
      )}
    </div>
  )
}
