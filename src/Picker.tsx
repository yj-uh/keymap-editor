import { useEffect, useMemo, useState } from 'react'
import { type Spec } from './behaviors'
import { layerNum, type Model } from './keymap'
import { codeLabel, joinMods, KEYCODES, MODS, splitMods, TABS } from './keycodes'
import { hue } from './Board'

type V = { name: string; params: string[] }
const GROUPS = ['키', '레이어', '내 동작', '마우스', '시스템', '노브'] as const

function defaults(s: Spec, prev: V, prevSpec?: Spec): string[] {
  const spare = prev.params.map((p, i) => ({ p, t: prevSpec?.params[i] }))
  if (s.commands) return [s.commands[0].code, ...(s.commands[0].args ?? []).map(() => '0')]
  return s.params.map(t => {
    const hit = spare.findIndex(x => x.t === t)
    if (hit >= 0) return spare.splice(hit, 1)[0].p
    return t === 'layer' ? '1' : t === 'mod' ? 'LSHIFT' : t === 'code' ? 'A' : '0'
  })
}

export function Picker({ m, value, onChange, sensor, extra }: { m: Model; value: V; onChange: (text: string) => void; sensor?: boolean; extra?: Spec[] }) {
  const spec = m.specs.get(value.name)
  const all = useMemo(() => [...m.specs.values()].filter(s => !s.name.startsWith('&macro_') && !!s.sensor === !!sensor).concat(extra ?? []), [m, sensor, extra])
  const groupOf = (s?: Spec) => (s && extra?.includes(s) ? '내 동작' : s?.group ?? '키')
  const [group, setGroup] = useState<string>(groupOf(spec))
  const [slot, setSlot] = useState(0)
  const [raw, setRaw] = useState<string | null>(null)
  const slots = spec?.params.length ?? 0
  useEffect(() => { setGroup(groupOf(spec)); setSlot(spec ? Math.max(0, spec.params.findIndex(p => p === 'code')) : 0) }, [value.name])
  const emit = (name: string, params: string[]) => onChange([name, ...params].join(' '))
  const setParam = (i: number, v: string) => { const p = [...value.params]; p[i] = v; emit(value.name, p) }
  const type = spec?.params[Math.min(slot, slots - 1)]
  const cur = value.params[Math.min(slot, slots - 1)] ?? ''

  return (
    <div className="picker">
      <div className="kinds">
        <div className="seg" role="tablist" aria-label="동작 종류">
          {GROUPS.filter(g => all.some(s => groupOf(s) === g)).map(g => <button key={g} role="tab" aria-selected={g === group} onClick={() => setGroup(g)}>{g}</button>)}
        </div>
        <div className="chips">
          {all.filter(s => groupOf(s) === group).map(s => (
            <button key={s.name} className="chip" aria-pressed={s.name === value.name} title={s.hint ?? s.name} onClick={() => s.name !== value.name && emit(s.name, defaults(s, value, spec))}>{s.title}</button>
          ))}
        </div>
      </div>

      {spec && slots > 1 && !spec.commands && (
        <div className="slots">
          {spec.params.map((p, i) => (
            <button key={i} aria-pressed={i === Math.min(slot, slots - 1)} onClick={() => setSlot(i)}>
              <small>{spec.paramNames?.[i] ?? `값 ${i + 1}`}</small>
              <b>{p === 'layer' ? m.layers[layerNum(value.params[i]) ?? -1]?.name ?? value.params[i] : codeLabel(value.params[i] ?? '?')}</b>
            </button>
          ))}
        </div>
      )}

      {spec?.commands ? <Commands spec={spec} value={value} emit={emit} />
        : type === 'layer' ? (
          <div className="chips">
            {m.layers.map((l, i) => <button key={i} className="chip layerchip" style={{ ['--hue' as any]: hue(i) }} aria-pressed={layerNum(cur) === i} onClick={() => setParam(Math.min(slot, slots - 1), String(i))}>{i}. {l.name}</button>)}
          </div>
        ) : type === 'mod' ? (
          <div className="chips">
            {MODS.map(([, sym, code]) => <button key={code} className="chip" aria-pressed={codeLabel(cur) === sym} onClick={() => setParam(Math.min(slot, slots - 1), code)}><b className="legend">{sym}</b> {code}</button>)}
          </div>
        ) : type === 'code' ? <Codes value={cur} onPick={v => setParam(Math.min(slot, slots - 1), v)} />
          : type ? <label className="field">값<input value={cur} onChange={e => setParam(Math.min(slot, slots - 1), e.target.value.replace(/\s/g, '') || '0')} /></label> : null}

      <form className="raw" onSubmit={e => { e.preventDefault(); if (raw && /^&[\w-]+( +[^\s<>;{}]+)*$/.test(raw.trim())) { onChange(raw.trim().replace(/ +/g, ' ')); setRaw(null) } }}>
        <label>ZMK 코드 <input spellCheck={false} autoCapitalize="off" autoCorrect="off" value={raw ?? [value.name, ...value.params].join(' ')} onChange={e => setRaw(e.target.value)} onBlur={() => setTimeout(() => setRaw(null), 200)} /></label>
        {raw !== null && <button>적용</button>}
      </form>
    </div>
  )
}

function Commands({ spec, value, emit }: { spec: Spec; value: V; emit: (n: string, p: string[]) => void }) {
  const cmd = spec.commands!.find(c => c.code === value.params[0])
  return (
    <>
      <div className="chips">
        {spec.commands!.map(c => <button key={c.code} className="chip" title={c.code} aria-pressed={c === cmd} onClick={() => emit(spec.name, [c.code, ...(c.args ?? []).map(() => '0')])}>{c.label}</button>)}
      </div>
      {cmd?.args?.map((a, i) => <label className="field" key={a}>{a}<input type="number" min={0} value={value.params[i + 1] ?? ''} onChange={e => e.target.value !== '' && emit(spec.name, [cmd.code, String(Math.max(0, +e.target.value))])} /></label>)}
    </>
  )
}

function Codes({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const { mods, base } = splitMods(value)
  const current = KEYCODES.find(k => k.names.includes(base))
  const [tab, setTab] = useState(current?.tab ?? TABS[0])
  const [q, setQ] = useState('')
  useEffect(() => { if (current) setTab(current.tab) }, [base])
  const query = q.trim().toLowerCase()
  const list = query
    ? KEYCODES.map(k => ({ k, s: Math.min(...[codeLabel(k.code), ...k.names].map(n => n.toLowerCase()).map(n => (n === query ? 0 : n.startsWith(query) ? 1 : n.includes(query) ? 2 : 9)), k.desc.toLowerCase().includes(query) ? 3 : 9) })).filter(x => x.s < 9).sort((a, b) => a.s - b.s).slice(0, 60).map(x => x.k)
    : KEYCODES.filter(k => k.tab === tab)
  return (
    <div className="codes">
      <div className="modrow">
        <span>함께 누를 키</span>
        {MODS.map(([m, sym]) => <button key={m} className="modkey legend" aria-label={m} aria-pressed={mods.includes(m)} onClick={() => onPick(joinMods(mods.includes(m) ? mods.filter(x => x !== m) : [...mods, m], base))}>{sym}</button>)}
      </div>
      <div className="coderow">
        <input type="search" placeholder="키 이름 찾기" aria-label="키 이름 찾기" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && list[0]) { onPick(joinMods(mods, list[0].code)); setQ('') } }} />
        {!query && <div className="seg" role="tablist" aria-label="키 분류">{TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>}
      </div>
      <div className="codegrid">
        {list.map(k => <button key={k.code} title={`${k.code}: ${k.desc}`} aria-label={k.code} className="legend" aria-pressed={k === current} onClick={() => onPick(joinMods(mods, k.code))}><span>{codeLabel(k.code)}</span>{codeLabel(k.code) !== k.code && k.tab !== '글자' && <small>{k.code.replace(/_/g, '_\u200b')}</small>}</button>)}
        {!list.length && <p>"{q}"와 맞는 키가 없습니다. 아래 ZMK 코드 칸에 직접 입력할 수 있습니다.</p>}
      </div>
    </div>
  )
}
