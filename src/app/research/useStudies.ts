import { useEffect, useState } from 'react';
import { priority } from '@/lib/market-lab/comparison';
import { study, type History, type Selection, type Study } from '@/lib/market-lab/study';

export type Archive = History & {sources:{id:string;name:string;status:string;updated:string|null}[]};
export type Results = Partial<Record<number, Study>>;

// Group selection is stable across horizon switches. The replay can therefore
// finish all the rows even when the reader changes the current horizon.
export function useStudies(selection: Selection, revision: number) {
  const [data, setData] = useState<{market:string; revision:number; archive:Archive}>();
  const [batch, setBatch] = useState<{selection:Selection; archive:Archive; results:Results}>();
  const [error, setError] = useState('');
  const {market} = selection;
  const archive = data?.market === market && data.revision === revision ? data.archive : undefined;

  useEffect(()=>{
    const ctrl = new AbortController();
    async function load() {
      setError('');
      try {
        const response = await fetch('/api/v1/markets/research?market='+market, {signal:ctrl.signal, cache:'no-store'});
        if (!response.ok) throw new Error();
        const archive = await response.json();
        if (!ctrl.signal.aborted) setData({market,revision,archive});
      } catch {
        if(!ctrl.signal.aborted) setError('Cannot read the archive. Refresh to retry or inspect Sources.');
      }
    }
    void load();
    return ()=>ctrl.abort();
  },[market,revision]);

  useEffect(()=>{
    if (!archive) return;
    const history = archive;
    let stopped = false;
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function insert(result: Study) {
      if (stopped) return;
      setBatch(prev => {
        const earlier = prev?.selection===selection && prev.archive===archive ? prev.results : {};
        return {selection,archive:history,results:{...earlier,[result.selection.horizon]:result}};
      });
    }
    function fallback() {
      worker?.terminate();
      const remaining = priority(market,selection.horizon);
      function run() {
        const horizon = remaining.shift();
        if (stopped || !horizon) return;
        try {
          insert(study(history, {...selection,horizon}));
          timer = setTimeout(run, 20);
        } catch { setError('Could not calculate this study. Refresh to retry.'); }
      }
      timer = setTimeout(run, 20);
    }
    try {
      worker = new Worker(new URL('./replay.worker.ts', import.meta.url), {type:'module'});
      worker.onmessage = (event:MessageEvent<Study>)=>insert(event.data);
      worker.onerror = event=>{event.preventDefault(); if(!stopped) fallback();};
      worker.postMessage({archive,selection});
    } catch { fallback(); }
    return () => { stopped=true; worker?.terminate(); clearTimeout(timer); };
  },[archive,selection,market]);

  const results: Results = batch?.selection===selection && batch.archive===archive ? batch.results : {};
  return {archive, results, error};
}
