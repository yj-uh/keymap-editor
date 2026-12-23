import { useEffect, useRef, useState, type ReactNode } from 'react'
import { diff } from './diff'
import * as G from './github'
import type { Issue } from './keymap'

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = r.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={r} onCancel={e => { e.preventDefault(); onClose() }} aria-label={title}><header><h2>{title}</h2><button className="quiet" onClick={onClose}>닫기</button></header>{children}</dialog>
}

export function Connect({ conn, onDone, onClose }: { conn: G.Conn; onDone: (c: G.Conn) => void; onClose: () => void }) {
  const [repo, setRepo] = useState(conn.repo), [branch, setBranch] = useState(conn.branch), [path, setPath] = useState(conn.path)
  const [token, setTok] = useState(''), [remember, setRemember] = useState(true)
  const [has, setHas] = useState(!!G.getToken()), [bs, setBs] = useState<string[]>([]), [files, setFiles] = useState<string[]>([])
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const valid = /^[\w.-]+\/[\w.-]+$/.test(repo)
  useEffect(() => {
    if (!valid) return
    let live = true
    const t = setTimeout(async () => {
      try {
        const list = await G.branches(repo); if (!live) return
        setBs(list); setErr('')
        const b = list.includes(branch) ? branch : (await G.repoInfo(repo)).default_branch
        const f = (await G.keymapFiles(repo, b)).filter(x => x.endsWith('.keymap')); if (!live) return
        setBranch(b); setFiles(f); if (!f.includes(path)) setPath(f[0] ?? '')
      } catch (e) { if (live) { setErr((e as Error).message); setBs([]); setFiles([]) } }
    }, 400)
    return () => { live = false; clearTimeout(t) }
  }, [repo, branch, has])
  const go = async () => {
    setBusy(true); setErr('')
    try {
      if (token.trim()) {
        const info = await G.repoInfo(repo, token.trim())
        if (info.permissions && !info.permissions.push) throw new Error('이 토큰에는 저장 권한이 없습니다. Contents를 Read and write로 바꿔 주세요.')
        G.setToken(token.trim(), remember)
      }
      onDone({ repo, branch, path })
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const owner = repo.split('/')[0]
  return (
    <Dialog title="GitHub 연결" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); go() }}>
        <label className="field">키맵 repo<input value={repo} onChange={e => setRepo(e.target.value.trim())} spellCheck={false} autoCapitalize="off" /></label>
        <div className="two">
          <label className="field">브랜치<select value={branch} onChange={e => setBranch(e.target.value)}>{(bs.length ? bs : [branch]).map(b => <option key={b}>{b}</option>)}</select></label>
          <label className="field">키맵 파일<select value={path} onChange={e => setPath(e.target.value)}>{(files.length ? files : [path]).map(f => <option key={f}>{f}</option>)}</select></label>
        </div>
        {has ? <p>토큰이 연결되어 있습니다. <button type="button" className="quiet" onClick={() => { G.setToken('', false); setHas(false) }}>토큰 지우기</button></p> : (
          <fieldset>
            <legend>저장하려면 토큰이 필요합니다</legend>
            <ol>
              <li><a target="_blank" rel="noreferrer" href={`https://github.com/settings/personal-access-tokens/new?name=keymap-editor&target_name=${encodeURIComponent(owner)}&contents=write&actions=read`}>GitHub에서 토큰 만들기</a>를 엽니다.</li>
              <li>Repository access에서 Only select repositories를 고르고 {repo.split('/')[1]}만 선택합니다.</li>
              <li>Contents는 Read and write, Actions는 Read-only인지 확인하고 만듭니다.</li>
            </ol>
            <label className="field">토큰<input type="password" autoComplete="off" value={token} onChange={e => setTok(e.target.value)} placeholder="github_pat_…" /></label>
            <label className="check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> 이 브라우저에 기억하기</label>
            <p className="note">토큰은 이 브라우저에만 저장되고 GitHub에만 보내집니다. 공용 컴퓨터에서는 기억하기를 끄세요.</p>
          </fieldset>
        )}
        {err && <p className="error" role="alert">{err}</p>}
        <footer><button className="primary" disabled={busy || !valid || !path}>{token.trim() ? '연결하고 불러오기' : '불러오기'}</button></footer>
      </form>
    </Dialog>
  )
}

export function Save({ conn, before, after, issues, onSave, onClose }: { conn: G.Conn; before: string; after: string; issues: Issue[]; onSave: (msg: string, newBranch: string) => Promise<void>; onClose: () => void }) {
  const [msg, setMsg] = useState(''), [mode, setMode] = useState<'same' | 'new'>('same'), [nb, setNb] = useState('keymap-test')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const lines = diff(before, after), fatal = issues.filter(i => i.fatal)
  const branchOk = mode === 'same' || /^[\w][\w./-]*$/.test(nb)
  return (
    <Dialog title="저장하고 빌드" onClose={onClose}>
      <form onSubmit={async e => { e.preventDefault(); setBusy(true); setErr(''); try { await onSave(msg.trim() || '키맵 수정', mode === 'new' ? nb : '') } catch (x) { setErr((x as Error).message); setBusy(false) } }}>
        {fatal.length > 0 && <div className="error"><b>이대로 저장하면 빌드가 실패할 수 있습니다.</b><ul>{fatal.slice(0, 5).map((i, k) => <li key={k}>{i.text}</li>)}</ul></div>}
        <pre className="diff" tabIndex={0} aria-label="바뀐 내용">{lines.map((l, i) => <div key={i} className={l.t === '+' ? 'ins' : l.t === '-' ? 'del' : 'ctx'}>{l.t} {l.s}</div>)}</pre>
        <label className="field">무엇을 바꿨나요?<input value={msg} onChange={e => setMsg(e.target.value)} placeholder="키맵 수정" /></label>
        <div className="field">저장할 곳
          <label className="check"><input type="radio" checked={mode === 'same'} onChange={() => setMode('same')} /> {conn.branch}</label>
          <label className="check"><input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} /> 새 브랜치에서 시험하기 {mode === 'new' && <input value={nb} onChange={e => setNb(e.target.value)} aria-label="새 브랜치 이름" />}</label>
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <footer><button className="primary" disabled={busy || !branchOk}>{busy ? '저장하는 중' : '저장하고 빌드'}</button></footer>
      </form>
    </Dialog>
  )
}

const isBuild = (r: G.Run) => /build/i.test(r.path) || /build/i.test(r.name)

export function BuildStatus({ conn, sha }: { conn: G.Conn; sha?: string }) {
  const [run, setRun] = useState<G.Run>(), [arts, setArts] = useState<G.Artifact[]>([]), [err, setErr] = useState('')
  useEffect(() => {
    let live = true, timer = 0, tries = 0
    setRun(undefined); setArts([]); setErr('')
    const tick = async () => {
      try {
        const r = (await G.runs(conn.repo, sha ? { sha } : { branch: conn.branch })).find(isBuild)
        if (!live) return
        setRun(r); setErr('')
        if (r?.status === 'completed') { if (r.conclusion === 'success') { const a = await G.artifacts(conn.repo, r.id); if (live) setArts(a) } return }
        if (!r && (!sha || ++tries > 12)) return
      } catch (e) { if (!live) return; setErr((e as Error).message); if (++tries > 3) return }
      // Without a token GitHub allows 60 requests an hour, so poll slowly.
      timer = window.setTimeout(tick, G.getToken() ? 8000 : 60000)
    }
    tick()
    return () => { live = false; clearTimeout(timer) }
  }, [conn.repo, conn.branch, sha])
  if (err) return <p className="build"><span>빌드 상태를 가져오지 못했습니다. {err}</span></p>
  if (!run) return sha ? <p className="build busy" role="status"><i />빌드가 시작되기를 기다리는 중입니다.</p> : null
  const state = run.status !== 'completed' ? 'busy' : run.conclusion === 'success' ? 'ok' : 'fail'
  return (
    <div className={`build ${state}`} role="status"><i />
      <span>{state === 'busy' ? '펌웨어를 빌드하는 중입니다. 보통 4분쯤 걸립니다.' : state === 'ok' ? (sha ? '펌웨어가 준비됐습니다.' : `${conn.branch}의 최근 빌드가 성공했습니다.`) : '펌웨어 빌드가 실패했습니다.'}</span>
      {arts.map(a => a.expired ? <span key={a.id}>펌웨어 보관 기간이 지났습니다.</span> : <a key={a.id} className="get" href={G.artifactUrl(conn.repo, run.id, a.id)} target="_blank" rel="noreferrer">펌웨어 받기 ({(a.size / 1024 / 1024).toFixed(1)}MB)</a>)}
      <a href={run.url} target="_blank" rel="noreferrer">{state === 'fail' ? '실패 원인 보기' : '빌드 기록'}</a>
    </div>
  )
}
