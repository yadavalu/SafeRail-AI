import { useEffect, useRef, useState } from "react"

export type CheckState =
  | "grey"
  | "editing"
  | "checking"
  | "rewriting"
  | "green"
  | "warn"
  | "clear_warn"
  | "error"
export type DraftCheck = {
  status: CheckState
  explanation?: string
  policy?: string
  excerpt?: string
  checkedAt?: number
  confidential?: boolean
}
export const idleCheck: DraftCheck = { status: "grey" }
const portName = "saferail-current-draft"

export function checkTitle(check: DraftCheck) {
  const titles: Record<CheckState, string> = {
    grey: "Waiting for a draft",
    editing: "Draft changed",
    checking: "Checking draft…",
    rewriting: "Rewriting draft…",
    green: "No issues found",
    warn: "Policy warning",
    clear_warn: check.confidential
      ? "Sensitive data detected"
      : "Policy violation",
    error: "Check unavailable"
  }
  return titles[check.status]
}

export function checkDescription(check: DraftCheck) {
  if (check.explanation?.trim()) return check.explanation
  switch (check.status) {
    case "grey":
      return "Start writing in an editable field to check your draft."
    case "editing":
      return "The next check starts when you pause typing."
    case "checking":
      return "Comparing this draft with your workspace policies."
    case "rewriting":
      return "Preparing a revision for this draft."
    case "green":
      return "The latest check found no policy issues."
    case "error":
      return "Try the check again from the writing assistant."
    default:
      return "Review the finding before sending this draft."
  }
}

// Only the open popup subscribes. Results disappear when the document unloads.
export function useDraftPublisher(check: DraftCheck) {
  const latest = useRef(check)
  const subscribers = useRef(new Set<chrome.runtime.Port>())
  useEffect(() => {
    latest.current = check
    for (const port of subscribers.current) {
      try {
        port.postMessage({ host: location.hostname, check })
      } catch {
        subscribers.current.delete(port)
      }
    }
  }, [check])
  useEffect(() => {
    function subscribe(port: chrome.runtime.Port) {
      if (port.name !== portName || port.sender?.id !== chrome.runtime.id)
        return
      subscribers.current.add(port)
      port.onDisconnect.addListener(() => subscribers.current.delete(port))
      port.postMessage({ host: location.hostname, check: latest.current })
    }
    chrome.runtime.onConnect.addListener(subscribe)
    return () => {
      chrome.runtime.onConnect.removeListener(subscribe)
      for (const port of subscribers.current) port.disconnect()
      subscribers.current.clear()
    }
  }, [])
}

type TabView =
  | { state: "connecting" | "unavailable" }
  | { state: "ready"; host: string; check: DraftCheck }
export function useActiveDraft() {
  const [view, setView] = useState<TabView>({ state: "connecting" })
  useEffect(() => {
    let port: chrome.runtime.Port | undefined
    let currentId: number | undefined
    let timer: ReturnType<typeof setTimeout>
    let generation = 0

    function disconnect() {
      generation++
      clearTimeout(timer)
      port?.disconnect()
      port = undefined
    }
    function connect(id?: number, attempt = 0) {
      disconnect()
      currentId = id
      if (id == null) {
        setView({ state: "unavailable" })
        return
      }
      setView({ state: "connecting" })
      const current = generation
      // The tab can finish loading a moment before its content script subscribes.
      function retry() {
        if (current !== generation) return
        disconnect()
        if (attempt < 3)
          timer = setTimeout(
            () => connect(id, attempt + 1),
            150 * (attempt + 1)
          )
        else setView({ state: "unavailable" })
      }
      try {
        port = chrome.tabs.connect(id, { name: portName, frameId: 0 })
        timer = setTimeout(retry, 750)
        port.onMessage.addListener(({ host, check }) => {
          if (current !== generation) return
          clearTimeout(timer)
          setView({ state: "ready", host, check })
        })
        port.onDisconnect.addListener(() => {
          void chrome.runtime.lastError
          retry()
        })
      } catch {
        retry()
      }
    }
    function selectActive() {
      disconnect()
      const current = generation
      currentId = undefined
      setView({ state: "connecting" })
      chrome.tabs
        .query({ active: true, currentWindow: true })
        .then(([tab]) => {
          if (generation === current) connect(tab?.id)
        })
        .catch(() => {
          if (generation === current) connect()
        })
    }
    function updated(id: number, change: chrome.tabs.TabChangeInfo) {
      if (id !== currentId) return
      if (change.status === "loading") {
        disconnect()
        setView({ state: "connecting" })
      } else if (change.status === "complete") connect(id)
    }
    chrome.tabs.onActivated.addListener(selectActive)
    chrome.tabs.onUpdated.addListener(updated)
    selectActive()
    return () => {
      disconnect()
      chrome.tabs.onActivated.removeListener(selectActive)
      chrome.tabs.onUpdated.removeListener(updated)
    }
  }, [])
  return view
}
