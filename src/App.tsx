import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board, hue } from './Board'
import { BuildStatus, Connect, Save } from './Dialogs'
import * as G from './github'
import * as K from './keymap'
import { legend, sentence } from './labels'
import { parseLayout, type Layout } from './layout'
import { Behaviors, Combos } from './Panels'
import { Picker } from './Picker'

const DEFAULT: G.Conn = { repo: 'yj-uh/zmk-new_corne', branch: 'main', path: 'config/eyelash_corne.keymap' }
const ls = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem('keymap-editor:' + k) ?? 'null') } catch { return null } },
  set(k: string, v: unknown) { try { v === null ? localStorage.removeItem('keymap-editor:' + k) : localStorage.setItem('keymap-editor:' + k, JSON.stringify(v)) } catch { /* storage unavailable */ } },
}
const draftKey = (c: G.Conn) => `draft:${c.repo}:${c.branch}:${c.path}`
type Draft = { text: string; sha: string }
type Tab = 'keys' | 'combos' | 'behaviors' | 'code'

export function App() {
  const [conn, setConn] = useState<G.Conn>(() => ls.get<G.Conn>('conn') ?? DEFAULT)
  const [base, setBase] = useState<Draft | null>(null)
  const [h, setH] = useState<{ past: string[]; now: string; next: string[] }>({ past: [], now: '', next: [] })
  const [layoutFile, setLayoutFile] = useState<Layout | null>(null)
  const [stale, setStale] = useState<Draft | null>(null)
  const [error, setError] = useState(''), [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('keys')
  const [li, setLi] = useState(0), [sel, setSel] = useState<{ t: 'key' | 'sensor'; i: number }>({ t: 'key', i: 0 })
  const [dlg, setDlg] = useState<'connect' | 'save' | null>(null)
  const [toast, setToast] = useState(''), [built, setBuilt] = useState<string>()
  const seq = useRef(0)

  const say = useCallback((s: string) => setToast(s), [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t) }, [toast])

  const load = useCallback(async (c: G.Conn) => {
    const id = ++seq.current
    setLoading(true); setError(''); setStale(null)
    try {
      const f = await G.readFile(c.repo, c.path, c.branch)
      K.build(f.text)
      let lay: Layout | null = null
      try { lay = parseLayout((await G.readFile(c.repo, c.path.replace(/\.keymap$/, '.json'), c.branch)).text) } catch { /* fall back to the text's own rows */ }
      if (id !== seq.current) return
      const d = ls.get<Draft>(draftKey(c))
      setBase(f); setLayoutFile(lay); setLi(0); setSel({ t: 'key', i: 0 })
      const resume = d && d.sha === f.sha && d.text !== f.text
      setH({ past: resume ? [f.text] : [], now: resume ? d.text : f.text, next: [] })
      if (resume) say('저장하지 않은 변경 내용을 이어서 불러왔습니다.')
      else if (d && d.sha !== f.sha && d.text !== f.text) setStale(d)
    } catch (e) { if (id === seq.current) { setBase(null); setError((e as Error).message) } }
    finally { if (id === seq.current) setLoading(false) }
  }, [say])
  useEffect(() => { load(conn) }, [])

  const edit = useCallback((t: string) => {
    try { K.build(t) } catch (e) { say(`바꾸지 못했습니다. ${(e as Error).message}`); return }
    setH(p => t === p.now ? p : { past: [...p.past.slice(-200), p.now], now: t, next: [] })
  }, [say])
  const undo = useCallback(() => setH(p => p.past.length ? { past: p.past.slice(0, -1), now: p.past.at(-1)!, next: [p.now, ...p.next] } : p), [])
  const redo = useCallback(() => setH(p => p.next.length ? { past: [...p.past, p.now], now: p.next[0], next: p.next.slice(1) } : p), [])
  const dirty = !!base && h.now !== base.text

  useEffect(() => { if (base && !stale) ls.set(draftKey(conn), dirty ? { text: h.now, sha: base.sha } : null) }, [h.now, base, dirty, stale])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return
      e.preventDefault(); e.shiftKey ? redo() : undo()
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [undo, redo])

  const m = useMemo(() => (base ? K.build(h.now) : null), [h.now, base])
  const orig = useMemo(() => (base ? K.build(base.text) : null), [base])
  const layout = useMemo(() => m && (layoutFile ?? K.layoutFromText(m)), [m, layoutFile])
  const issues = useMemo(() => (m && layout ? K.check(m, layout) : []), [m, layout])

  const save = async (msg: string, nb: string) => {
    if (!base) return
    const target = { ...conn, branch: nb || conn.branch }
    if (nb) await G.createBranch(conn.repo, nb, conn.branch).catch(e => { throw e.status === 422 ? new Error(`브랜치 ${nb}이(가) 이미 있습니다. 다른 이름을 넣어 주세요.`) : e })
    const r = await G.commit(target, h.now, base.sha, msg)
    ls.set(draftKey(conn), null); ls.set('conn', target)
    setConn(target); setBase({ text: h.now, sha: r.sha }); setBuilt(r.commit); setDlg(null)
    say(`${target.branch}에 저장했습니다.`)
  }

  const L = Math.min(li, (m?.layers.length ?? 1) - 1)
  return (
    <>
      <header className="top">
        <h1>키맵 편집기</h1>
        <button className="repo" onClick={() => setDlg('connect')}><b>{conn.repo.split('/')[1]}</b><span>{conn.branch}</span></button>
        <nav className="seg" aria-label="화면">{([['keys', '키맵'], ['combos', '콤보'], ['behaviors', '동작'], ['code', '코드']] as [Tab, string][]).map(([k, v]) => <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => setTab(k)}>{v}</button>)}</nav>
        <div className="acts">
          <button className="quiet" onClick={undo} disabled={!h.past.length}>되돌리기</button>
          <button className="quiet" onClick={redo} disabled={!h.next.length}>다시 하기</button>
          <button className="primary" disabled={!dirty} onClick={() => (G.getToken() ? setDlg('save') : (say('저장하려면 먼저 GitHub 토큰을 연결해 주세요.'), setDlg('connect')))}>저장하고 빌드</button>
        </div>
      </header>
      <main>
        {base && <BuildStatus conn={conn} sha={built} />}
        {stale && <div className="banner">이전 버전의 키맵에서 고치던 내용이 남아 있습니다. 불러오면 그 뒤에 GitHub에서 바뀐 내용이 되돌려질 수 있으니 저장 전에 변경점을 확인하세요.
          <button onClick={() => { edit(stale.text); setStale(null) }}>불러오기</button><button className="quiet" onClick={() => setStale(null)}>버리기</button></div>}
        {loading && <p className="lead" role="status">키맵을 불러오는 중입니다.</p>}
        {error && <div className="empty"><h2>키맵을 불러오지 못했습니다</h2><p>{error}</p><button className="primary" onClick={() => setDlg('connect')}>GitHub 연결 확인</button> <button onClick={() => load(conn)}>다시 시도</button></div>}
        {m && layout && !loading && (
          <>
            {tab === 'keys' && m.layers.length > 0 && <Keys {...{ m, orig: orig!, layout, issues, li: L, setLi, sel, setSel, edit, say }} />}
            {tab === 'combos' && <Combos {...{ m, layout, edit, say }} />}
            {tab === 'behaviors' && <Behaviors {...{ m, layout, edit, say }} />}
            {tab === 'code' && <Code text={h.now} edit={edit} say={say} />}
            {issues.length > 0 && <section className="issues"><h2>확인할 점 {issues.length}개</h2><ul>{issues.map((i, k) => <li key={k} className={i.fatal ? 'fatal' : ''}>{i.layer !== undefined ? <button onClick={() => { setTab('keys'); setLi(i.layer!); if (i.key !== undefined) setSel({ t: 'key', i: i.key }) }}>{i.text}</button> : i.text}</li>)}</ul></section>}
          </>
        )}
      </main>
      <div className="toast" role="status" hidden={!toast}>{toast}</div>
      {dlg === 'connect' && <Connect conn={conn} onClose={() => setDlg(null)} onDone={c => {
        setDlg(null)
        if (base && c.repo === conn.repo && c.branch === conn.branch && c.path === conn.path) return say('GitHub에 연결했습니다.')
        ls.set('conn', c); setConn(c); setBuilt(undefined); load(c)
      }} />}
      {dlg === 'save' && base && <Save conn={conn} before={base.text} after={h.now} issues={issues} onSave={save} onClose={() => setDlg(null)} />}
    </>
  )
}

function Keys({ m, orig, layout, issues, li, setLi, sel, setSel, edit, say }: {
  m: K.Model; orig: K.Model; layout: Layout; issues: K.Issue[]; li: number; setLi: (n: number) => void
  sel: { t: 'key' | 'sensor'; i: number }; setSel: (s: { t: 'key' | 'sensor'; i: number }) => void; edit: (t: string) => void; say: (s: string) => void
}) {
  const layer = m.layers[li]
  const legends = useMemo(() => layer.keys.map(b => legend(m, b)), [m, layer])
  // Compared by position, so it only means something while the layer list is unchanged.
  const same = orig.layers.length === m.layers.length && orig.layers.every((l, i) => l.node.name === m.layers[i].node.name)
  const changed = new Set(same ? layer.keys.flatMap((k, i) => (orig.layers[li].keys[i]?.text !== k.text ? [i] : [])) : [])
  const bad = new Set(issues.filter(i => i.layer === li && i.key !== undefined).map(i => i.key!))
  const list = sel.t === 'key' ? layer.keys : layer.sensors
  const b = list[sel.i] ?? layer.keys[0]
  const isKey = sel.t === 'key' || !layer.sensors[sel.i]
  const act = (r: { text?: string; blockedBy?: string[] }, then: number, verb: string) => {
    if (r.text !== undefined) { edit(r.text); setLi(then) } else say(`${verb} 수 없습니다. 이 레이어를 쓰는 곳: ${r.blockedBy!.join(', ')}`)
  }
  return (
    <div className="split">
      <aside className="rail layers">
        {m.layers.map((l, i) => <button key={l.node.name} className="item layer" style={{ ['--hue' as any]: hue(i) }} aria-pressed={i === li} onClick={() => setLi(i)}><i>{i}</i><b>{l.name}</b></button>)}
        <button className="item addlayer" onClick={() => { edit(K.addLayer(m, `레이어 ${m.layers.length}`)); setLi(m.layers.length) }}>레이어 추가</button>
      </aside>
      <section className="work">
        <div className="layerbar">
          <input className="layername" value={layer.name} aria-label="레이어 이름" onChange={e => edit(K.renameLayer(m, li, e.target.value))} />
          <button className="quiet" disabled={li === 0} onClick={() => act(K.moveLayer(m, li, li - 1), li - 1, '옮길')}>앞으로</button>
          <button className="quiet" disabled={li === m.layers.length - 1} onClick={() => act(K.moveLayer(m, li, li + 1), li + 1, '옮길')}>뒤로</button>
          <button className="quiet" onClick={() => { edit(K.addLayer(m, `${layer.name} 복사`, li)); setLi(m.layers.length) }}>복제</button>
          <button className="quiet" onClick={() => act(K.deleteLayer(m, li), Math.max(0, li - 1), '삭제할')}>삭제</button>
        </div>
        <Board layout={layout} legends={legends} selected={new Set(isKey ? [sel.i] : [])} changed={changed} bad={bad} onPick={i => setSel({ t: 'key', i })} label={`${layer.name} 레이어`} />
        {layout.guessed && <p className="note">키 배치 파일을 찾지 못해 키맵의 줄 모양대로 그렸습니다. config 폴더에 같은 이름의 .json 파일을 두면 실제 모양으로 보입니다.</p>}
        {layer.sensors.length > 0 && <div className="knobs">{layer.sensors.map((s, i) => <button key={i} className="knob" aria-pressed={!isKey && sel.i === i} onClick={() => setSel({ t: 'sensor', i })}><i /><small>노브{layer.sensors.length > 1 ? ` ${i + 1}` : ''}</small><b>{sentence(m, s)}</b></button>)}</div>}
        {b && <Picker key={`${li}-${sel.t}-${sel.i}`} m={m} value={b} sensor={!isKey} onChange={t => edit(isKey ? K.setKey(m, li, layer.keys.indexOf(b), t, layout) : K.replaceBinding(m, b, t))} />}
      </section>
    </div>
  )
}

function Code({ text, edit, say }: { text: string; edit: (t: string) => void; say: (s: string) => void }) {
  const [v, setV] = useState(text)
  useEffect(() => setV(text), [text])
  let problem = ''
  if (v !== text) try { K.build(v) } catch (e) { problem = (e as Error).message }
  return (
    <section className="work code">
      <div className="layerbar"><p className="lead">키맵 원본입니다. 마우스 속도처럼 화면에 없는 설정은 여기서 고칠 수 있습니다.</p>
        <button className="quiet" onClick={() => navigator.clipboard.writeText(v).then(() => say('키맵 코드를 복사했습니다.'), () => say('복사하지 못했습니다.'))}>복사</button>
        <button className="primary" disabled={v === text || !!problem} onClick={() => edit(v)}>코드 적용</button></div>
      {problem && <p className="error" role="alert">{problem}</p>}
      <textarea value={v} onChange={e => setV(e.target.value)} spellCheck={false} autoCapitalize="off" aria-label="키맵 코드" wrap="off" />
    </section>
  )
}
