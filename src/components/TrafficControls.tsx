'use client';

import { useMemo, useRef, useState } from 'react';
import { Plane, Ship, Camera, X, ArrowUpRight, MapPin } from 'lucide-react';
import type { CctvCamera } from '@/app/api/cctv/types';
import './traffic-controls.css';

type Location = {lat:number; lng:number};
type Listing = Omit<CctvCamera,'lat'|'lng'> & Partial<Location>;
type Controls = {
  cameras?: Listing[]; directory?: Listing[];
  flights?: Location[]; ships?: (Location & {source?:string})[];
  air:boolean; sea:boolean;
  focus:(layer:'flights'|'maritime'|'cctv',point?:Location,zoom?:number)=>void;
};
const networks=['National Highways','Traffic Scotland','Traffic Wales','TrafficWatchNI','TfL'];

export function TrafficControls({cameras,directory,flights,ships,air,sea,focus}:Controls) {
  const panel=useRef<HTMLDialogElement>(null);
  const [source,setSource]=useState(networks[0]);
  const [text,setText]=useState('');
  const [limit,show]=useState(60);
  const [local,setLocal]=useState<Listing[]>([]);
  const [error,setError]=useState(false);
  const uk=useMemo(()=>cameras?.some(c=>c.country==='UK')?
    [...cameras.filter(c=>c.country==='UK'),...(directory??[])]:local,[cameras,directory,local]);
  const query=text.toLowerCase().trim();
  const hits=uk.filter(c=>(!source||c.source===source)&&
    (!query||[c.name,c.city,c.source].join(' ').toLowerCase().includes(query)));
  const baltic=ships?.find(s=>s.source==='Fintraffic / Digitraffic');
  function select(value:string) {setSource(value);setText('');show(60);}
  async function open() {
    panel.current?.showModal();
    if(uk.length) return;
    setError(false);
    try {
      const response=await fetch('/api/cctv?region=uk');
      if(!response.ok) throw new Error();
      const payload=await response.json();
      setLocal([...payload.cameras,...payload.directory]);
    }catch{setError(true);}
  }
  return <div className="traffic-controls">
    <button title="Show commercial aircraft worldwide" onClick={()=>focus('flights',{lat:39,lng:5},2.6)}>
      <Plane size={13}/> Aircraft {air ? flights?.length.toLocaleString()??'…' : 'off'}
    </button>
    <button title="Show reported vessels. Fintraffic / Digitraffic · CC BY 4.0" onClick={()=>
      focus('maritime',baltic?{lat:60,lng:23}:ships?.[0]??{lat:60,lng:23},6.5)}>
      <Ship size={13}/> {baltic&&ships?.every(s=>s.source===baltic.source)?'Baltic ':''}Ships {sea?ships?.length.toLocaleString()??'…':'off'}
    </button>
    <button onClick={open} aria-haspopup="dialog"><Camera size={13}/> UK cameras</button>
    <dialog ref={panel} aria-label="UK road cameras" onKeyDown={e=>e.stopPropagation()}
      onClick={e=>{if(e.target===panel.current) panel.current.close();}}>
      <div className="uk-content">
        <header><h2>UK road cameras</h2><button aria-label="Close camera directory" onClick={()=>panel.current?.close()}><X size={18}/></button></header>
        <div className="uk-networks">
          {networks.map(s=><button key={s} aria-pressed={s===source} onClick={()=>select(s)}>{s} <span>{uk.filter(c=>c.source===s).length}</span></button>)}
          <button aria-pressed={!source} onClick={()=>select('')}>All {uk.length}</button>
        </div>
        <input type="search" aria-label="Search cameras" value={text} onChange={e=>{setText(e.target.value);show(60);}}
          placeholder="Find a road, junction or area"/>
        <p>{source==='Traffic Wales'||source==='TrafficWatchNI'?
          'The public list gives roads and areas only. Open a location to see the official camera view.':
          'Use Map for a reported location. The arrow opens the operator’s camera page. Images can be unavailable.'}</p>
        <div className="uk-list" key={source+query}>
          {hits.slice(0,limit).map(c=><div className="uk-row" key={c.id}>
            <a href={c.external_url||c.feed_url} target="_blank" rel="noopener noreferrer">
              <span>{c.name}<small>{c.city} · {c.source}</small></span><ArrowUpRight size={16}/>
            </a>
            {typeof c.lat==='number'&&typeof c.lng==='number'&&
              <button onClick={()=>{panel.current?.close();focus('cctv',{lat:c.lat!,lng:c.lng!},13);}}><MapPin size={14}/>Map</button>}
          </div>)}
          {hits.length>limit&&<button onClick={()=>show(limit+60)}>Show more · {hits.length-limit} remaining</button>}
          {!hits.length&&<p role="status">{uk.length?'No matching cameras':error?'Camera list unavailable. Close and reopen to retry.':'Reading camera lists…'}</p>}
        </div>
        <small>England locations via AllThePlaces, June 2026 · Traffic Scotland · Welsh Government · DfI Northern Ireland · TfL</small>
      </div>
    </dialog>
  </div>;
}
