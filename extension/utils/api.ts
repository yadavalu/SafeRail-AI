import { Storage } from "@plasmohq/storage"

export const activityChannel = "saferail-analytics-updated"

const storage = new Storage()
export const defaultHost = "http://localhost:3000"
export const cloudHost = "https://llm.saferail.io"

export function endpointUrl(host: string, path: string) {
  let base = host.trim().replace(/\/+$/, "")
  if (/^https?:\/\/(localhost|127\.0\.0\.1)$/.test(base)) base += ":3000"
  return base + (path.startsWith("/") ? path : "/" + path)
}

export async function getBackendUrl(path: string) {
  return endpointUrl(
    (await storage.get<string>("baseHost")) || defaultHost,
    path
  )
}
