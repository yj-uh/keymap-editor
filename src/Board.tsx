import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Layout } from './layout'
import type { Legend } from './labels'

export const hue = (i: number) => `var(--layer-${i % 8})`

export function Board({ layout, legends, selected, changed, bad, onPick, label }: {
  layout: Layout; legends: Legend[]; selected: Set<number>; changed?: Set<number>; bad?: Set<number>; onPick: (i: number) => void; label: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)
  useEffect(() => {
    const o = new ResizeObserver(e => setWidth(e[0].contentRect.width))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  const W = Math.max(...layout.keys.map(k => k.x + k.w)), H = Math.max(...layout.keys.map(k => k.y + k.h + (k.r ? 0.45 : 0)))
  const u = Math.min(68, Math.max(46, (width - 8) / W))
  return (
    <div className="board-scroll" ref={box}>
      <div className="board" role="group" aria-label={label} style={{ width: W * u, height: H * u }}>
        {layout.keys.map((k, i) => {
          const g = legends[i] ?? { main: '?', tone: 'empty' as const }
          const long = [...g.main].length
          const style: CSSProperties & Record<string, unknown> = {
            left: k.x * u, top: k.y * u, width: k.w * u - 4, height: k.h * u - 4,
            transform: k.r ? `rotate(${k.r}deg)` : undefined, transformOrigin: `${(k.rx - k.x) * u}px ${(k.ry - k.y) * u}px`,
            '--hue': g.layer !== undefined ? hue(g.layer) : undefined, fontSize: u * (long <= 1 ? 0.34 : long <= 4 ? 0.25 : long <= 5 ? 0.2 : 0.155),
          }
          return (
            <button key={i} type="button" style={style} onClick={() => onPick(i)} aria-pressed={selected.has(i)}
              aria-label={`${i + 1}번 키 ${g.main || '아래 레이어 따름'}${g.sub ? `, ${g.sub}` : ''}`}
              className={`cap ${g.tone} ${g.layer !== undefined ? 'hued' : ''} ${selected.has(i) ? 'on' : ''} ${changed?.has(i) ? 'changed' : ''} ${bad?.has(i) ? 'bad' : ''}`}>
              <span className="main">{g.main}</span>
              {g.sub && <span className="sub" style={{ fontSize: Math.max(9.5, u * 0.155) }}>{g.sub}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
