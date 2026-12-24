import type { CSSProperties, ReactNode } from 'react';
import { get } from '../data/store';
import { phaseCards, phaseLines, phaseSize, phaseText } from '../rules/phases';
import type { Phase, Seat } from '../rules/types';

export const COLORS: Record<string, { name: string; bg: string; text: string; deep: string }> = {
  red: { name: 'Red', bg: '#e2323f', text: '#fff', deep: '#c4202d' },
  blue: { name: 'Blue', bg: '#1b6fd8', text: '#fff', deep: '#1b6fd8' },
  yellow: { name: 'Yellow', bg: '#ffc91f', text: '#1b1626', deep: '#8a6200' },
  green: { name: 'Green', bg: '#16874b', text: '#fff', deep: '#16874b' },
  purple: { name: 'Purple', bg: '#7a3cc4', text: '#fff', deep: '#7a3cc4' },
  orange: { name: 'Orange', bg: '#f0701a', text: '#1b1626', deep: '#b84c05' },
  pink: { name: 'Pink', bg: '#d63a8c', text: '#fff', deep: '#b32a72' },
  teal: { name: 'Teal', bg: '#0f7f88', text: '#fff', deep: '#0f7f88' },
};
export const GRAPHICS: Record<string, { name: string; art: ReactNode }> = {
  sun: { name: 'Sun', art: <circle cx="85" cy="15" r="45" /> },
  stripes: { name: 'Stripes', art: <path d="M0 60 60 0h30L0 90zM30 100 100 30v30l-40 40z" /> },
  rays: { name: 'Rays', art: <path d="M50 50 0 20V0h12zM50 50 40 0h25zM50 50 100 0v25zM50 50 100 55v28zM50 50 80 100H52zM50 50 25 100H0z" /> },
  hills: { name: 'Hills', art: <path d="M0 70Q25 45 50 70T100 70V100H0z" /> },
  moon: { name: 'Moon', art: <circle cx="10" cy="90" r="55" /> },
  corner: { name: 'Corner', art: <path d="M60 0h40v100z" /> },
  steps: { name: 'Steps', art: <path d="M0 100V80h20V60h20V40h20V20h20V0h20v100z" /> },
  plain: { name: 'Plain', art: null },
};
export const color = (id: string) => COLORS[id] ?? COLORS.blue;
export const paint = (id: string) => ({ '--c': color(id).bg, '--t': color(id).text, '--p': color(id).deep }) as CSSProperties;
export const Art = ({ id }: { id: string }) => (
  <svg className="art" viewBox="0 0 100 100" preserveAspectRatio="none" fill="#fff" aria-hidden="true">{GRAPHICS[id]?.art}</svg>
);

/** The player's photo, or their first letter. */
export function Avatar({ profileId, name, colorId }: { profileId: string | null; name: string; colorId: string }) {
  const photo = profileId ? get('profile', profileId)?.photo : null;
  return photo ? <img className="av" src={photo} alt="" draggable={false} /> : (
    <svg className="av" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="#fff" />
      <text x="20" y="28" textAnchor="middle" fontSize="23" fontFamily='"Lilita One",Impact,sans-serif' fill={color(colorId).deep}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</text>
    </svg>
  );
}
export const SeatAvatar = ({ seat }: { seat: Seat }) => <Avatar profileId={seat.profileId} name={seat.name} colorId={seat.color} />;

const CARD = ['var(--red)', 'var(--blue)', 'var(--green)', 'var(--yellow)'];
export const cardColor = (i: number) => ({ background: CARD[i], color: i === 3 ? '#1b1626' : '#fff' });
export const MiniCards = ({ phase }: { phase: Phase }) => phaseCards(phase).map((g, i) => (
  <span className="g" key={i}>{g.map((c, j) => <span className="mc num" key={j} style={cardColor(c.color)}>{c.text}</span>)}</span>
));

/** Breaks long wording so the longest line stays short enough to print big. */
export function bigLines(p: Phase): string[] {
  const many = p.length > 1;
  return phaseLines(p, many).flatMap((line, i) => {
    const out: string[] = [];
    for (const word of ((i ? '+ ' : '') + (i ? line[0].toLowerCase() + line.slice(1) : line)).split(' ')) {
      const last = out[out.length - 1];
      if (last !== undefined && (last + ' ' + word).length <= (many ? 18 : 13)) out[out.length - 1] = last + ' ' + word;
      else out.push(word);
    }
    return out;
  });
}

/** The biggest thing on the tile: which phase, and what it takes. */
export function Hero({ phase, number, children }: { phase: Phase; number: number; children?: ReactNode }) {
  const lines = bigLines(phase);
  const long = Math.max(...lines.map((l) => l.length));
  return (
    <div className="hero" role="group" aria-label={`Phase ${number}: ${phaseText(phase)}`}>
      <div className="ht">
        <div className="hn">Phase<span className="num">{number}</span></div>
        <div className="hw" style={{ '--lines': lines.length, '--long': long } as CSSProperties}>{lines.map((l, i) => <span key={i}>{l}</span>)}</div>
      </div>
      <div className="hm" style={{ '--k': phaseSize(phase), '--gs': phase.length - 1 } as CSSProperties}><MiniCards phase={phase} /></div>
      {children}
    </div>
  );
}

/** The same facts in one row, for states that need the space (actions, scoring). */
export const PhaseStrip = ({ phase, number, right }: { phase: Phase; number: number; right?: ReactNode }) => (
  <div className="phase" style={{ '--k': phaseSize(phase) } as CSSProperties}>
    <div className="n">Phase<span className="num">{number}</span></div>
    <div className="w">{phaseText(phase, phase.length > 1)}<div className="minis"><MiniCards phase={phase} /></div></div>
    {right}
  </div>
);
