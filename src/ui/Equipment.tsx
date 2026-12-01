// Жабдық суреттері/сызбалары, интерактивті архитектура және термин түсіндірмелері.
import React, { useEffect, useRef, useState } from 'react';
import type { EquipmentImage, EquipmentInfo } from '../data/equipment';
import { TERMS } from '../data/glossary';
import { TECH_COLOR } from './colors';
import { kk } from '../data/kk';

export function Photo({ img }: { img: EquipmentImage }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <figure className="photo">
      <img src={img.src} alt={img.caption} loading="lazy" onError={() => setOk(false)} />
      <figcaption>{img.caption} · <a href={img.sourceUrl} target="_blank" rel="noreferrer noopener">{img.source}</a></figcaption>
    </figure>
  );
}

/** Ресми фото болмаған жабдыққа арналған қолтаңбалы 2D сызба (нақты сурет емес). */
export function Schematic({ kind, tech, active = true }: { kind: 'dot4442' | 'dot4479' | 'kathrein'; tech: 'LTE' | 'NR'; active?: boolean }) {
  const col = TECH_COLOR[tech];
  if (kind === 'kathrein') {
    return (
      <figure className="schem">
        <svg viewBox="0 0 220 300" role="img" aria-label="Kathrein 80010682 сызбасы">
          <rect x={80} y={14} width={60} height={240} rx={10} fill="#F4F7FB" stroke="#9AA7B5" strokeWidth={2} />
          {Array.from({ length: 8 }, (_, i) => <g key={i}><line x1={92} y1={34 + i * 27} x2={128} y2={34 + i * 27 + 14} stroke="#C9D5E2" strokeWidth={2} /><line x1={128} y1={34 + i * 27} x2={92} y2={34 + i * 27 + 14} stroke="#C9D5E2" strokeWidth={2} /></g>)}
          {[96, 106, 116, 126].map(x => <rect key={x} x={x - 3} y={254} width={6} height={12} fill="#536579" />)}
          <line x1={160} y1={14} x2={160} y2={254} stroke="#155BB8" strokeDasharray="3 3" />
          <text x={166} y={140} fontSize={11} fill="#10243A">≈1,4 м*</text>
          <text x={110} y={284} fontSize={11} fill="#536579" textAnchor="middle">4 порт · 7-16 · 65° · 0–12° еңкею</text>
        </svg>
        <figcaption>Kathrein 80010682 — {kk.scheme.toLowerCase()} (ресми сурет табылмады; *өлшем шартты)</figcaption>
      </figure>
    );
  }
  const label = kind === 'dot4442' ? 'Radio Dot 4442 (LTE B3)' : 'Radio Dot 4479 (NR n78)';
  return (
    <figure className="schem">
      <svg viewBox="0 0 240 200" role="img" aria-label={`${label} сызбасы`}>
        <line x1={20} y1={30} x2={220} y2={30} stroke="#9AA7B5" strokeWidth={3} />
        <text x={22} y={22} fontSize={10} fill="#536579">төбе</text>
        <rect x={108} y={30} width={24} height={10} fill="#C9D5E2" />
        <ellipse cx={120} cy={60} rx={62} ry={18} fill="#FFFFFF" stroke="#9AA7B5" strokeWidth={2} />
        <path d="M58 60 Q120 98 182 60" fill="#F4F7FB" stroke="#9AA7B5" strokeWidth={2} />
        <circle cx={120} cy={70} r={4} fill={active ? col : '#B7C1CC'} />
        {active && [26, 44, 62].map((r, i) => (
          <path key={r} d={`M${120 - r} ${90 + r * 0.4} Q120 ${100 + r * 1.1} ${120 + r} ${90 + r * 0.4}`} fill="none" stroke={col} strokeWidth={2} className="wave" style={{ animationDelay: `${i * 0.4}s` }} />
        ))}
        <text x={120} y={190} fontSize={11} fill="#536579" textAnchor="middle">{label} · {kk.scheme}</text>
      </svg>
      <figcaption>{label}: ресми фото табылмады — {kk.scheme.toLowerCase()}, нақты сурет емес</figcaption>
    </figure>
  );
}

export function EquipmentVisual({ info, tech, active }: { info: EquipmentInfo; tech: 'LTE' | 'NR'; active?: boolean }) {
  return (
    <div className="eq-visual">
      {info.images.map(img => <Photo key={img.src} img={img} />)}
      {info.schematic && <Schematic kind={info.schematic} tech={tech} active={active} />}
    </div>
  );
}

/** Жабдық сипаттамасы: мақсаты, принципі, негізгі сипаттамалары, таңдау себебі. */
export function EquipmentFacts({ info }: { info: EquipmentInfo }) {
  return (
    <div className="facts">
      <section><h5>Мақсаты</h5><p>{info.purpose}</p></section>
      <section><h5>Жұмыс принципі</h5><p>{info.principle}</p></section>
      <section><h5>Негізгі сипаттамалары (өндіруші)</h5><ul>{info.vendorSpecs.map(s => <li key={s}>{s}</li>)}</ul></section>
      <section><h5>Неліктен таңдалды</h5><p>{info.why}</p></section>
      <details className="facts-more">
        <summary>Модельде қабылданған шартты мәндер</summary>
        <ul>{info.modelParams.map(s => <li key={s}>{s}</li>)}</ul>
        <p className="muted small">Дереккөздер: {info.sources.join('; ')}.</p>
      </details>
    </div>
  );
}

/** «?» белгісі: терминнің қысқа түсіндірмесі. */
export function Hint({ term, label }: { term: keyof typeof TERMS | string; label?: string }) {
  const t = TERMS[term];
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  if (!t) return null;
  return (
    <span className="hint" ref={ref}>
      <button type="button" className="hint-btn" aria-expanded={open} aria-label={`Түсіндірме: ${t.title}`} onClick={() => setOpen(!open)}>{label ?? '?'}</button>
      {open && (
        <span className="hint-pop" role="dialog" aria-label={t.title}>
          <b>{t.title}</b>
          <span>{t.text}</span>
          {t.example && <span className="muted">Мысал: {t.example}</span>}
        </span>
      )}
    </span>
  );
}
