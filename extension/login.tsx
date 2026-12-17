import { useState } from "react"

import { Brand, Icon } from "./ui"
import { getBackendUrl } from "./utils/api"

export type Account = {
  email: string
  token: string
  isAdmin?: boolean
  role?: string
  name?: string
}

function SignalDiagram() {
  return (
    <svg
      className="signal-diagram"
      viewBox="0 0 540 240"
      fill="none"
      aria-hidden="true">
      <defs>
        <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#80998c" opacity=".37" />
        </pattern>
      </defs>
      <rect width="540" height="240" fill="url(#grid)" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d={`M-12 ${22 + i * 12} H95 Q120 ${22 + i * 12} 142 ${42 + i * 12} L205 ${99 + i * 12} Q226 ${119 + i * 12} 251 ${119 + i * 12} H330 Q350 ${119 + i * 12} 371 ${98 + i * 12} L437 ${32 + i * 12} Q457 ${12 + i * 12} 479 ${12 + i * 12} H552`}
          stroke={i === 4 ? "#b9ed94" : "#547367"}
          strokeWidth={i === 4 ? 3 : 1.4}
        />
      ))}
      <circle
        cx="288"
        cy="167"
        r="7"
        stroke="#b9ed94"
        strokeWidth="2"
        fill="#192d27"
      />
      <circle cx="288" cy="167" r="2" fill="#b9ed94" />
    </svg>
  )
}

export function Login({
  onLogin
}: {
  onLogin: (account: Account) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    setBusy(true)
    setError("")
    try {
      const res = await fetch(await getBackendUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(fields.get("email")).trim(),
          password: fields.get("password")
        })
      })
      const data = await res.json()
      if (!res.ok || !data.idToken)
        throw new Error(
          data.error || "Check your email and password and try again."
        )
      await onLogin({
        ...data.user,
        email: data.email || data.user?.email,
        token: data.idToken
      })
    } catch (reason) {
      setError(
        reason instanceof TypeError || reason instanceof SyntaxError
          ? "Couldn’t reach the workspace. Check your connection settings in the extension."
          : reason.message
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <section className="login-cover">
        <Brand />
        <div className="cover-center">
          <span className="cover-mode">
            <i />
            Real-time detection
          </span>
          <h2>
            Compliance
            <br />
            workspace
          </h2>
          <SignalDiagram />
        </div>
      </section>
      <section className="login-form">
        <form className="stack" onSubmit={submit}>
          <div className="login-title">
            <h1>Sign in</h1>
            <p>Use your work account to review compliance activity.</p>
          </div>
          <label>
            Work email
            <input
              autoComplete="username"
              type="email"
              name="email"
              required
              placeholder="you@company.com"
            />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              type="password"
              name="password"
              required
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <Icon name="arrow" size={16} />
          </button>
        </form>
      </section>
    </main>
  )
}
