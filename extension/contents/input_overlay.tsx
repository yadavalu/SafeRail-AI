import localUnsafeDomainsText from "data-text:../assets/unsafe_domains.txt"
import styleText from "data-text:./input_overlay.css"
import type { PlasmoCSConfig } from "plasmo"
import { useEffect, useRef, useState } from "react"

import { sendToBackground } from "@plasmohq/messaging"

import { useAppearance } from "../ui"
import {
  checkDescription,
  checkTitle,
  idleCheck,
  useDraftPublisher,
  type DraftCheck
} from "../utils/draft-check"
import {
  clearDraftHighlight,
  findDraftExcerpt,
  highlightDraft
} from "../utils/draft-highlight"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"]
}

export const getStyle = () => {
  const style = document.createElement("style")
  style.textContent = styleText
  return style
}

// --- MAIN COMPONENT ---

const ResetIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
)

const MinimizeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round">
    <path d="M4 14h6v6" />
    <path d="M20 10h-6V4" />
    <path d="M14 10l7-7" />
    <path d="M10 14l-7 7" />
  </svg>
)

const ComplianceWidget = () => {
  const { applied: appliedTheme } = useAppearance()
  const [check, setCheck] = useState<DraftCheck>(idleCheck)
  useDraftPublisher(check)
  const { status } = check
  const loading = status === "checking"
  const [sessionVersion, setSessionVersion] = useState(0)
  const [unsafeDomains, setUnsafeDomains] = useState<string[]>([])

  const [isVisible, setIsVisible] = useState(false)
  const [isRewriting, setIsRewriting] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [isManuallyMinimized, setIsManuallyMinimized] = useState(false)
  const [snapCorner, setSnapCorner] = useState<"tl" | "tr" | "bl" | "br">("br")

  const lastElement = useRef<HTMLElement | null>(null)
  const widgetRef = useRef<HTMLDivElement>(null)
  const isRewritingRef = useRef(false)
  const isProgrammaticUpdateRef = useRef(false)

  const revision = useRef(0)
  useEffect(() => {
    const changed = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "sync" && changes.adminUser) {
        revision.current++
        setCheck(idleCheck)
        setSessionVersion((n) => n + 1)
      }
    }
    chrome.storage.onChanged.addListener(changed)
    return () => chrome.storage.onChanged.removeListener(changed)
  }, [])

  const [dragPos, setDragPos] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const hasDragged = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const dragInitialPos = useRef({ x: 0, y: 0 })

  const typingTimer = useRef<NodeJS.Timeout | null>(null)
  const lastAnalyzedText = useRef<string>("")

  const getSenderEmail = (): string => {
    try {
      const profileLink = document.querySelector(
        'a[href^="https://accounts.google.com/SignOutOptions"]'
      )
      if (profileLink) {
        const title = profileLink.getAttribute("title")
        const match = title?.match(/\(([^)]+)\)/)
        if (match?.[1]) return match[1].trim()
      }

      const accountDiv = document.querySelector(
        'div[aria-label^="Google Account:"]'
      )
      if (accountDiv) {
        const label = accountDiv.getAttribute("aria-label")
        const match = label?.match(/\(([^)]+)\)/)
        if (match?.[1]) return match[1].trim()
      }

      const gbEl = document.querySelector(".gb_d.gb_Qa.gb_h, .gb_b.gb_da")
      if (gbEl) {
        const label = gbEl.getAttribute("aria-label")
        const match = label?.match(/([^:\s\(\)]+@[^:\s\(\)]+\.[a-zA-Z]+)/)
        if (match) return match[0].trim()
      }

      const outlookUser = document.querySelector(
        '#O365_HeaderLeftRegion div[title*="@"]'
      )
      if (outlookUser) {
        const title = outlookUser.getAttribute("title")
        if (title && title.includes("@")) return title.trim()
      }
    } catch (e) {
      console.error("Error extracting sender email:", e)
    }
    return "sender@company.com"
  }

  const getRecipientEmails = (): string[] => {
    const emails: string[] = []
    try {
      // Gmail: Check for elements with attribute 'email'
      const gmailChips = document.querySelectorAll("span[email], div[email]")
      gmailChips.forEach((el) => {
        const email = el.getAttribute("email")
        if (email && email.includes("@")) {
          emails.push(email.trim().toLowerCase())
        }
      })

      // Gmail fallback: data-hovercard-id is often the email for hovercard
      const hovercardEls = document.querySelectorAll("[data-hovercard-id]")
      hovercardEls.forEach((el) => {
        const id = el.getAttribute("data-hovercard-id")
        if (id && id.includes("@")) {
          emails.push(id.trim().toLowerCase())
        }
      })

      // Outlook: Chips often have data-emailaddress or title containing email
      const outlookChips = document.querySelectorAll(
        '[data-emailaddress], [title*="@"]'
      )
      outlookChips.forEach((el) => {
        const email =
          el.getAttribute("data-emailaddress") || el.getAttribute("title")
        if (
          email &&
          email.includes("@") &&
          !email.includes("SignOut") &&
          !email.includes("Account")
        ) {
          const match =
            email.match(/<([^>]+)>/) ||
            email.match(/([^<>\s@]+@[^<>\s@]+\.[a-zA-Z]+)/)
          if (match) {
            emails.push(match[0].replace(/[<>]/g, "").trim().toLowerCase())
          }
        }
      })
    } catch (e) {
      console.error("Error extracting recipient emails:", e)
    }
    return [...new Set(emails)]
  }

  // Auto-expand on error/warn
  useEffect(() => {
    if (
      !isManuallyMinimized &&
      (status === "warn" || status === "clear_warn" || status === "error")
    ) {
      setIsExpanded(true)
    }
  }, [status, isManuallyMinimized])

  // Load Unsafe Domains from Firebase or Local
  useEffect(() => {
    const fetchDomains = async () => {
      try {
        const response = await sendToBackground({ name: "get-settings" })
        if (typeof response?.settings?.unsafe_domains === "string") {
          const domains = response.settings.unsafe_domains
            .split("\n")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
          setUnsafeDomains(domains)
          return
        }
      } catch (e) {
        console.error("Failed to fetch remote domains:", e)
      }
      setUnsafeDomains(
        localUnsafeDomainsText
          .split("\n")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      )
    }
    fetchDomains()
  }, [])

  const isCurrentSiteUnsafe = (): string | null => {
    const currentHost = window.location.hostname.toLowerCase()
    return unsafeDomains.find((d) => currentHost.includes(d)) || null
  }

  const getPlatformContext = (): string => {
    const host = window.location.hostname.toLowerCase()
    if (host.includes("mail.google.com")) return "Gmail"
    if (host.includes("outlook")) return "Outlook"
    if (host.includes("slack")) return "Slack"
    if (host.includes("teams")) return "Teams"
    if (host.includes("linkedin")) return "LinkedIn"
    return "General Web"
  }

  const isTextField = (element: HTMLElement | null): boolean => {
    if (
      !element ||
      element.closest('[aria-disabled="true"], [aria-readonly="true"]')
    )
      return false
    const autocomplete = element.getAttribute("autocomplete") || ""
    if (/(?:password|one-time-code|cc-)/i.test(autocomplete)) return false
    if (element instanceof HTMLInputElement) {
      return (
        !element.disabled &&
        !element.readOnly &&
        ["text", "search", "url", "email", "tel"].includes(element.type)
      )
    }
    if (element instanceof HTMLTextAreaElement)
      return !element.disabled && !element.readOnly
    return element.isContentEditable
  }

  const getTextFromElement = (element: HTMLElement): string => {
    if (element.tagName === "INPUT" || element.tagName === "TEXTAREA")
      return (element as HTMLInputElement).value || ""
    return element.innerText || ""
  }

  const setTextToElement = (element: HTMLElement, text: string) => {
    if (element.tagName === "INPUT" || element.tagName === "TEXTAREA") {
      ;(element as HTMLInputElement).value = text
    } else {
      element.innerText = text
    }
    // Dispatch input event so site knows it changed
    isProgrammaticUpdateRef.current = true
    element.dispatchEvent(new Event("input", { bubbles: true }))
    isProgrammaticUpdateRef.current = false
  }

  const checkCompliance = async (editor: HTMLElement, force = false) => {
    const text = getTextFromElement(editor)
    if (!text.trim() || (!force && text === lastAnalyzedText.current)) return
    clearDraftHighlight()
    const ticket = ++revision.current
    const current = () =>
      revision.current === ticket &&
      lastElement.current === editor &&
      getTextFromElement(editor) === text
    const unsafe = isCurrentSiteUnsafe()
    setCheck({ status: "checking" })
    setIsManuallyMinimized(false)
    try {
      const result = await sendToBackground({
        name: "check-text",
        body: {
          text,
          platform: getPlatformContext(),
          senderEmail: getSenderEmail(),
          recipientEmails: getRecipientEmails()
        }
      })
      if (!current()) {
        if (revision.current === ticket) setCheck(idleCheck)
        return
      }
      const status =
        unsafe || result.confidential ? "clear_warn" : result.status
      const finding = status === "warn" || status === "clear_warn"
      const excerpt = finding
        ? findDraftExcerpt(text, result.highlight)
        : undefined
      setCheck({
        status,
        confidential: !!result.confidential,
        explanation: [
          unsafe && `Drafting is restricted on ${unsafe}.`,
          result.explanation
        ]
          .filter(Boolean)
          .join("\n"),
        policy: finding
          ? [unsafe && "Restricted domain: " + unsafe, result.policy]
              .filter(Boolean)
              .join("\n")
          : undefined,
        excerpt:
          excerpt && excerpt.length > 240
            ? excerpt.slice(0, 237) + "…"
            : excerpt,
        checkedAt: status === "grey" ? undefined : Date.now()
      })
      if (status !== "error") lastAnalyzedText.current = text
      if (excerpt) highlightDraft(editor, excerpt, status === "clear_warn")
    } catch {
      if (current())
        setCheck({
          status: "error",
          checkedAt: Date.now(),
          explanation:
            "The check could not finish. Check your connection and try again."
        })
    }
  }

  const handleRewrite = async () => {
    const editor = lastElement.current
    if (!editor || isRewritingRef.current) return
    const text = getTextFromElement(editor)
    const ticket = ++revision.current
    setIsRewriting(true)
    setCheck({ status: "rewriting" })
    isRewritingRef.current = true
    try {
      const response = await sendToBackground({
        name: "rewrite-text",
        body: { text }
      })
      if (
        revision.current !== ticket ||
        editor !== lastElement.current ||
        getTextFromElement(editor) !== text
      )
        return
      if (!response.rewrittenText)
        throw new Error(response.error || "Try again.")
      setTextToElement(editor, response.rewrittenText)
      setIsExpanded(false)
      setIsManuallyMinimized(true)
      await checkCompliance(editor, true)
    } catch (reason) {
      if (ticket === revision.current) {
        setCheck({
          status: "error",
          checkedAt: Date.now(),
          explanation: "Couldn’t rewrite the draft. " + reason.message
        })
      }
    } finally {
      setIsRewriting(false)
      isRewritingRef.current = false
    }
  }

  const handleManualCheck = () => {
    if (lastElement.current) {
      if (typingTimer.current) clearTimeout(typingTimer.current)
      checkCompliance(lastElement.current, true)
    }
  }

  useEffect(() => {
    let focusTimer: ReturnType<typeof setTimeout>
    const reset = (next: DraftCheck | null = idleCheck) => {
      revision.current++
      if (typingTimer.current) clearTimeout(typingTimer.current)
      lastAnalyzedText.current = ""
      clearDraftHighlight()
      setCheck((previous) =>
        next
          ? previous.status === next.status && !previous.checkedAt
            ? previous
            : next
          : previous.checkedAt
            ? previous
            : idleCheck
      )
      setIsManuallyMinimized(false)
    }
    const handleInput = (event: Event) => {
      const editor = event.target as HTMLElement
      if (isProgrammaticUpdateRef.current || !isTextField(editor)) return
      const text = getTextFromElement(editor)
      reset(text.trim() ? { status: "editing" } : idleCheck)
      lastElement.current = editor
      setIsVisible(true)
      if (!text.trim()) {
        setIsExpanded(false)
        return
      }
      const delay = /[.!?]\s*$|\n$/.test(text) ? 550 : 1100
      typingTimer.current = setTimeout(() => checkCompliance(editor), delay)
    }
    const handleFocusChange = () => {
      clearTimeout(focusTimer)
      focusTimer = setTimeout(() => {
        const editor = document.activeElement as HTMLElement
        // Focus inside the extension is retargeted to its shadow host.
        const root = widgetRef.current?.getRootNode()
        if (root instanceof ShadowRoot && root.host === editor) return
        if (isTextField(editor)) {
          if (lastElement.current === editor) return
          reset()
          lastElement.current = editor
          setIsVisible(true)
          setIsExpanded(false)
          checkCompliance(editor)
        } else {
          reset(null)
          lastElement.current = null
          setIsVisible(false)
          setIsExpanded(false)
        }
      }, 0)
    }
    document.addEventListener("input", handleInput)
    document.addEventListener("focusin", handleFocusChange)
    document.addEventListener("focusout", handleFocusChange)
    handleFocusChange()
    return () => {
      revision.current++
      lastElement.current = null
      clearDraftHighlight()
      clearTimeout(focusTimer)
      if (typingTimer.current) clearTimeout(typingTimer.current)
      document.removeEventListener("input", handleInput)
      document.removeEventListener("focusin", handleFocusChange)
      document.removeEventListener("focusout", handleFocusChange)
    }
  }, [unsafeDomains, sessionVersion])

  // Drag & Snap logic
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const rect = widgetRef.current?.getBoundingClientRect()
    const startX = rect ? rect.left : 0
    const startY = rect ? rect.top : 0

    setIsDragging(true)
    hasDragged.current = false
    setDragPos({ x: startX, y: startY })
    dragStart.current = {
      x: e.clientX - startX,
      y: e.clientY - startY
    }
    dragInitialPos.current = { x: startX, y: startY }
  }

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return

      const newX = e.clientX - dragStart.current.x
      const newY = e.clientY - dragStart.current.y

      if (
        Math.abs(newX - dragInitialPos.current.x) > 5 ||
        Math.abs(newY - dragInitialPos.current.y) > 5
      ) {
        hasDragged.current = true
      }

      setDragPos({ x: newX, y: newY })
    }

    const handleMouseUp = () => {
      if (!isDragging) return
      setIsDragging(false)

      const w = window.innerWidth
      const h = window.innerHeight

      const rect = widgetRef.current?.getBoundingClientRect() || {
        width: 56,
        height: 56,
        left: dragPos.x,
        top: dragPos.y
      }
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2

      const snapPoints: {
        x: number
        y: number
        corner: "tl" | "tr" | "bl" | "br"
      }[] = [
        { x: 0, y: 0, corner: "tl" },
        { x: w, y: 0, corner: "tr" },
        { x: 0, y: h, corner: "bl" },
        { x: w, y: h, corner: "br" }
      ]

      let closest = snapPoints[0]
      let minDist = Infinity

      snapPoints.forEach((p) => {
        const dist = Math.sqrt((cx - p.x) ** 2 + (cy - p.y) ** 2)
        if (dist < minDist) {
          minDist = dist
          closest = p
        }
      })

      setSnapCorner(closest.corner)
    }

    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove)
      window.addEventListener("mouseup", handleMouseUp)
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [isDragging, isExpanded])

  if (!isVisible) return null

  const title = checkTitle(check)

  const handleMinimize = (e: React.MouseEvent) => {
    e.stopPropagation()
    setIsExpanded(false)
    setIsManuallyMinimized(true)
  }

  const getPositionStyles = (): React.CSSProperties => {
    const margin = 20
    if (isDragging) {
      return {
        left: `${dragPos.x}px`,
        top: `${dragPos.y}px`,
        right: "auto",
        bottom: "auto",
        transition: "none"
      }
    }

    const styles: React.CSSProperties = {}

    if (snapCorner === "tl") {
      styles.left = `${margin}px`
      styles.top = `${margin}px`
      styles.right = "auto"
      styles.bottom = "auto"
    } else if (snapCorner === "tr") {
      styles.right = `${margin}px`
      styles.top = `${margin}px`
      styles.left = "auto"
      styles.bottom = "auto"
    } else if (snapCorner === "bl") {
      styles.left = `${margin}px`
      styles.bottom = `${margin}px`
      styles.right = "auto"
      styles.top = "auto"
    } else if (snapCorner === "br") {
      styles.right = `${margin}px`
      styles.bottom = `${margin}px`
      styles.left = "auto"
      styles.top = "auto"
    }

    return styles
  }

  return (
    <div
      ref={widgetRef}
      className={`compliance-widget theme-${appliedTheme} ${status} ${loading ? "checking" : ""} ${isExpanded ? "expanded" : "collapsed"}`}
      style={getPositionStyles()}
      onMouseDown={handleMouseDown}>
      <div className="widget-header">
        <button
          className="status-toggle"
          type="button"
          aria-expanded={isExpanded}
          aria-label={`SafeRail: ${title}. ${isExpanded ? "Minimize" : "Expand"} details`}
          onClick={(e) => {
            if (e.detail === 0 || !hasDragged.current) {
              setIsExpanded(!isExpanded)
              setIsManuallyMinimized(isExpanded)
            }
          }}>
          <span className="widget-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="widget-heading">
            <strong>SafeRail</strong>
            <span role="status">{title}</span>
          </span>
        </button>
        {isExpanded && (
          <div className="widget-tools">
            <button
              title="Check draft again"
              aria-label="Check draft again"
              disabled={loading || isRewriting}
              onMouseDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              onClick={handleManualCheck}>
              <ResetIcon />
            </button>
            <button
              title="Minimize"
              aria-label="Minimize"
              onMouseDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              onClick={handleMinimize}>
              <MinimizeIcon />
            </button>
          </div>
        )}
      </div>
      <div className="widget-reveal" aria-hidden={!isExpanded}>
        <div>
          <div
            className="widget-detail"
            onMouseDown={(e) => e.stopPropagation()}>
            <p>{checkDescription(check)}</p>
            {(status === "warn" || status === "clear_warn") && (
              <>
                <div className="widget-policy">
                  <small>
                    {status === "warn" ? "Policy flagged" : "Policy violated"}
                  </small>
                  <strong>{check.policy || "Policy name unavailable"}</strong>
                </div>
                <button
                  className="rewrite"
                  tabIndex={isExpanded ? 0 : -1}
                  disabled={isRewriting}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleRewrite}>
                  Rewrite draft
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ComplianceWidget
