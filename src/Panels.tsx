import { useEffect, useState } from 'react'
import { MACRO_CONTROLS, type Spec } from './behaviors'
import { Board } from './Board'
import { num, prop, removeNode, setProp } from './dts'
import * as K from './keymap'
import { legend, sentence } from './labels'
import type { Layout } from './layout'
import { Picker } from './Picker'

type P = { m: K.Model; layout: Layout; edit: (text: string) => void; say: (s: string) => void }
const parseB = (s: string) => { const [name, ...params] = s.split(' '); return { name, params } }

function NumField({ m, node, name, label, hint, edit }: { m: K.Model; node: K.Combo['node']; name: string; label: string; hint: string; edit: (t: string) => void }) {
  return <label className="field">{label}<input type="number" min={0} step={10} placeholder={hint} value={num(node, name) ?? ''} onChange={e => edit(setProp(m.text, node, name, e.target.value === '' ? null : `<${Math.max(0, Math.round(+e.target.value))}>`))} /></label>
}

export function Combos({ m, layout, edit, say }: P) {
  const [i, setI] = useState(0)
  const [name, setName] = useState('')
  const c = m.combos[Math.min(i, m.combos.length - 1)]
  const legends = (m.layers[c?.layers[0] ?? 0] ?? m.layers[0]).keys.map(b => legend(m, b))
  const toggle = (k: number) => {
    const pos = c.positions.includes(k) ? c.positions.filter(p => p !== k) : [...c.positions, k].sort((a, b) => a - b)
    if (!pos.length) return say('콤보에는 키가 하나 이상 남아 있어야 합니다.')
    edit(setProp(m.text, c.node, 'key-positions', `<${pos.join(' ')}>`))
  }
  const add = () => {
    const id = K.ident(name)
    if (m.combos.some(x => x.name === id)) return say(`콤보 ${id}이(가) 이미 있습니다.`)
    edit(K.addCombo(m, name, [0, 1])); setI(m.combos.length); setName('')
  }
  return (
    <div className="split">
      <aside className="rail">
        {m.combos.map((x, k) => <button key={x.name} className="item" aria-pressed={x === c} onClick={() => setI(k)}><b>{x.name}</b><small>{x.binding ? sentence(m, x.binding) : '비어 있음'}</small></button>)}
        <form className="add" onSubmit={e => { e.preventDefault(); if (name.trim()) add() }}><input value={name} onChange={e => setName(e.target.value)} placeholder="새 콤보 이름 (영문)" aria-label="새 콤보 이름" /><button disabled={!name.trim()}>추가</button></form>
      </aside>
      {c ? (
        <section className="work">
          <p className="lead">함께 누를 키를 키보드에서 고르세요. 지금 {c.positions.length}개를 골랐습니다.</p>
          <Board layout={layout} legends={legends} selected={new Set(c.positions)} onPick={toggle} label="콤보 키 선택" />
          <div className="fields">
            <NumField m={m} node={c.node} name="timeout-ms" label="동시에 눌렀다고 볼 시간(ms)" hint="50" edit={edit} />
            <div className="field">작동할 레이어
              <div className="chips">
                <button className="chip" aria-pressed={!c.layers.length} onClick={() => edit(setProp(m.text, c.node, 'layers', null))}>전부</button>
                {m.layers.map((l, k) => <button key={k} className="chip" aria-pressed={c.layers.includes(k)} onClick={() => { const n = c.layers.includes(k) ? c.layers.filter(x => x !== k) : [...c.layers, k].sort((a, b) => a - b); edit(setProp(m.text, c.node, 'layers', n.length ? `<${n.join(' ')}>` : null)) }}>{l.name}</button>)}
              </div>
            </div>
            <button className="danger" onClick={() => edit(removeNode(m.text, c.node))}>콤보 삭제</button>
          </div>
          {c.binding && <Picker m={m} value={c.binding} onChange={t => edit(K.replaceBinding(m, c.binding!, t))} />}
        </section>
      ) : <p className="lead">콤보가 없습니다. 이름을 넣고 추가하면 두 키를 함께 눌러 다른 동작을 실행할 수 있습니다.</p>}
    </div>
  )
}

const KIND: Record<K.Kind, string> = { 'tap-dance': '탭댄스', 'hold-tap': '홀드탭', macro: '매크로', 'mod-morph': '조합키 변신', 'sensor-rotate': '노브 돌리기', other: '기타' }
const SLOT: Partial<Record<K.Kind, string[]>> = { 'tap-dance': ['한 번', '두 번', '세 번', '네 번', '다섯 번'], 'mod-morph': ['평소', '조합키와 함께'], 'sensor-rotate': ['시계 방향', '반시계 방향'] }

export function Behaviors({ m, edit, say }: P) {
  const [ref, setRef] = useState(m.behaviors[0]?.ref)
  const [slot, setSlot] = useState(0)
  const [name, setName] = useState('')
  const [kind, setKind] = useState('tap-dance')
  const b = m.behaviors.find(x => x.ref === ref) ?? m.behaviors[0]
  useEffect(() => setSlot(0), [ref])
  const uses = b ? K.usesOf(m, b.ref) : []
  const list = b?.bindings.map(x => x.text) ?? []
  const cur = b?.bindings[Math.min(slot, b.bindings.length - 1)]
  const growable = b?.kind === 'tap-dance' || b?.kind === 'macro'
  const bare = [...m.specs.values()].filter((s: Spec) => !s.name.startsWith('&macro_') && !s.sensor && s.name !== b?.ref && s.params.length <= 1)
  return (
    <div className="split">
      <aside className="rail">
        {m.behaviors.map(x => <button key={x.ref} className="item" aria-pressed={x === b} onClick={() => setRef(x.ref)}><b>{x.title}</b><small>{KIND[x.kind]}, {x.ref}</small></button>)}
        <form className="add" onSubmit={e => { e.preventDefault(); if (!name.trim()) return; const r = K.addBehavior(m, kind, name); edit(r.text); setRef(r.ref); setName('') }}>
          <select value={kind} onChange={e => setKind(e.target.value)} aria-label="종류">{Object.entries(KIND).filter(([k]) => k !== 'other').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="새 동작 이름 (영문)" aria-label="새 동작 이름" /><button disabled={!name.trim()}>추가</button>
        </form>
      </aside>
      {b ? (
        <section className="work" key={b.ref}>
          <p className="lead"><b>{b.title}</b> {uses.length ? `사용 중: ${uses.join(', ')}` : '아직 어떤 키에도 쓰이지 않습니다.'}</p>
          {b.kind === 'other' ? <p>이 종류는 화면으로 고칠 수 없습니다. 코드 탭에서 고쳐 주세요.</p>
            : b.kind === 'hold-tap' ? (
              <div className="fields">
                {['누르고 있을 때', '짧게 누를 때'].map((t, k) => <label className="field" key={t}>{t}
                  <select value={b.bindings[k]?.name} onChange={e => edit(K.setBindingList(m, b.node, list.map((v, j) => j === k ? e.target.value : v)))}>
                    {bare.concat(bare.some(s => s.name === b.bindings[k]?.name) ? [] : m.specs.get(b.bindings[k]?.name) ?? []).map(s => <option key={s.name} value={s.name}>{s.title} ({s.name})</option>)}
                  </select></label>)}
                <label className="field">판정 방식
                  <select value={/"(.+)"/.exec(prop(b.node, 'flavor')?.value ?? '')?.[1] ?? 'hold-preferred'} onChange={e => edit(setProp(m.text, b.node, 'flavor', `"${e.target.value}"`))}>
                    <option value="balanced">균형 (balanced)</option><option value="tap-preferred">탭 우선 (tap-preferred)</option><option value="hold-preferred">홀드 우선 (hold-preferred)</option><option value="tap-unless-interrupted">다른 키가 눌릴 때만 홀드 (tap-unless-interrupted)</option>
                  </select></label>
                <NumField m={m} node={b.node} name="tapping-term-ms" label="홀드로 볼 시간(ms)" hint="200" edit={edit} />
                <NumField m={m} node={b.node} name="quick-tap-ms" label="연타하면 탭으로 볼 시간(ms)" hint="끔" edit={edit} />
                <NumField m={m} node={b.node} name="require-prior-idle-ms" label="타자 중에는 탭으로 볼 시간(ms)" hint="끔" edit={edit} />
              </div>
            ) : (
              <>
                <div className="slots">
                  {b.bindings.map((x, k) => <button key={k} aria-pressed={x === cur} onClick={() => setSlot(k)}><small>{SLOT[b.kind]?.[k] ?? `${k + 1}단계`}</small><b>{sentence(m, x)}</b></button>)}
                  {growable && <button className="plus" onClick={() => { edit(K.setBindingList(m, b.node, [...list, '&kp A'])); setSlot(list.length) }}>단계 추가</button>}
                  {growable && list.length > 1 && <button className="plus" onClick={() => { edit(K.setBindingList(m, b.node, list.filter((_, k) => k !== Math.min(slot, list.length - 1)))); setSlot(Math.max(0, slot - 1)) }}>고른 단계 빼기</button>}
                </div>
                <div className="fields">
                  {b.kind === 'tap-dance' && <NumField m={m} node={b.node} name="tapping-term-ms" label="다음 탭을 기다릴 시간(ms)" hint="200" edit={edit} />}
                  {b.kind === 'macro' && <><NumField m={m} node={b.node} name="wait-ms" label="키 사이 간격(ms)" hint="15" edit={edit} /><NumField m={m} node={b.node} name="tap-ms" label="누르는 시간(ms)" hint="30" edit={edit} /></>}
                  {b.kind === 'sensor-rotate' && <NumField m={m} node={b.node} name="tap-ms" label="누르는 시간(ms)" hint="5" edit={edit} />}
                </div>
                {cur && <Picker key={slot} m={m} value={parseB(cur.text)} extra={b.kind === 'macro' ? MACRO_CONTROLS : undefined} onChange={t => edit(K.replaceBinding(m, cur, t))} />}
              </>
            )}
          <div className="fields"><button className="danger" onClick={() => uses.length ? say(`${uses.join(', ')}에서 쓰고 있습니다. 먼저 그 키를 바꾼 뒤에 삭제해 주세요.`) : edit(removeNode(m.text, b.node))}>동작 삭제</button></div>
        </section>
      ) : <p className="lead">만든 동작이 없습니다.</p>}
    </div>
  )
}
