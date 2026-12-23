import { BUILTIN, MACRO_CONTROLS, type ParamType, type Spec } from './behaviors'
import { addChild, applyEdits, cells, indentAt, num, parse, prop, removeNode, setProp, str, walk, type Edit, type Node, type Prop } from './dts'
import { findCode, splitMods } from './keycodes'
import { guessLayout, type Layout } from './layout'

export interface Binding { name: string; params: string[]; text: string; start: number; end: number }
export interface Layer { node: Node; name: string; keys: Binding[]; sensors: Binding[] }
export interface Combo { node: Node; name: string; positions: number[]; binding?: Binding; layers: number[]; timeout?: number }
export type Kind = 'tap-dance' | 'hold-tap' | 'macro' | 'mod-morph' | 'sensor-rotate' | 'other'
export interface Behavior { node: Node; ref: string; title: string; kind: Kind; bindings: Binding[]; compatible: string }
export interface Model { text: string; root: Node; layers: Layer[]; combos: Combo[]; behaviors: Behavior[]; specs: Map<string, Spec>; defines: Set<string>; keymapNode?: Node }

export function bindingsOf(t: string, p?: Prop): Binding[] {
  if (!p) return []
  const out: Binding[] = []
  for (const c of cells(t, p)) {
    if (c.text.startsWith('&')) out.push({ name: c.text, params: [], text: c.text, start: c.start, end: c.end })
    else if (out.length) { const b = out.at(-1)!; b.params.push(c.text); b.end = c.end; b.text = [b.name, ...b.params].join(' ') }
  }
  return out
}

/** "2" and "(2)" both name layer 2; a #define stays unresolved. */
export const layerNum = (s: string) => { const m = /^\(*\s*(\d+)\s*\)*$/.exec(s); return m ? +m[1] : undefined }

const KINDS: [string, Kind][] = [['tap-dance', 'tap-dance'], ['hold-tap', 'hold-tap'], ['macro', 'macro'], ['mod-morph', 'mod-morph'], ['sensor-rotate', 'sensor-rotate']]

export function build(text: string): Model {
  const root = parse(text)
  const m: Model = { text, root, layers: [], combos: [], behaviors: [], specs: new Map([...BUILTIN, ...MACRO_CONTROLS].map(s => [s.name, s])), defines: new Set([...text.matchAll(/^[ \t]*#[ \t]*define[ \t]+(\w+)/gm)].map(x => x[1])) }
  walk(root, n => {
    const compatible = str(n, 'compatible')
    if (compatible === 'zmk,keymap') {
      m.keymapNode = n
      m.layers = n.children.filter(c => prop(c, 'bindings')).map(c => ({ node: c, name: str(c, 'display-name') ?? str(c, 'label') ?? c.name, keys: bindingsOf(text, prop(c, 'bindings')), sensors: bindingsOf(text, prop(c, 'sensor-bindings')) }))
    } else if (compatible === 'zmk,combos') {
      m.combos = n.children.map(c => ({ node: c, name: c.name, positions: ints(text, prop(c, 'key-positions')), binding: bindingsOf(text, prop(c, 'bindings'))[0], layers: ints(text, prop(c, 'layers')), timeout: num(c, 'timeout-ms') }))
    } else if (compatible?.startsWith('zmk,behavior-')) {
      const kind = KINDS.find(k => compatible.includes(k[0]))?.[1] ?? 'other'
      const ref = '&' + (n.labels[0] ?? n.name)
      m.behaviors.push({ node: n, ref, title: str(n, 'display-name') ?? str(n, 'label') ?? n.name, kind, compatible, bindings: bindingsOf(text, prop(n, 'bindings')) })
    }
  })
  for (const b of m.behaviors) m.specs.set(b.ref, { name: b.ref, title: b.title, group: b.kind === 'sensor-rotate' ? '노브' : '내 동작', params: [], custom: true, sensor: b.kind === 'sensor-rotate' })
  // Second pass: a hold-tap takes one parameter for each behavior it wraps.
  for (const b of m.behaviors) {
    const count = num(b.node, '#binding-cells') ?? num(b.node, '#sensor-binding-cells') ?? 0
    const s = m.specs.get(b.ref)!
    if (b.kind === 'hold-tap') {
      s.params = Array.from({ length: count }, (_, i) => m.specs.get(b.bindings[i]?.name)?.params[0] ?? 'raw')
      s.paramNames = ['누르고 있을 때', '짧게 누를 때']
    } else s.params = Array<ParamType>(count).fill(b.kind === 'macro' || b.kind === 'sensor-rotate' ? 'code' : 'raw')
    if (b.kind === 'sensor-rotate' && count === 2) s.paramNames = ['시계 방향', '반시계 방향']
  }
  return m
}
const ints = (t: string, p?: Prop) => (p ? cells(t, p).map(c => layerNum(c.text) ?? NaN) : [])

/* ---------- layout ---------- */

export function layoutFromText(m: Model): Layout {
  const keys = m.layers[0]?.keys ?? []
  const rows: number[] = []
  keys.forEach((k, i) => { if (!i || m.text.slice(keys[i - 1].end, k.start).includes('\n')) rows.push(1); else rows[rows.length - 1]++ })
  return guessLayout(rows.length ? rows : [0])
}

export function renderTable(texts: string[], layout: Layout): string | null {
  if (layout.keys.length !== texts.length || layout.keys.some(k => k.row === undefined || k.col === undefined)) return null
  const cols = Math.max(...layout.keys.map(k => k.col!)) + 1, rows = Math.max(...layout.keys.map(k => k.row!)) + 1
  const grid = Array.from({ length: rows }, () => Array<string>(cols).fill(''))
  layout.keys.forEach((k, i) => { grid[k.row!][k.col!] = texts[i] })
  const width = Array.from({ length: cols }, (_, c) => Math.max(...grid.map(r => r[c].length)))
  return grid.map(r => r.map((s, c) => s.padEnd(width[c])).join('  ').trimEnd()).join('\n')
}

/* ---------- edits: every one takes the current model and returns new text ---------- */

export function replaceBinding(m: Model, b: Binding, next: string): string {
  return withInclude(m, next, applyEdits(m.text, [{ start: b.start, end: b.end, text: next }]))
}

export function setKey(m: Model, layer: number, key: number, next: string, layout: Layout): string {
  const L = m.layers[layer], b = L.keys[key]
  if (b.text === next) return m.text
  const first = m.text.lastIndexOf('\n', L.keys[0].start - 1) + 1, last = L.keys.at(-1)!.end
  const texts = L.keys.map(k => k.text)
  const norm = (s: string) => s.split('\n').map(l => l.trimEnd()).join('\n')
  // Realign the table only if it already was that exact table; a hand-made arrangement keeps its shape.
  if (renderTable(texts, layout) === norm(m.text.slice(first, last))) {
    texts[key] = next
    return withInclude(m, next, m.text.slice(0, first) + renderTable(texts, layout) + m.text.slice(last))
  }
  let end = b.end, pad = ''
  const gap = /^ */.exec(m.text.slice(b.end))![0].length
  const delta = next.length - (b.end - b.start)
  if (gap && !/[\n\r]/.test(m.text[b.end + gap] ?? '\n')) { end += gap; pad = ' '.repeat(Math.max(Math.min(2, gap), gap - delta)) }
  return withInclude(m, next, m.text.slice(0, b.start) + next + pad + m.text.slice(end))
}

function withInclude(m: Model, binding: string, text: string): string {
  const inc = m.specs.get(binding.split(' ')[0])?.include
  if (!inc) return text
  const file = /<.*>/.exec(inc)![0]
  if (text.includes(file) || (file.includes('pointing') && text.includes('<dt-bindings/zmk/mouse.h>'))) return text
  const all = [...text.matchAll(/^[ \t]*#[ \t]*include.*$/gm)], at = all.length ? all.at(-1)!.index! + all.at(-1)![0].length : 0
  return at ? text.slice(0, at) + '\n' + inc + text.slice(at) : inc + '\n' + text
}

/* layers */

export interface LayerRef { where: string; layer: number; edit: (n: number) => Edit; inLayer?: number }

export function layerRefs(m: Model): { refs: LayerRef[]; symbolic: string[] } {
  const refs: LayerRef[] = [], symbolic: string[] = []
  const add = (where: string, c: { text: string; start: number; end: number }, inLayer?: number) => {
    const n = layerNum(c.text)
    if (n === undefined) { if (!/^-/.test(c.text)) symbolic.push(c.text) } else refs.push({ where, layer: n, inLayer, edit: k => ({ start: c.start, end: c.end, text: String(k) }) })
  }
  walk(m.root, n => {
    const inLayer = m.layers.findIndex(l => l.node === n)
    const where = inLayer >= 0 ? `레이어 "${m.layers[inLayer].name}"` : n.name.replace(/^&/, '')
    for (const p of n.props) {
      if (['layers', 'if-layers', 'then-layer'].includes(p.name)) cells(m.text, p).forEach(c => add(where, c))
      if (!['bindings', 'sensor-bindings', 'input-processors'].includes(p.name)) continue
      let name = '', i = 0
      for (const c of cells(m.text, p)) {
        if (c.text.startsWith('&')) { name = c.text; i = 0; continue }
        const type = name === '&zip_temp_layer' && i === 0 ? 'layer' : m.specs.get(name)?.params[i]
        if (type === 'layer') add(where, c, inLayer >= 0 ? inLayer : undefined)
        i++
      }
    }
  })
  return { refs, symbolic }
}

export function addLayer(m: Model, name: string, copyFrom?: number): string {
  if (!m.keymapNode || !m.layers.length) return m.text
  const src = m.layers[copyFrom ?? 0], t = m.text
  let id = 'layer_' + m.layers.length
  while (m.layers.some(l => l.node.name === id)) id += '_'
  // Cloning an existing layer keeps the file's own indentation and key arrangement.
  const p = prop(src.node, 'bindings')!
  let value = t.slice(p.vStart, p.vEnd)
  if (copyFrom === undefined) value = applyEdits(t.slice(0, p.vEnd), src.keys.map(k => ({ start: k.start, end: k.end, text: '&trans'.padEnd(k.end - k.start) }))).slice(p.vStart).replace(/[ \t]+$/gm, '')
  const sp = prop(src.node, 'sensor-bindings')
  const last = m.layers.at(-1)!.node, ind = indentAt(t, last.start), in2 = indentAt(t, last.props[0].start)
  const node = `${ind}${id} {\n${in2}display-name = "${clean(name)}";\n${in2}bindings =${value.trimEnd()};\n${sp ? `\n${in2}sensor-bindings =${t.slice(sp.vStart, sp.vEnd)};\n` : ''}${ind}};`
  return t.slice(0, last.end) + '\n\n' + node + t.slice(last.end)
}
const clean = (s: string) => s.replace(/["\\\n]/g, '')

export const renameLayer = (m: Model, i: number, name: string) => {
  const n = m.layers[i].node
  return setProp(m.text, n, !prop(n, 'display-name') && prop(n, 'label') ? 'label' : 'display-name', `"${clean(name)}"`)
}

export function deleteLayer(m: Model, i: number): { text?: string; blockedBy?: string[] } {
  if (m.layers.length < 2) return { blockedBy: ['마지막 남은 레이어입니다'] }
  const { refs, symbolic } = layerRefs(m)
  if (symbolic.length) return { blockedBy: [`#define 이름(${[...new Set(symbolic)].join(', ')})으로 레이어를 가리키고 있어 번호를 안전하게 옮길 수 없습니다`] }
  const uses = refs.filter(r => r.layer === i && r.inLayer !== i)
  if (uses.length) return { blockedBy: [...new Set(uses.map(r => r.where))] }
  const edits = refs.filter(r => r.layer > i && r.inLayer !== i).map(r => r.edit(r.layer - 1))
  // The node goes last-first with the reference edits so earlier offsets stay valid.
  const n = m.layers[i].node, after = removeNode(m.text, n), start = commonStart(m.text, after)
  const removedLen = m.text.length - after.length
  return { text: applyEdits(m.text, [...edits, { start, end: start + removedLen, text: '' }]) }
}
function commonStart(a: string, b: string) { let i = 0; while (i < b.length && a[i] === b[i]) i++; return i }

export function moveLayer(m: Model, i: number, j: number): { text?: string; blockedBy?: string[] } {
  if (i === j || !m.layers[j]) return { text: m.text }
  const { refs, symbolic } = layerRefs(m)
  if (symbolic.length) return { blockedBy: ['#define 이름으로 레이어를 가리키고 있어 순서를 바꿀 수 없습니다'] }
  const order = m.layers.map((_, k) => k)
  order.splice(j, 0, ...order.splice(i, 1))
  const to = new Map(order.map((old, now) => [old, now]))
  const remapped = applyEdits(m.text, refs.filter(r => to.has(r.layer) && to.get(r.layer) !== r.layer).map(r => r.edit(to.get(r.layer)!)))
  const m2 = build(remapped), nodes = m2.layers.map(l => remapped.slice(l.node.start, l.node.end))
  return { text: applyEdits(remapped, m2.layers.map((l, k) => ({ start: l.node.start, end: l.node.end, text: nodes[order[k]] }))) }
}

/* combos and behaviors */

function ensureGroup(m: Model, name: string, compatible?: string): { m: Model; node: Node } {
  const find = (x: Model) => { let f: Node | undefined; walk(x.root, n => { if (compatible ? str(n, 'compatible') === compatible : n.name === name) f ??= n }); return f }
  const hit = find(m)
  if (hit) return { m, node: hit }
  const slash = m.root.children.find(c => c.name === '/' && c.children.some(x => x === m.keymapNode)) ?? m.root.children.find(c => c.name === '/')
  if (!slash) throw new Error('키맵의 루트 노드(/ { })를 찾지 못했습니다')
  const first = slash.children[0], ind = first ? indentAt(m.text, first.start) : '    '
  const at = first ? first.start - ind.length : slash.bodyStart
  const block = `${ind}${name} {\n${compatible ? `${ind}    compatible = "${compatible}";\n` : ''}${ind}};\n\n`
  const m2 = build(m.text.slice(0, at) + (first ? '' : '\n') + block + m.text.slice(at))
  return { m: m2, node: find(m2)! }
}

export function addCombo(m: Model, name: string, positions: number[]): string {
  const g = ensureGroup(m, 'combos', 'zmk,combos')
  return addChild(g.m.text, g.node, i => `${i}${ident(name)} {\n${i}    bindings = <&kp ESC>;\n${i}    key-positions = <${positions.join(' ')}>;\n${i}};`)
}
export const ident = (s: string) => { const x = s.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); return /^[a-z]/.test(x) ? x : 'x_' + (x || 'new') }

const TEMPLATE: Record<string, (i: string) => string> = {
  'tap-dance': i => `${i}compatible = "zmk,behavior-tap-dance";\n${i}#binding-cells = <0>;\n${i}tapping-term-ms = <200>;\n${i}bindings = <&kp A>, <&kp B>;`,
  'hold-tap': i => `${i}compatible = "zmk,behavior-hold-tap";\n${i}#binding-cells = <2>;\n${i}flavor = "balanced";\n${i}tapping-term-ms = <200>;\n${i}bindings = <&kp>, <&kp>;`,
  macro: i => `${i}compatible = "zmk,behavior-macro";\n${i}#binding-cells = <0>;\n${i}bindings = <&kp A>, <&kp B>;`,
  'mod-morph': i => `${i}compatible = "zmk,behavior-mod-morph";\n${i}#binding-cells = <0>;\n${i}bindings = <&kp A>, <&kp B>;\n${i}mods = <(MOD_LSFT|MOD_RSFT)>;`,
  'sensor-rotate': i => `${i}compatible = "zmk,behavior-sensor-rotate";\n${i}#sensor-binding-cells = <0>;\n${i}bindings = <&kp UP>, <&kp DOWN>;`,
}
export function addBehavior(m: Model, kind: string, name: string): { text: string; ref: string } {
  let id = ident(name)
  while (m.specs.has('&' + id)) id += '_2'
  const g = ensureGroup(m, kind === 'macro' ? 'macros' : 'behaviors')
  return { ref: '&' + id, text: addChild(g.m.text, g.node, i => `${i}${id}: ${id} {\n${TEMPLATE[kind](i + '    ')}\n${i}};`) }
}

export function usesOf(m: Model, ref: string): string[] {
  const out: string[] = []
  walk(m.root, n => {
    if (n.name === ref) out.push(`${ref} 설정 블록`)
    for (const p of n.props) if (cells(m.text, p).some(c => c.text === ref)) out.push(m.layers.find(l => l.node === n)?.name ?? n.name)
  })
  return [...new Set(out)]
}

export const setBindingList = (m: Model, n: Node, list: string[]) => list.reduce((t, b) => withInclude(m, b, t), setProp(m.text, n, 'bindings', list.map(b => `<${b}>`).join(', ')))

/* ---------- problems worth showing before a build ---------- */

export interface Issue { text: string; layer?: number; key?: number; fatal: boolean }

export function check(m: Model, layout: Layout): Issue[] {
  const out: Issue[] = []
  if (!m.layers.length) return [{ text: '레이어를 찾지 못했습니다', fatal: true }]
  const one = (b: Binding, where: string, at: Partial<Issue>) => {
    const s = m.specs.get(b.name)
    if (!s) {
      let known = false
      walk(m.root, n => { if (n.labels.includes(b.name.slice(1)) || n.name === b.name) known = true })
      if (!known) out.push({ text: `${where}: ${b.name}은(는) 이 편집기가 모르는 동작입니다`, fatal: false, ...at })
      return
    }
    const cmd = s.commands?.find(c => c.code === b.params[0])
    const want = s.params.length + (cmd?.args?.length ?? 0)
    if (b.params.length !== want && !(s.commands && !cmd)) out.push({ text: `${where}: ${b.text}의 값이 ${want}개여야 합니다`, fatal: true, ...at })
    s.params.forEach((p, i) => {
      const v = b.params[i]
      if (v === undefined) return
      if (p === 'layer') {
        const n = layerNum(v)
        if (n !== undefined && n >= m.layers.length) out.push({ text: `${where}: 없는 레이어 ${n}번을 가리킵니다`, fatal: true, ...at })
        if (v.startsWith('(')) out.push({ text: `${where}: ${b.text}의 레이어 번호에 괄호가 있어 키맵 그림을 그리지 못할 수 있습니다`, fatal: false, ...at })
      }
      if (p === 'code' || p === 'mod') {
        const base = splitMods(v).base
        if (/^[A-Z_][A-Z0-9_]*$/i.test(base) && !findCode(base) && !m.defines.has(base) && base !== 'MACRO_PLACEHOLDER') out.push({ text: `${where}: ${base}은(는) 목록에 없는 키 이름입니다`, fatal: false, ...at })
      }
    })
  }
  m.layers.forEach((l, li) => {
    if (l.keys.length !== layout.keys.length) out.push({ text: `레이어 "${l.name}": 키가 ${l.keys.length}개인데 키보드에는 ${layout.keys.length}개가 있습니다`, layer: li, fatal: true })
    l.keys.forEach((b, k) => one(b, `레이어 "${l.name}"`, { layer: li, key: k }))
    l.sensors.forEach(b => one(b, `레이어 "${l.name}" 노브`, { layer: li }))
  })
  m.combos.forEach(c => {
    c.binding && one(c.binding, `콤보 ${c.name}`, {})
    if (c.positions.length < 2) out.push({ text: `콤보 ${c.name}: 키를 2개 이상 골라야 합니다`, fatal: true })
    if (c.positions.some(p => p >= layout.keys.length)) out.push({ text: `콤보 ${c.name}: 없는 키 위치를 가리킵니다`, fatal: true })
  })
  m.behaviors.forEach(b => { if (b.kind !== 'hold-tap' && b.kind !== 'other') b.bindings.forEach(x => one(x, b.ref, {})) })
  return out
}
