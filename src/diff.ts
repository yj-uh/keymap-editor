export interface DiffLine { t: ' ' | '+' | '-' | '…'; s: string }
/** Line diff with two lines of context. Common ends are trimmed first, so the table stays small. */
export function diff(a: string, b: string): DiffLine[] {
  const x = a.split('\n'), y = b.split('\n')
  let s = 0, ex = x.length, ey = y.length
  while (s < ex && s < ey && x[s] === y[s]) s++
  while (ex > s && ey > s && x[ex - 1] === y[ey - 1]) { ex--; ey-- }
  const p = x.slice(s, ex), q = y.slice(s, ey)
  const L = Array.from({ length: p.length + 1 }, () => new Uint16Array(q.length + 1))
  for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) L[i][j] = p[i] === q[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: DiffLine[] = x.slice(0, s).map(v => ({ t: ' ', s: v }))
  let i = 0, j = 0
  while (i < p.length || j < q.length) {
    if (i < p.length && j < q.length && p[i] === q[j]) { out.push({ t: ' ', s: p[i++] }); j++ }
    else if (i < p.length && (j >= q.length || L[i + 1][j] >= L[i][j + 1])) out.push({ t: '-', s: p[i++] })
    else out.push({ t: '+', s: q[j++] })
  }
  out.push(...x.slice(ex).map(v => ({ t: ' ' as const, s: v })))
  const keep = out.map((_, k) => out.slice(Math.max(0, k - 2), k + 3).some(d => d.t !== ' '))
  return out.flatMap((d, k) => keep[k] ? [d] : keep[k - 1] || k === 0 ? [{ t: '…' as const, s: '' }] : [])
}
