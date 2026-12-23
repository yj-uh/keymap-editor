import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as K from '../src/keymap'
import { parseLayout } from '../src/layout'
import { setProp } from '../src/dts'

const src = readFileSync('test/fixtures/eyelash_corne.keymap', 'utf8')
const layout = parseLayout(readFileSync('test/fixtures/eyelash_corne.json', 'utf8'))
const m = K.build(src)
const changed = (a: string, b: string) => { const x = a.split('\n'), y = b.split('\n'); return y.filter((l, i) => l !== x[i]).length }
const texts = (x: K.Model) => x.layers.map(l => l.keys.map(k => k.text))

describe('reading', () => {
  it('finds layers, combos and behaviors', () => {
    expect(m.layers.map(l => l.name)).toEqual(['QWERTY', 'SYMNUM', 'navi', 'Fn', 'sys'])
    expect(m.layers.every(l => l.keys.length === layout.keys.length)).toBe(true)
    expect(m.combos.map(c => c.positions)).toEqual([[1, 15, 29], [14, 15]])
    expect(m.behaviors.map(b => b.ref)).toEqual(['&td0', '&hold_to', '&hold_tap', '&td1', '&td2_caps_l2', '&rgb_encoder', '&scroll_encoder'])
    expect(m.specs.get('&hold_to')!.params).toEqual(['code', 'layer'])
  })
  it('reports no fatal problem on a file that builds', () => {
    expect(K.check(m, layout).filter(i => i.fatal)).toEqual([])
  })
})

describe('writing keys', () => {
  it('every key of every layer survives change and restore byte for byte', () => {
    m.layers.forEach((l, li) => l.keys.forEach((k, ki) => {
      const t = K.setKey(m, li, ki, '&kp LS(LG(LC(NUMBER_4)))', layout)
      const m2 = K.build(t)
      expect(m2.layers[li].keys[ki].text).toBe('&kp LS(LG(LC(NUMBER_4)))')
      expect(K.setKey(m2, li, ki, k.text, layout)).toBe(src)
    }))
  })
  it('touches only the rows of that layer', () => {
    expect(changed(src, K.setKey(m, 0, 1, '&kp X', layout))).toBeLessThanOrEqual(4)
  })
  it('keeps comments in a hand-arranged layer', () => {
    const t = src.replace('&kp Q  &kp W', '&kp Q /* here */ &kp W')
    const out = K.setKey(K.build(t), 0, 1, '&kp X', layout)
    expect(out).toBe(t.replace('&kp Q', '&kp X'))
  })
  it('adds a missing include once', () => {
    const t = src.replace('#include <dt-bindings/zmk/bt.h>\n', '')
    const out = K.setKey(K.build(t), 0, 1, '&bt BT_NXT', layout)
    expect(out.match(/zmk\/bt\.h/g)).toHaveLength(1)
  })
})

describe('layers', () => {
  it('adds a transparent layer', () => {
    const x = K.build(K.addLayer(m, '게임'))
    expect(x.layers).toHaveLength(6)
    expect(x.layers[5].name).toBe('게임')
    expect(x.layers[5].keys.every(k => k.text === '&trans')).toBe(true)
    expect(K.check(x, layout).filter(i => i.fatal)).toEqual([])
  })
  it('refuses to delete a layer in use, and renumbers after deleting a free one', () => {
    expect(K.deleteLayer(m, 2).blockedBy).toContain('td2_caps_l2')
    const free = K.build(K.addLayer(m, 'tmp'))
    const moved = K.build(K.moveLayer(free, 5, 1).text!)
    expect(moved.layers.map(l => l.name)).toEqual(['QWERTY', 'tmp', 'SYMNUM', 'navi', 'Fn', 'sys'])
    expect(moved.text).toContain('<&lt 2 LC(UP_ARROW)>')
    const back = K.build(K.deleteLayer(moved, 1).text!)
    const plain = (x: string[][]) => x.map(l => l.map(s => s.replace('(2)', '2')))
    expect(plain(texts(back))).toEqual(plain(texts(m)))
  })
})

describe('combos and behaviors', () => {
  it('adds and edits', () => {
    const a = K.build(K.addCombo(m, 'My Combo', [3, 4]))
    expect(a.combos[2]).toMatchObject({ name: 'my_combo', positions: [3, 4] })
    const b = K.build(setProp(a.text, a.combos[2].node, 'timeout-ms', '<40>'))
    expect(b.combos[2].timeout).toBe(40)
    for (const k of ['tap-dance', 'hold-tap', 'macro', 'mod-morph', 'sensor-rotate']) {
      const r = K.addBehavior(m, k, 'td0')
      expect(K.build(r.text).behaviors.find(x => x.ref === r.ref)?.kind).toBe(k)
      expect(r.ref).toBe('&td0_2')
    }
  })
  it('creates the combos block when there is none', () => {
    const t = '/ {\n    keymap {\n        compatible = "zmk,keymap";\n        a { bindings = <&kp A &kp B>; };\n    };\n};\n'
    expect(K.build(K.addCombo(K.build(t), 'x', [0, 1])).combos).toHaveLength(1)
  })
})

it('names the line of a syntax error', () => {
  expect(() => K.build(src.replace('"QWERTY";', '"QWERTY"'))).toThrow(/번째 줄/)
})
