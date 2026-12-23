export interface Conn { repo: string; branch: string; path: string }
export interface Run { id: number; name: string; status: string; conclusion: string | null; url: string; path: string }
export interface Artifact { id: number; name: string; size: number; expired: boolean }

const KEY = 'keymap-editor:token'
const store = { get: (s: Storage) => { try { return s.getItem(KEY) } catch { return null } } }
export const getToken = () => store.get(sessionStorage) ?? store.get(localStorage) ?? ''
export function setToken(token: string, remember: boolean) {
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); if (token) (remember ? localStorage : sessionStorage).setItem(KEY, token) } catch { /* private mode */ }
}

export class GithubError extends Error { constructor(m: string, public status: number) { super(m) } }

async function api<T>(path: string, init: RequestInit = {}, token = getToken()): Promise<T> {
  let r: Response
  try {
    r = await fetch('https://api.github.com' + path, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } })
  } catch { throw new GithubError('GitHub에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.', 0) }
  if (r.ok) return r.json()
  const msg = (await r.json().catch(() => ({})))?.message ?? ''
  if (r.status === 401) throw new GithubError('토큰이 만료되었거나 올바르지 않습니다. GitHub 연결에서 새 토큰을 넣어 주세요.', 401)
  if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') throw new GithubError('GitHub 요청 한도를 넘었습니다. 토큰을 연결하거나 한 시간 뒤에 다시 시도해 주세요.', 403)
  if (r.status === 403) throw new GithubError('이 토큰으로는 할 수 없는 작업입니다. Contents 권한이 Read and write인지 확인해 주세요.', 403)
  if (r.status === 404) throw new GithubError('찾을 수 없습니다. repo 이름, 브랜치, 토큰 권한을 확인해 주세요.', 404)
  if (r.status === 409) throw new GithubError('불러온 뒤에 GitHub의 키맵이 바뀌었습니다. 덮어쓰지 않도록 멈췄습니다.', 409)
  throw new GithubError(`GitHub 오류 (${r.status}) ${msg}`, r.status)
}

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/')
const decode = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)))
const encode = (s: string) => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b) }

export const repoInfo = (repo: string, token?: string) => api<{ default_branch: string; permissions?: { push: boolean } }>(`/repos/${repo}`, {}, token)
export const branches = async (repo: string) => (await api<{ name: string }[]>(`/repos/${repo}/branches?per_page=100`)).map(b => b.name)
export const keymapFiles = async (repo: string, branch: string) => (await api<{ name: string; path: string }[]>(`/repos/${repo}/contents/config?ref=${encodeURIComponent(branch)}`)).filter(f => /\.(keymap|json)$/.test(f.name)).map(f => f.path)

export async function readFile(repo: string, path: string, branch: string) {
  const f = await api<{ content: string; sha: string }>(`/repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(branch)}`)
  return { text: decode(f.content), sha: f.sha }
}

export async function commit(c: Conn, text: string, sha: string, message: string) {
  const r = await api<{ content: { sha: string }; commit: { sha: string } }>(`/repos/${c.repo}/contents/${enc(c.path)}`, { method: 'PUT', body: JSON.stringify({ message, content: encode(text), sha, branch: c.branch }) })
  return { sha: r.content.sha, commit: r.commit.sha }
}

export async function createBranch(repo: string, name: string, from: string) {
  const ref = await api<{ object: { sha: string } }>(`/repos/${repo}/git/ref/heads/${enc(from)}`)
  await api(`/repos/${repo}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${name}`, sha: ref.object.sha }) })
}

export async function runs(repo: string, q: { sha?: string; branch?: string }): Promise<Run[]> {
  const s = q.sha ? `head_sha=${q.sha}` : `branch=${encodeURIComponent(q.branch!)}`
  const r = await api<{ workflow_runs: any[] }>(`/repos/${repo}/actions/runs?${s}&per_page=20`)
  return r.workflow_runs.map(w => ({ id: w.id, name: w.name, status: w.status, conclusion: w.conclusion, url: w.html_url, path: w.path }))
}
export const artifacts = async (repo: string, run: number): Promise<Artifact[]> => (await api<{ artifacts: any[] }>(`/repos/${repo}/actions/runs/${run}/artifacts`)).artifacts.map(a => ({ id: a.id, name: a.name, size: a.size_in_bytes, expired: a.expired }))
// github.com serves the zip to a signed-in browser; the API route redirects to storage that scripts may not read.
export const artifactUrl = (repo: string, run: number, id: number) => `https://github.com/${repo}/actions/runs/${run}/artifacts/${id}`
