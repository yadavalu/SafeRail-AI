import { useState } from "react"

import { Storage } from "@plasmohq/storage"
import { useStorage } from "@plasmohq/storage/hook"

import { Brand, Icon, useAppearance } from "./ui"
import { cloudHost, defaultHost, endpointUrl } from "./utils/api"
import {
  checkDescription,
  checkTitle,
  useActiveDraft
} from "./utils/draft-check"

import "./style.css"

const storage = new Storage()
const modelPath = (model: string) =>
  model === "gemini" ? "/gemini/chat" : "/api/chat"

function Connections({
  host,
  model,
  modelUrl,
  analyzerUrl,
  close
}: {
  host: string
  model: string
  modelUrl: string
  analyzerUrl: string
  close: () => void
}) {
  const [base, setBase] = useState(host)
  const [preset, setPreset] = useState(
    host === cloudHost
      ? "cloud"
      : host === defaultHost || host === "http://localhost"
        ? "local"
        : "custom"
  )
  const [llm, setLlm] = useState(modelUrl)
  const [pii, setPii] = useState(analyzerUrl)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  function changeHost(value: string) {
    setBase(value)
    setLlm(value ? endpointUrl(value, modelPath(model)) : "")
    setPii(value ? endpointUrl(value, "/analyze") : "")
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (
      ![base, llm, pii].every((value) => /^https?:\/\//i.test(value.trim()))
    ) {
      setError("Enter an HTTP or HTTPS address for each endpoint.")
      return
    }
    setSaving(true)
    try {
      await storage.setMany({
        baseHost: base.trim(),
        ollamaEndpoint: llm.trim(),
        presidioEndpoint: pii.trim()
      })
      close()
    } catch {
      setError("Couldn’t save the connection. Try again.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <form className="connection-form stack" onSubmit={save}>
      <label>
        Environment
        <select
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value)
            changeHost(
              e.target.value === "local"
                ? defaultHost
                : e.target.value === "cloud"
                  ? cloudHost
                  : ""
            )
          }}>
          <option value="local">Local</option>
          <option value="cloud">SafeRail cloud</option>
          <option value="custom">Custom</option>
        </select>
      </label>
      <label>
        Backend host
        <input
          type="url"
          required
          value={base}
          onChange={(e) => {
            setPreset("custom")
            changeHost(e.target.value)
          }}
        />
      </label>
      <label>
        Legacy chat endpoint
        <input
          type="url"
          required
          value={llm}
          onChange={(e) => setLlm(e.target.value)}
        />
      </label>
      <label>
        Presidio endpoint
        <input
          type="url"
          required
          value={pii}
          onChange={(e) => setPii(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="btn" disabled={saving}>
        {saving ? "Saving…" : "Save connection"}
      </button>
    </form>
  )
}

export default function Popup() {
  const { theme, setTheme, applied } = useAppearance()
  const [model, setModel] = useStorage("modelType", "gemini")
  const [host] = useStorage("baseHost", defaultHost)
  const [llm, setLlm] = useStorage<string>("ollamaEndpoint")
  const [pii] = useStorage<string>("presidioEndpoint")
  const [user, , { isLoading }] = useStorage<{ name?: string; email: string }>(
    "adminUser"
  )
  const [page, setPage] = useState<"draft" | "settings">("draft")
  const [open, setOpen] = useState(false)
  const tab = useActiveDraft()
  const check = user && tab.state === "ready" ? tab.check : undefined
  const finding = check?.status === "warn" || check?.status === "clear_warn"
  const title = isLoading
    ? "Opening workspace…"
    : !user
      ? "Sign in to check drafts"
      : check
        ? checkTitle(check)
        : tab.state === "connecting"
          ? "Connecting to this tab…"
          : "Page unavailable"
  const description = !user
    ? "Use your work account to review policy findings as you write."
    : check
      ? checkDescription(check)
      : tab.state === "connecting"
        ? "Looking for the writing assistant."
        : "Open a webpage with a draft field. If you just updated SafeRail, reload that page."
  const busy = check?.status === "checking" || check?.status === "rewriting"
  return (
    <main className={"popup theme-" + applied}>
      <header className="popup-head">
        <Brand />
        <span className="mode">
          <i />
          Real-time detection
        </span>
      </header>
      <nav className="popup-switch" data-view={page} aria-label="Popup views">
        <button
          aria-pressed={page === "draft"}
          onClick={() => setPage("draft")}>
          <Icon name="activity" size={15} />
          Current tab
        </button>
        <button
          aria-pressed={page === "settings"}
          onClick={() => setPage("settings")}>
          <Icon name="settings" size={15} />
          Preferences
        </button>
      </nav>
      <div className="popup-scroll" key={page}>
        {page === "draft" ? (
          <section className="inspection">
            <div className="site-line">
              <span>
                {tab.state === "ready"
                  ? tab.host || "Local document"
                  : "Current page"}
              </span>
              {check?.checkedAt && (
                <time
                  dateTime={new Date(check.checkedAt).toISOString()}
                  title={new Date(check.checkedAt).toLocaleString()}>
                  Checked{" "}
                  {new Date(check.checkedAt).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit"
                  })}
                </time>
              )}
            </div>
            <div
              className={"verdict " + (check?.status || "grey")}
              aria-busy={busy}>
              <span className="verdict-icon">
                <Icon
                  name={
                    !user
                      ? "lock"
                      : finding || check?.status === "error"
                        ? "alert"
                        : check?.status === "green"
                          ? "shield"
                          : "activity"
                  }
                  size={21}
                />
              </span>
              <div>
                <h1 role="status">{title}</h1>
                <p>{description}</p>
              </div>
            </div>
            {finding && (
              <dl className="finding-details">
                <dt>
                  <Icon name="rules" size={15} />
                  {check.status === "warn"
                    ? "Policy flagged"
                    : "Policy violated"}
                </dt>
                <dd>
                  {check.policy || "The check did not name a specific policy."}
                </dd>
                {check.excerpt && (
                  <>
                    <dt>Flagged wording</dt>
                    <dd className="excerpt">{check.excerpt}</dd>
                  </>
                )}
              </dl>
            )}
          </section>
        ) : (
          <section className="popup-body">
            <div className="two-fields">
              <label>
                Appearance
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}>
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label>
                Analysis model
                <select
                  value={model}
                  onChange={(e) => {
                    const next = e.target.value
                    setModel(next)
                    setLlm(endpointUrl(host, modelPath(next)))
                  }}>
                  <option value="gemini">Gemini</option>
                  <option value="llama">Llama</option>
                </select>
              </label>
            </div>
            <button
              className="disclosure"
              aria-expanded={open}
              onClick={() => setOpen(!open)}>
              <Icon name="settings" size={15} />
              Connection settings
              <span className={open ? "turned" : ""}>
                <Icon name="chevron" size={14} />
              </span>
            </button>
            {open && (
              <Connections
                key={model}
                host={host}
                model={model}
                modelUrl={llm || endpointUrl(host, modelPath(model))}
                analyzerUrl={pii || endpointUrl(cloudHost, "/analyze")}
                close={() => setOpen(false)}
              />
            )}
          </section>
        )}
      </div>
      <footer className="popup-foot">
        {user && (
          <span className="popup-account" title={user.email}>
            {user.name || user.email}
          </span>
        )}
        <a
          className="btn primary"
          href={
            finding && page === "draft"
              ? "tabs/dashboard.html#incidents"
              : "tabs/dashboard.html"
          }
          target="_blank"
          rel="noreferrer">
          {!user
            ? "Sign in to workspace"
            : finding && page === "draft"
              ? "Review incidents"
              : "Open workspace"}
          <Icon name="arrow" size={15} />
        </a>
      </footer>
    </main>
  )
}
