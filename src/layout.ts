export interface KeyPos { x: number; y: number; w: number; h: number; r: number; rx: number; ry: number; row?: number; col?: number; label?: string }
export interface Layout { keys: KeyPos[]; sensors: string[]; guessed: boolean }

export function parseLayout(json: string): Layout {
  const d = JSON.parse(json)
  const raw = (Object.values(d.layouts ?? {})[0] as any)?.layout
  if (!Array.isArray(raw)) throw new Error('키 배치 정보(layouts)가 없는 JSON입니다')
  return {
    keys: raw.map((k: any) => ({ x: k.x, y: k.y, w: k.w ?? 1, h: k.h ?? 1, r: k.r ?? 0, rx: k.rx ?? k.x, ry: k.ry ?? k.y, row: k.row, col: k.col, label: k.label })),
    sensors: (d.sensors ?? []).filter((s: any) => s.enabled !== false).map((s: any) => s.name ?? s.identifier),
    guessed: false,
  }
}

/** Without a layout file, follow the line breaks of the first layer. */
export function guessLayout(rows: number[]): Layout {
  const keys: KeyPos[] = []
  const max = Math.max(...rows)
  rows.forEach((n, y) => { for (let i = 0; i < n; i++) { const x = i + (max - n) / 2; keys.push({ x, y, w: 1, h: 1, r: 0, rx: x, ry: y }) } })
  return { keys, sensors: [], guessed: true }
}
