import React, { useEffect, useId, useState } from 'react';
import { fmt, kk } from '../data/kk';

export function Segmented<T extends string>({ value, options, onChange, label, small }: {
  value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string; small?: boolean;
}) {
  return (
    <div className={`seg${small ? ' seg-sm' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.title}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Сырғытпа + дәл мән өрісі + бірлік + «Қалпына келтіру». */
export function NumberField({ label, value, onChange, min, max, step = 1, unit, digits = 2, def, hint, scale = 1, disabled }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string;
  digits?: number; def?: number; hint?: string; scale?: number; disabled?: boolean;
}) {
  const id = useId();
  const shown = value * scale;
  const [text, setText] = useState(String(+shown.toFixed(digits)));
  const [err, setErr] = useState(false);
  useEffect(() => { setText(String(+shown.toFixed(digits))); setErr(false); }, [shown, digits]);
  const commit = (s: string) => {
    const v = parseFloat(s.replace(',', '.').replace('−', '-'));
    if (!Number.isFinite(v) || v < min * scale - 1e-9 || v > max * scale + 1e-9) { setErr(true); return; }
    setErr(false); onChange(v / scale);
  };
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {def !== undefined && Math.abs(def - value) > 1e-12 && (
          <button type="button" className="link-btn" onClick={() => onChange(def)} title={`${kk.reset}: ${fmt(def * scale, digits)}`}>{kk.reset}</button>
        )}
      </div>
      <div className="field-row">
        <input type="range" min={min * scale} max={max * scale} step={step} value={shown} disabled={disabled}
          aria-label={label} onChange={e => onChange(parseFloat(e.target.value) / scale)} />
        <span className="num-wrap">
          <input id={id} className={`num${err ? ' bad' : ''}`} inputMode="decimal" value={text} disabled={disabled}
            onChange={e => setText(e.target.value)} onBlur={e => commit(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); }} aria-invalid={err} />
          {unit && <span className="unit">{unit}</span>}
        </span>
      </div>
      {err && <div className="field-err">{kk.validation.range(label, +(min * scale).toFixed(3), +(max * scale).toFixed(3))}</div>}
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="track" aria-hidden><span className="thumb" /></span>
      <span>{label}</span>
    </label>
  );
}

export function Accordion({ title, children, open, className }: { title: React.ReactNode; children: React.ReactNode; open?: boolean; className?: string }) {
  return (
    <details className={`acc ${className ?? ''}`} open={open}>
      <summary>{title}</summary>
      <div className="acc-body">{children}</div>
    </details>
  );
}

export function Stat({ label, value, sub, tone }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; tone?: 'ok' | 'bad' | 'warn' | 'none' }) {
  return (
    <div className={`stat ${tone ? 'tone-' + tone : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Badge({ ok, yes, no }: { ok: boolean | null; yes?: string; no?: string }) {
  if (ok === null) return <span className="badge badge-none">{kk.na}</span>;
  return <span className={`badge ${ok ? 'badge-ok' : 'badge-bad'}`}>{ok ? '✓ ' : '✕ '}{ok ? (yes ?? kk.meets) : (no ?? kk.fails)}</span>;
}

export function Note({ children, tone = 'info' }: { children: React.ReactNode; tone?: 'info' | 'warn' }) {
  return <div className={`note note-${tone}`} role={tone === 'warn' ? 'alert' : undefined}><span aria-hidden>{tone === 'warn' ? '⚠' : 'ℹ'}</span><div>{children}</div></div>;
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'menu': return <svg {...p}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
    case 'back': return <svg {...p}><path d="M15 18l-6-6 6-6" /></svg>;
    case 'close': return <svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    case 'plus': return <svg {...p}><path d="M12 5v14M5 12h14" /></svg>;
    case 'minus': return <svg {...p}><path d="M5 12h14" /></svg>;
    case 'fit': return <svg {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;
    case 'beam': return <svg {...p}><path d="M12 20V10M12 10l-6-6M12 10l6-6M8 20h8" /></svg>;
    case 'point': return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>;
    case 'move': return <svg {...p}><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></svg>;
    case 'settings': return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
    case 'reset': return <svg {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>;
    case 'file': return <svg {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></svg>;
    case 'map': return <svg {...p}><path d="M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></svg>;
    case 'antenna': return <svg {...p}><path d="M12 10v11M8 21h8M12 10l-4 11M12 10l4 11" /><path d="M8.5 6.5a5 5 0 0 1 7 0M6 4a8.5 8.5 0 0 1 12 0" /></svg>;
    case 'users': return <svg {...p}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6" /></svg>;
    case 'calc': return <svg {...p}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" /></svg>;
    case 'compare': return <svg {...p}><path d="M6 20V10M12 20V4M18 20v-7" /></svg>;
    case 'info': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>;
    case 'building': return <svg {...p}><rect x="5" y="3" width="14" height="18" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2" /></svg>;
    default: return null;
  }
}

export function Modal({ title, children, onClose, actions, wide }: { title: string; children: React.ReactNode; onClose: () => void; actions?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <h2>{title}</h2>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">{actions ?? <button className="btn" onClick={onClose} autoFocus>{kk.close}</button>}</div>
      </div>
    </div>
  );
}

/** Формула жолы: таңба = орнына қойылған мәндер = нәтиже. */
export function Formula({ lhs, expr, subst, result }: { lhs: string; expr?: string; subst?: string; result: string }) {
  return (
    <div className="formula">
      <span className="f-lhs">{lhs}</span>
      {expr && <> = <span className="f-expr">{expr}</span></>}
      {subst && <> = <span className="f-subst">{subst}</span></>}
      {' = '}<b className="f-res">{result}</b>
    </div>
  );
}
