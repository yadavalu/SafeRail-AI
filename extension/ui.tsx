import { useEffect, useState } from "react"

import { useStorage } from "@plasmohq/storage/hook"

export function useAppearance() {
  const [theme, setTheme] = useStorage("theme", "system")
  const [dark, setDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches
  )
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)")
    const update = () => setDark(media.matches)
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  return {
    theme,
    setTheme,
    applied: theme === "system" ? (dark ? "dark" : "light") : theme
  }
}

export function Brand() {
  return (
    <span className="brand">
      <span className="rail-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      SafeRail<span className="brand-ai">AI</span>
    </span>
  )
}

const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  activity: "M2 12h5l3-7 4 14 3-7h5",
  rules: "M5 3h12l3 3v15H5z M9 9h6 M9 13h7 M9 17h4",
  people:
    "M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4a4 4 0 0 1 0 7 M19 15a5 5 0 0 1 3 5",
  arrow: "M4 12h15 M13 6l6 6-6 6",
  chevron: "m9 5 7 7-7 7",
  logout: "M10 4H4v16h6 M10 12h11 M17 8l4 4-4 4",
  shield: "m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z M8.5 11.5l2.5 2.5 4.5-5",
  signal: "M4 19v-4 M9 19v-8 M14 19V7 M19 19V3",
  refresh:
    "M20 6v5h-5 M4 18v-5h5 M19 10a7.5 7.5 0 0 0-13-4 M5 14a7.5 7.5 0 0 0 13 4",
  settings: "M3 7h8m5 0h5 M3 17h3m5 0h10 M11 4v6h5V4z M6 14v6h5v-6z",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3",
  alert: "m12 3 10 18H2z M12 9v5 M12 17v.2",
  flag: "M5 21V4 M5 4c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  plus: "M12 5v14 M5 12h14",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5"
}

export function Icon({
  name,
  size = 18
}: {
  name: keyof typeof paths
  size?: number
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
