'use client';

import Link from 'next/link';
import { useRef, useSyncExternalStore, type ReactNode } from 'react';
import { MessageSquareText, Moon, Sun, X } from 'lucide-react';
import './lab.css';

const themeKey = 'osiris.report.theme';
function darkMode() {
  try { return localStorage.getItem(themeKey) === 'dark'; }
  catch { return false; }
}
function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(themeKey, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(themeKey, listener);
  };
}
const routes = [['/', 'Map'], ['/market-lab', 'Market lab'], ['/research', 'Research'], ['/worldstate', 'Sources']];

export function Dashboard({ current, children, ask, status }: {
  current: 'Research' | 'Market lab';
  children: ReactNode;
  ask: ReactNode;
  status?: ReactNode;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const dark = useSyncExternalStore(subscribe, darkMode, () => false);
  function toggle() {
    try { localStorage.setItem(themeKey, dark ? 'light' : 'dark'); }
    catch { return; }
    window.dispatchEvent(new Event(themeKey));
  }
  return <div className="lab" data-theme={dark ? 'dark' : 'light'}>
    <header className="lab-header">
      <nav className="lab-wrap" aria-label="OSIRIS">
        <Link className="lab-brand" href="/" aria-label="OSIRIS home map">
          <svg viewBox="0 0 50 32" width="35" height="23" aria-hidden="true">
            <path stroke="currentColor" strokeWidth="2.6" fill="none" d="M2 13Q17 0 34 10T48 8M5 16Q18 7 35 16Q25 26 5 16L7 29M30 21Q36 29 44 21"/>
            <circle fill="currentColor" cx="19" cy="16" r="5"/>
          </svg>OSIRIS
        </Link>
        <div className="lab-links">{routes.map(([href,label]) =>
          <Link key={href} href={href} aria-current={current===label?'page':undefined}>{label}</Link>)}</div>
        <div className="lab-tools">
          {status && <span className="lab-status">{status}</span>}
          <button className="lab-icon" aria-label="Dark theme" title="Toggle light and dark" aria-pressed={dark} onClick={toggle}>
            {dark ? <Sun size={17}/> : <Moon size={17}/>}
          </button>
          <button className="ask-toggle" onClick={()=>panel.current?.showModal()} aria-haspopup="dialog">
            <MessageSquareText size={16}/> Ask OSIRIS
          </button>
        </div>
      </nav>
    </header>
    <main className="lab-wrap">{children}</main>
    <dialog ref={panel} className="lab-dialog" aria-label="Ask OSIRIS"
      onClick={e=>{if(e.target===panel.current) panel.current?.close();}}>
      <div className="lab-panel">
        <button className="lab-icon lab-close" aria-label="Close Ask OSIRIS" onClick={()=>panel.current?.close()}><X size={20}/></button>
        {ask ?? <p role="status">Ask OSIRIS will be ready when this study loads.</p>}
      </div>
    </dialog>
  </div>;
}
