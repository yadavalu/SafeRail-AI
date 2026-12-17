// Paint findings without changing the editable DOM, caret, or undo history.
const warning = "saferail-policy-warning"
const violation = "saferail-policy-violation"
type Registry = {
  set(key: string, value: unknown): void
  delete(key: string): void
}
const registry = (CSS as typeof CSS & { highlights?: Registry }).highlights
const HighlightRange = (
  globalThis as typeof globalThis & {
    Highlight?: new (...ranges: Range[]) => unknown
  }
).Highlight
let stylesheet: HTMLStyleElement | undefined

export function clearDraftHighlight() {
  registry?.delete(warning)
  registry?.delete(violation)
}

function excerptPattern(excerpt: string) {
  const escape = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, (character) => "\\" + character)
  const pattern = Array.from(excerpt.normalize("NFC"), (char) => {
    if (/\s/.test(char)) return "\\s"
    const decomposed = char.normalize("NFD")
    return decomposed === char
      ? escape(char)
      : "(?:" + escape(char) + "|" + escape(decomposed) + ")"
  }).join("")
  return new RegExp(pattern, "giu")
}

export function findDraftExcerpt(text: string, candidate: unknown) {
  if (typeof candidate !== "string" || !candidate.trim()) return undefined
  return excerptPattern(candidate).exec(text)?.[0]
}

export function highlightDraft(
  editor: HTMLElement,
  excerpt: string,
  severe: boolean
) {
  if (
    !registry ||
    !HighlightRange ||
    !excerpt.trim() ||
    !editor.isContentEditable
  )
    return
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
  const nodes: { text: Text; start: number; end: number }[] = []
  let content = ""
  for (
    let text = walker.nextNode() as Text;
    text;
    text = walker.nextNode() as Text
  ) {
    if (!text.length) continue
    const start = content.length
    content += text.data
    nodes.push({ text, start, end: content.length })
  }
  const ranges: Range[] = []
  let index = 0
  for (const match of content.matchAll(excerptPattern(excerpt))) {
    const start = match.index
    const end = start + match[0].length
    while (nodes[index].end <= start) index++
    const first = nodes[index]
    while (nodes[index].end < end) index++
    const range = document.createRange()
    range.setStart(first.text, start - first.start)
    range.setEnd(nodes[index].text, end - nodes[index].start)
    ranges.push(range)
  }
  if (!ranges.length) return
  if (!stylesheet?.isConnected) {
    stylesheet = document.createElement("style")
    stylesheet.textContent =
      "::highlight(" +
      warning +
      "){text-decoration:underline wavy #af781a;background-color:#f6bf422e}::highlight(" +
      violation +
      "){text-decoration:underline wavy #c45049;background-color:#e35a5929}"
    document.documentElement.append(stylesheet)
  }
  registry.set(severe ? violation : warning, new HighlightRange(...ranges))
}
