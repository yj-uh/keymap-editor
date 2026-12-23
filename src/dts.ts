// Keymap files are edited as text spans, never regenerated from a model,
// so anything this parser does not understand survives untouched.

export interface Prop { name: string; start: number; end: number; vStart: number; vEnd: number; value: string }
export interface Node { name: string; labels: string[]; start: number; end: number; bodyStart: number; bodyEnd: number; props: Prop[]; children: Node[] }
export interface Cell { text: string; start: number; end: number }
export interface Edit { start: number; end: number; text: string }

const DIRECTIVE = /#[ \t]*(include|define|undef|if|ifdef|ifndef|elif|else|endif|pragma|error|warning)\b/y

export class DtsError extends Error {
  constructor(message: string, public pos: number, text: string) {
    super(`${text.slice(0, pos).split('\n').length}번째 줄: ${message}`)
  }
}

/** If a comment, string or directive starts at i, return where it ends; otherwise i. */
function skipTrivia(t: string, i: number): number {
  if (t.startsWith('//', i)) { const e = t.indexOf('\n', i); return e < 0 ? t.length : e }
  if (t.startsWith('/*', i)) {
    const e = t.indexOf('*/', i + 2)
    if (e < 0) throw new DtsError('주석이 닫히지 않았습니다', i, t)
    return e + 2
  }
  if (t[i] === '#') {
    DIRECTIVE.lastIndex = i
    if (DIRECTIVE.test(t) && /^[ \t]*$/.test(t.slice(t.lastIndexOf('\n', i - 1) + 1, i))) {
      let e = i
      do { e = t.indexOf('\n', e + 1); if (e < 0) return t.length } while (t[e - 1] === '\\')
      return e
    }
  }
  return i
}

function skipString(t: string, i: number): number {
  let e = i + 1
  while (e < t.length && t[e] !== '"') e += t[e] === '\\' ? 2 : 1
  if (e >= t.length) throw new DtsError('따옴표가 닫히지 않았습니다', i, t)
  return e + 1
}

export function parse(t: string): Node {
  const root: Node = { name: '', labels: [], start: 0, end: t.length, bodyStart: 0, bodyEnd: t.length, props: [], children: [] }
  const end = body(root, 0, true)
  root.end = root.bodyEnd = end
  return root

  function body(node: Node, i: number, top: boolean): number {
    for (;;) {
      while (i < t.length) {
        const j = skipTrivia(t, i)
        if (j > i) i = j
        else if (/[\s;]/.test(t[i])) i++
        else break
      }
      if (i >= t.length) { if (top) return i; throw new DtsError('중괄호 { 가 닫히지 않았습니다', node.start, t) }
      if (t[i] === '}') { if (top) throw new DtsError('짝이 없는 } 가 있습니다', i, t); return i }
      const start = i
      let eq = -1
      for (;;) {
        if (i >= t.length) throw new DtsError('세미콜론(;)이 빠졌습니다', start, t)
        const j = skipTrivia(t, i)
        if (j > i) { i = j; continue }
        const c = t[i]
        if (c === '"') { i = skipString(t, i); continue }
        if (c === ';' || c === '{' || c === '}') break
        if (c === '=' && eq >= 0 && /^=\s*[<"[&]/.test(t.slice(i, i + 40))) throw new DtsError('이 줄 앞에 세미콜론(;)이 빠졌습니다', i, t)
        if (c === '=' && eq < 0) eq = i
        i++
      }
      if (t[i] === '}') throw new DtsError('세미콜론(;)이 빠졌습니다', start, t)
      if (t[i] === ';') {
        const vStart = eq < 0 ? i : eq + 1
        node.props.push({ name: t.slice(start, eq < 0 ? i : eq).trim(), start, end: i + 1, vStart, vEnd: i, value: t.slice(vStart, i).trim() })
        i++
        continue
      }
      const parts = t.slice(start, i).trim().split(':').map(s => s.trim())
      const child: Node = { name: parts.pop()!, labels: parts, start, end: i, bodyStart: i + 1, bodyEnd: i, props: [], children: [] }
      i = body(child, i + 1, false)
      child.bodyEnd = i++
      const semi = /^\s*;/.exec(t.slice(i, i + 200))
      if (semi) i += semi[0].length
      child.end = i
      node.children.push(child)
    }
  }
}

/** Whitespace-separated cells inside every < > of a value, with positions in the whole text. */
export function cells(t: string, p: Prop): Cell[] {
  const out: Cell[] = []
  let i = p.vStart, inside = false
  while (i < p.vEnd) {
    const j = skipTrivia(t, i)
    if (j > i) { i = j; continue }
    const c = t[i]
    if (c === '"') { i = skipString(t, i); continue }
    if (!inside) { if (c === '<') inside = true; i++; continue }
    if (c === '>') { inside = false; i++; continue }
    if (/\s/.test(c)) { i++; continue }
    const start = i
    let depth = 0
    while (i < p.vEnd && (depth > 0 || !/[\s>]/.test(t[i]))) {
      if (t[i] === '(') depth++
      if (t[i] === ')') depth--
      i++
    }
    out.push({ text: t.slice(start, i), start, end: i })
  }
  return out
}

export function applyEdits(t: string, edits: Edit[]): string {
  return [...edits].sort((a, b) => b.start - a.start).reduce((s, e) => s.slice(0, e.start) + e.text + s.slice(e.end), t)
}

export const prop = (n: Node, name: string) => n.props.find(p => p.name === name)
export const str = (n: Node, name: string) => /^"((?:[^"\\]|\\.)*)"/.exec(prop(n, name)?.value ?? '')?.[1]
export const num = (n: Node, name: string) => { const m = /^<\s*\(?(-?\d+)\)?\s*>$/.exec(prop(n, name)?.value ?? ''); return m ? +m[1] : undefined }
export function walk(n: Node, f: (n: Node) => void) { f(n); n.children.forEach(c => walk(c, f)) }
export const indentAt = (t: string, pos: number) => /^[ \t]*/.exec(t.slice(t.lastIndexOf('\n', pos - 1) + 1))![0]

export function setProp(t: string, n: Node, name: string, value: string | null): string {
  const p = prop(n, name)
  if (value === null) {
    if (!p) return t
    const ls = t.lastIndexOf('\n', p.start - 1)
    const alone = ls >= 0 && !t.slice(ls, p.start).trim()
    return t.slice(0, alone ? ls : p.start) + t.slice(p.end)
  }
  if (p) return t.slice(0, p.vStart) + ' ' + value + t.slice(p.vEnd)
  const last = n.props.at(-1)
  const indent = last ? indentAt(t, last.start) : indentAt(t, n.start) + '    '
  const at = last ? last.end : n.bodyStart
  return t.slice(0, at) + `\n${indent}${name} = ${value};` + (last || t[at] === '\n' ? '' : '\n' + indentAt(t, n.start)) + t.slice(at)
}

export function addChild(t: string, n: Node, make: (indent: string) => string): string {
  const last = n.children.at(-1) ?? n.props.at(-1)
  const indent = last ? indentAt(t, last.start) : indentAt(t, n.start) + '    '
  const at = last ? last.end : n.bodyStart
  const tail = last || /^\s*\n/.test(t.slice(at)) ? '' : '\n' + indentAt(t, n.start)
  return t.slice(0, at) + (last ? '\n\n' : '\n') + make(indent) + tail + t.slice(at)
}

export function removeNode(t: string, n: Node): string {
  let s = n.start
  while (s > 0 && /[ \t]/.test(t[s - 1])) s--
  while (s > 0 && t[s - 1] === '\n' && /^[ \t]*$/.test(t.slice(t.lastIndexOf('\n', s - 2) + 1, s - 1))) s = t.lastIndexOf('\n', s - 2) + 1
  if (t[s - 1] === '\n') s--
  return t.slice(0, s) + t.slice(n.end)
}
