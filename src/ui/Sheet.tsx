import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** A dialog. `turn` rotates it to face the player who opened it. */
export function Sheet({ title, onClose, turn = 0, wide, children }: { title: string; onClose: () => void; turn?: number; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) { d.showModal(); if (document.activeElement?.classList.contains('close')) (document.activeElement as HTMLElement).blur(); } return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} className={`sheet ${turn ? 'turned' : ''} ${turn % 180 ? 'side-on' : ''} ${wide ? 'wide' : ''}`} style={{ '--turn': `${turn}deg` } as CSSProperties}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button className="close" onClick={onClose} aria-label="Close"><X /></button></header>
        {children}
      </div>
    </dialog>
  );
}
export const X = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg>;

export function Stepper({ value, onChange, min, max, step = 1, show, label }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; show?: (n: number) => string; label: string }) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button onClick={() => set(value - step)} disabled={value <= min} aria-label={`${label}: less`}>&minus;</button>
      <output className="num">{show ? show(value) : value}</output>
      <button onClick={() => set(value + step)} disabled={value >= max} aria-label={`${label}: more`}>+</button>
    </div>
  );
}
