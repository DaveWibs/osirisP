'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import './instruments.css';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { bySymbol, findInstruments, formatPrice, shortcuts, type Instrument, type Quote } from '@/lib/market-lab/instruments';

export type Quotes = Record<string, Quote | undefined>;
type Props = {
  label: string;
  items: Instrument[];
  symbol: string;
  quotes?: Quotes;
  onPick: (symbol: string) => void;
  disabled?: boolean;
};

function Details({ item, quote }: { item: Instrument; quote?: Quote }) {
  return <>
    <b>{item.name} · {item.symbol}</b>
    <span>{item.description}</span>
    <small>{item.source}{quote && ' · Collected '+new Date(quote.observed).toISOString().slice(0,16).replace('T',' ')+' UTC'}</small>
  </>;
}

export function QuoteStrip({ symbol, quotes, onPick }: Pick<Props, 'symbol' | 'onPick'> & { quotes: Quotes }) {
  const [preview, setPreview] = useState('');
  const id = useId();
  return <div className="quote-strip" role="group" aria-label="Frequently used instruments" onKeyDown={e=>{
    if(e.key==='Escape') setPreview('');
  }}>
    {shortcuts.map(key=>{
      const item = bySymbol[key];
      const quote = quotes[key];
      return <div className="quote-shortcut" key={key} onMouseEnter={()=>setPreview(key)} onMouseLeave={()=>setPreview('')}>
        <button type="button" aria-pressed={symbol===key} aria-describedby={id+key}
          onFocus={()=>setPreview(key)} onBlur={()=>setPreview('')} onClick={()=>{setPreview('');onPick(key);}}>
          <span>{item.name}</span>
          <b>{quote ? formatPrice(key,quote.price) : '—'}</b>
        </button>
        <div id={id+key} role="tooltip" className="instrument-tip" hidden={preview!==key}>
          <Details item={item} quote={quote}/>
        </div>
      </div>;
    })}
  </div>;
}

export function InstrumentPicker({ label, items, symbol, quotes, disabled, onPick }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();
  const [query, filter] = useState('');
  const [preview, inspect] = useState('');
  const [tip, show] = useState(false);
  const selected = items.find(item=>item.symbol===symbol)!;
  const matches = findInstruments(items,query);
  const groups = [...new Set(matches.map(item=>item.group))];
  const active = matches.find(item=>item.symbol===preview) ?? matches[0];

  function open() {
    show(false);
    filter('');
    inspect(symbol);
    modal.current?.showModal();
    search.current?.focus();
  }
  function choose(value:string) {
    modal.current?.close();
    if(value!==symbol) onPick(value);
  }
  function navigate(e:KeyboardEvent) {
    if(e.key==='Enter' && e.target===search.current && active) {
      e.preventDefault();
      choose(active.symbol);
      return;
    }
    if(!matches.length || !['ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const list = modal.current!.querySelectorAll<HTMLButtonElement>('.market-option');
    const from = Array.from(list).findIndex(button=>button===e.target);
    const next = from<0 ? (e.key==='ArrowDown' ? 0 : list.length-1) :
      (from+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;
    list[next].focus();
  }
  return <div className="market-picker">
    <span className="picker-label">{label}{!disabled && ' · '+items.length}</span>
    <div className="picker-trigger" onMouseEnter={()=>show(true)} onMouseLeave={()=>show(false)}>
      <button type="button" aria-label={label+' · '+selected.name} aria-haspopup="dialog" disabled={disabled}
        aria-describedby={id} onClick={open} onFocus={()=>show(true)} onBlur={()=>show(false)}
        onKeyDown={e=>{
          if(e.key==='Escape') show(false);
          if(e.key==='ArrowDown') {e.preventDefault();open();}
        }}>
        <span>{selected.name}</span>{!disabled && <ChevronDown size={16}/>}
      </button>
      <div role="tooltip" id={id} className="instrument-tip" hidden={!tip}><Details item={selected} quote={quotes?.[symbol]}/></div>
    </div>
    <dialog className="market-dialog" ref={modal} aria-label={'Choose '+label.toLowerCase()}
      onClick={e=>{if(e.target===modal.current) modal.current.close();}} onClose={()=>show(false)} onKeyDown={navigate}>
      <div className="picker-content">
        <div className="lab-row">
          <h2>{label==='Market' ? 'Historical markets' : 'All instruments'}</h2>
          <button className="lab-icon" type="button" onClick={()=>modal.current?.close()} aria-label="Close selection"><X size={20}/></button>
        </div>
        <label className="instrument-search"><Search size={17}/>
          <input ref={search} type="search" value={query} aria-label="Search instruments"
            placeholder="Search by market, ticker or category" autoComplete="off"
            onChange={e=>{filter(e.target.value);inspect('');}}/>
        </label>
        <div className="picker-body">
          <div className="market-options" key={query}>
            {!matches.length && <p role="status">No match. Try a name, category or symbol.</p>}
            {groups.map(group=><section key={group} aria-label={group}>
              <h3>{group}</h3>
              {matches.filter(item=>item.group===group).map(item=>
                <button key={item.symbol} type="button" className="market-option"
                  aria-pressed={symbol===item.symbol} aria-label={item.name+' · '+item.symbol} aria-describedby={id+item.symbol}
                  data-inspected={active===item} onMouseEnter={()=>inspect(item.symbol)}
                  onFocus={()=>inspect(item.symbol)} onClick={()=>choose(item.symbol)}>
                  {symbol===item.symbol && <Check size={15}/>}
                  <span>{item.name}</span><small>{item.symbol}</small>
                  <span className="option-explanation" id={id+item.symbol}>{item.description} {item.source}</span>
                </button>)}
            </section>)}
          </div>
          <div className="instrument-preview">
            {active && <>
              <small>{active.group}</small>
              <h3>{active.name}</h3>
              {quotes && <strong>{quotes[active.symbol] ? formatPrice(active.symbol,quotes[active.symbol]!.price) : 'Awaiting quote'}</strong>}
              <p>{active.description}</p>
              <small>{active.symbol} · {active.source}</small>
              {quotes?.[active.symbol] && <small>Collected {new Date(quotes[active.symbol]!.observed).toISOString().slice(0,16).replace('T',' ')} UTC</small>}
            </>}
          </div>
        </div>
      </div>
    </dialog>
  </div>;
}
