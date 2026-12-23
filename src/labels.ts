import type { Binding, Model } from './keymap'
import { layerNum } from './keymap'
import { codeLabel, splitMods } from './keycodes'

export interface Legend { main: string; sub?: string; layer?: number; tone: 'alpha' | 'mod' | 'empty' | 'layer' | 'mouse' | 'system' | 'custom' }
type B = Pick<Binding, 'name' | 'params'>
const SHORT: Record<string, string> = { LCLK: '좌클릭', RCLK: '우클릭', MCLK: '휠클릭', MB4: '뒤로', MB5: '앞으로', MOVE_UP: '↑', MOVE_DOWN: '↓', MOVE_LEFT: '←', MOVE_RIGHT: '→', SCRL_UP: '↑', SCRL_DOWN: '↓', SCRL_LEFT: '←', SCRL_RIGHT: '→' }

export function legend(m: Model, b: B, depth = 0): Legend {
  const p = b.params, L = (s?: string) => { const n = layerNum(s ?? ''); return n === undefined ? s ?? '?' : m.layers[n]?.name ?? `L${n}` }
  const N = (s?: string) => layerNum(s ?? '')
  switch (b.name) {
    case '&kp': { const s = codeLabel(p[0] ?? '?'); return { main: s, tone: s.length === 1 && !splitMods(p[0] ?? '').mods.length && !/[⌃⇧⌥⌘↵⌫←→↑↓]/.test(s) ? 'alpha' : 'mod' } }
    case '&kt': case '&sk': return { main: codeLabel(p[0] ?? '?'), sub: b.name === '&sk' ? '한 번' : '토글', tone: 'mod' }
    case '&mt': return { main: codeLabel(p[1] ?? '?'), sub: codeLabel(p[0] ?? '?'), tone: 'mod' }
    case '&trans': return { main: '', tone: 'empty' }
    case '&none': return { main: '×', tone: 'empty' }
    case '&mo': return { main: L(p[0]), sub: '누르는 동안', layer: N(p[0]), tone: 'layer' }
    case '&to': return { main: L(p[0]), sub: '이동', layer: N(p[0]), tone: 'layer' }
    case '&tog': return { main: L(p[0]), sub: '켜고 끄기', layer: N(p[0]), tone: 'layer' }
    case '&sl': return { main: L(p[0]), sub: '한 번', layer: N(p[0]), tone: 'layer' }
    case '&lt': return { main: codeLabel(p[1] ?? '?'), sub: L(p[0]), layer: N(p[0]), tone: 'layer' }
    case '&mkp': return { main: SHORT[p[0]] ?? p[0], tone: 'mouse' }
    case '&mmv': return { main: SHORT[p[0]] ?? p[0], sub: '마우스', tone: 'mouse' }
    case '&msc': return { main: SHORT[p[0]] ?? p[0], sub: '스크롤', tone: 'mouse' }
    case '&caps_word': return { main: 'Caps Word', tone: 'mod' }
    case '&key_repeat': return { main: '반복', tone: 'mod' }
    case '&gresc': return { main: 'Esc `', tone: 'mod' }
  }
  const beh = m.behaviors.find(x => x.ref === b.name)
  if (beh && depth < 2) {
    if ((beh.kind === 'tap-dance' || beh.kind === 'mod-morph') && beh.bindings.length) {
      const a = legend(m, beh.bindings[0], depth + 1), z = beh.bindings[1] && legend(m, beh.bindings[1], depth + 1)
      return { main: a.main, sub: z && `${beh.kind === 'tap-dance' ? '두 번' : '조합'} ${z.main}`, layer: a.layer ?? z?.layer, tone: 'custom' }
    }
    if (beh.kind === 'hold-tap' && beh.bindings.length === 2) {
      const h = legend(m, { name: beh.bindings[0].name, params: p.slice(0, 1) }, depth + 1), t = legend(m, { name: beh.bindings[1].name, params: p.slice(1) }, depth + 1)
      return { main: t.main, sub: h.main, layer: h.layer ?? t.layer, tone: 'custom' }
    }
    return { main: beh.title, sub: p.length ? p.map(codeLabel).join(' ') : undefined, tone: 'custom' }
  }
  const s = m.specs.get(b.name), cmd = s?.commands?.find(c => c.code === p[0])
  return s ? { main: cmd ? cmd.label + (p[1] ? ` ${p[1]}` : '') : s.title, sub: cmd ? s.title : undefined, tone: 'system' } : { main: b.name.slice(1), sub: p.join(' '), tone: 'custom' }
}

/** One readable line, for lists and buttons. */
export function sentence(m: Model, b: B): string {
  const s = m.specs.get(b.name)
  if (b.name === '&kp') return codeLabel(b.params[0] ?? '?')
  if (!s) return [b.name, ...b.params].join(' ')
  const args = b.params.map((p, i) => s.params[i] === 'layer' ? m.layers[layerNum(p) ?? -1]?.name ?? p : s.commands ? (i ? p : s.commands.find(c => c.code === p)?.label ?? p) : codeLabel(p))
  return [s.title, args.join(', ')].filter(Boolean).join(': ')
}
