import type { ReactNode } from 'react';
import { midiName } from '../core/theory';

export function Card({ title, children, actions, className }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ''}`}>
      {(title || actions) && <header className="card-h"><h3>{title}</h3><div className="card-actions">{actions}</div></header>}
      <div className="card-b">{children}</div>
    </section>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'accent' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export const note = (m: number, fifths = 0) => midiName(m, fifths);

export function Meter({ value, max = 5 }: { value: number; max?: number }) {
  return <span className="meter" aria-label={`${value} of ${max}`}>{'●'.repeat(value)}<span className="dim">{'○'.repeat(Math.max(0, max - value))}</span></span>;
}

export function fmtTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}
