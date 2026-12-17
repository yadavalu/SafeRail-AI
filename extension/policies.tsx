import { useState } from "react"

import { Icon } from "./ui"

export type Rule = {
  id: string
  title: string
  rule: string
  scope?: string
  externalOnly?: boolean
  status?: string
}
type Employee = {
  email: string
  name?: string
  role?: string
  isAdmin?: boolean
}
export type Settings = {
  rules_list?: Rule[]
  employees?: Employee[]
  unsafe_domains?: string
  denied_entities?: string[]
  compliance_rules?: string
}
const entities = [
  "PERSON",
  "EMAIL_ADDRESS",
  "PHONE_NUMBER",
  "LOCATION",
  "IP_ADDRESS",
  "CREDIT_CARD",
  "CRYPTO",
  "US_SSN",
  "IBAN_CODE",
  "DATE_TIME",
  "NAME"
]

export function Directory({ employees }: { employees: Employee[] }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Employee directory</h2>
          <p>
            {employees.length} registered{" "}
            {employees.length === 1 ? "account" : "accounts"}
          </p>
        </div>
      </div>
      {employees.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Email</th>
                <th>Role</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((person) => (
                <tr key={person.email}>
                  <td>{person.name || "—"}</td>
                  <td>{person.email}</td>
                  <td>{person.role || "Employee"}</td>
                  <td>{person.isAdmin ? "Administrator" : "Employee"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <Icon name="people" />
          <strong>No employees listed</strong>
        </div>
      )}
    </section>
  )
}

function RuleEditor({
  initial,
  save,
  cancel,
  busy
}: {
  initial: Rule
  save: (rule: Rule, remove?: boolean) => void
  cancel: () => void
  busy: boolean
}) {
  const [rule, setRule] = useState(initial)
  const groups = Array.from(
    new Set([
      "all",
      "engineering",
      "finance",
      "administrative",
      rule.scope || "all"
    ])
  )
  return (
    <form
      className="panel form-panel stack"
      onSubmit={(e) => {
        e.preventDefault()
        save({ ...rule, title: rule.title.trim(), rule: rule.rule.trim() })
      }}>
      <h2>{initial.id ? "Edit rule" : "Create rule"}</h2>
      <label>
        Title
        <input
          required
          value={rule.title}
          onChange={(e) => setRule({ ...rule, title: e.target.value })}
        />
      </label>
      <label>
        Rule description
        <textarea
          required
          rows={4}
          value={rule.rule}
          onChange={(e) => setRule({ ...rule, rule: e.target.value })}
        />
      </label>
      <div className="two-fields">
        <label>
          Applies to
          <select
            value={rule.scope || "all"}
            onChange={(e) => setRule({ ...rule, scope: e.target.value })}>
            {groups.map((group) => (
              <option key={group} value={group}>
                {group === "all" ? "All groups" : group}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={rule.status || "active"}
            onChange={(e) => setRule({ ...rule, status: e.target.value })}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={!!rule.externalOnly}
          onChange={(e) => setRule({ ...rule, externalOnly: e.target.checked })}
        />
        External recipients only
      </label>
      <div className="action-row">
        <button
          className="btn primary"
          disabled={busy || !rule.title.trim() || !rule.rule.trim()}>
          Save rule
        </button>
        <button type="button" className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        {initial.id && (
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Delete this policy rule?")) save(rule, true)
            }}>
            Delete rule
          </button>
        )}
      </div>
    </form>
  )
}

export function Policies({
  data,
  onSave
}: {
  data: Settings
  onSave: (patch: Settings) => Promise<void>
}) {
  const [draft, setDraft] = useState<Rule | null>(null)
  const [domains, setDomains] = useState(data.unsafe_domains || "")
  const [ignored, setIgnored] = useState(data.denied_entities || [])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const rules = data.rules_list || []
  async function save(patch: Settings) {
    setBusy(true)
    setMessage("")
    setError("")
    try {
      await onSave(patch)
      setDraft(null)
      setMessage("Changes saved.")
    } catch (reason) {
      setError(reason.message || "Couldn’t save changes. Try again.")
    } finally {
      setBusy(false)
    }
  }
  function saveRule(rule: Rule, remove = false) {
    const next = remove
      ? rules.filter((r) => r.id !== rule.id)
      : rule.id
        ? rules.map((r) => (r.id === rule.id ? rule : r))
        : [...rules, { ...rule, id: crypto.randomUUID() }]
    save({ rules_list: next })
  }
  return (
    <div className="stack">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {draft ? (
        <RuleEditor
          initial={draft}
          busy={busy}
          save={saveRule}
          cancel={() => setDraft(null)}
        />
      ) : (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Compliance rules</h2>
                <p>Conditions used to evaluate a draft</p>
              </div>
              <button
                className="btn"
                onClick={() => {
                  setMessage("")
                  setDraft({
                    id: "",
                    title: "",
                    rule: "",
                    scope: "all",
                    status: "active"
                  })
                }}>
                <Icon name="plus" size={14} />
                Create rule
              </button>
            </div>
            {rules.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Rule</th>
                      <th>Scope</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((rule) => (
                      <tr key={rule.id}>
                        <td>{rule.title || rule.rule}</td>
                        <td>
                          {!rule.scope || rule.scope === "all"
                            ? "All groups"
                            : rule.scope}
                        </td>
                        <td>
                          {rule.status === "inactive" ? "Inactive" : "Active"}
                        </td>
                        <td>
                          <button
                            className="text-button"
                            aria-label={"Edit " + rule.title}
                            onClick={() => {
                              setMessage("")
                              setDraft(rule)
                            }}>
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <Icon name="rules" />
                <strong>No custom rules configured</strong>
              </div>
            )}
          </section>
          <form
            className="panel form-panel stack"
            onSubmit={(e) => {
              e.preventDefault()
              save({ unsafe_domains: domains, denied_entities: ignored })
            }}>
            <h2>Detection settings</h2>
            <label>
              Restricted domains
              <span className="muted">
                Enter one domain per line to flag drafts on those sites.
              </span>
              <textarea
                rows={5}
                value={domains}
                onChange={(e) => {
                  setDomains(e.target.value)
                  setMessage("")
                }}
                placeholder="example.com"
              />
            </label>
            <fieldset>
              <legend>Personal data exclusions</legend>
              <p className="muted">
                Selected types are excluded when Presidio analysis is enabled.
              </p>
              <div className="entity-grid">
                {Array.from(new Set([...entities, ...ignored])).map((type) => (
                  <label key={type} className="check">
                    <input
                      type="checkbox"
                      checked={ignored.includes(type)}
                      onChange={(e) => {
                        setIgnored(
                          e.target.checked
                            ? [...ignored, type]
                            : ignored.filter((item) => item !== type)
                        )
                        setMessage("")
                      }}
                    />
                    {type.replace(/_/g, " ").toLowerCase()}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <button className="btn primary" disabled={busy}>
                {busy ? "Saving…" : "Save settings"}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  )
}
