import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Standing } from '../rules/engine';
import type { Game } from '../rules/types';
import { color, paint } from './look';

/** Running totals, one line per player in their own color, named at the end of the line. Lower is better. */
export function TotalsChart({ g, st }: { g: Game; st: Standing }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const n = st.history.length;
  if (!n) return null;
  const H = 280;
  const L = 40, R = 96, T = 14, B = 30;
  const series = g.seats.map((s, i) => ({ s, i, v: [0, ...st.history.map((r) => r[i].total)] }));
  const all = series.flatMap((x) => x.v);
  const top = Math.max(10, ...all);
  const low = Math.min(0, ...all);
  const step = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((k) => (top - low) / k <= 5) ?? 2000;
  const max = Math.ceil(top / step) * step;
  const min = Math.floor(low / step) * step;
  const x = (r: number) => L + ((w - L - R) * r) / n;
  const y = (v: number) => T + ((H - T - B) * (max - v)) / (max - min);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, k) => min + k * step);
  const every = Math.ceil(n / Math.max(1, Math.floor((w - L - R) / 28)));
  // Names sit at the line ends, nudged apart so none overlap.
  const labels = series.map((q) => ({ ...q, y: y(q.v[n]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) labels[k].y = Math.max(labels[k].y, labels[k - 1].y + 17);
  const over = labels[labels.length - 1].y - (H - B + 4);
  if (over > 0) for (let k = labels.length - 1, limit = H - B + 4; k >= 0; k--, limit -= 17) labels[k].y = Math.min(labels[k].y, limit);
  const point = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(n, Math.round(((px - L) / (w - L - R)) * n))));
  };
  return (
    <div className="chart" ref={box} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
      <svg width={w} height={H} role="img" aria-label="Running totals by round. The table above has the same numbers.">
        {ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="#ffffff22" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {Array.from({ length: n + 1 }, (_, r) => r).filter((r) => r % every === 0).map((r) => <text key={r} x={x(r)} y={H - 8} textAnchor="middle">{r}</text>)}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#fff8" />}
        {series.map(({ s, i, v }) => (
          <g key={i}>
            <path d={v.map((q, r) => `${r ? 'L' : 'M'}${x(r)} ${y(q)}`).join('')} fill="none" stroke={color(s.color).bg} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(at ?? n)} cy={y(v[at ?? n])} r="5.5" fill={color(s.color).bg} stroke="#08070c" strokeWidth="2" />
          </g>
        ))}
        {labels.map(({ s, i, y: ly }) => <g key={i}><rect x={w - R + 10} y={ly - 5} width="10" height="10" rx="3" fill={color(s.color).bg} /><text className="name" x={w - R + 25} y={ly + 4}>{s.name.length > 9 ? s.name.slice(0, 8) + '…' : s.name}</text></g>)}
      </svg>
      {at !== null && (
        <div className="tip" style={{ left: Math.max(0, Math.min(w - 150, x(at) + 12)) }}>
          <b>{at ? `After round ${at}` : 'Start'}</b>
          {[...series].sort((a, b) => a.v[at] - b.v[at]).map(({ s, i, v }) => <span key={i} style={paint(s.color)}><i />{s.name}<em>{v[at]}</em></span>)}
        </div>
      )}
    </div>
  );
}
