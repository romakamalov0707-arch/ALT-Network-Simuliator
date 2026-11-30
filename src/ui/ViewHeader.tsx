import React, { createContext, useContext, useEffect, useRef } from 'react';
import { kk } from '../data/kk';
import { Icon } from './common';

export const NavCtx = createContext<{ back: () => void }>({ back: () => {} });
export const useNav = () => useContext(NavCtx);

export function ViewHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  const { back } = useNav();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus({ preventScroll: true }); }, []);
  return (
    <header className="view-head">
      <button ref={btn} className="btn back-btn" onClick={back}><Icon name="back" />{kk.back}</button>
      <div className="vh-title">
        <h2>{title}</h2>
        {subtitle && <div className="vh-sub">{subtitle}</div>}
      </div>
      <div className="vh-tools">{children}</div>
    </header>
  );
}
