import type { ReactNode } from 'react';
import { go } from './nav';

export const Page = ({ title, back = '', children, foot }: { title: string; back?: string; children: ReactNode; foot?: ReactNode }) => (
  <div className="page">
    <header><button className="back-btn" onClick={() => go(back)} aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button><h1>{title}</h1></header>
    <div className="page-in">{children}</div>
    {foot && <footer>{foot}</footer>}
  </div>
);
