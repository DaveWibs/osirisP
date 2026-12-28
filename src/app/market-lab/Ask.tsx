'use client';

import { useState, type ReactNode } from 'react';
import { includeMagnitude } from '@/lib/market-lab/evidence';
import { ArrowUpRight, Send } from 'lucide-react';

export function Ask({ summary, magnitude, initialQuestion='', suggest }: { summary: {symbol:string;scored:number;measuredResults?:string}; magnitude?:number; initialQuestion?:string; suggest?:(question:string)=>ReactNode }) {
  const [question, setQuestion] = useState(initialQuestion);
  const [answer, setAnswer] = useState('');
  const [sending, setSending] = useState(false);
  async function ask() {
    setSending(true);
    setAnswer('');
    const snapshot=magnitude!=null && includeMagnitude(question)
      ? {...summary,changeInMeanAbsoluteMovePP:magnitude} : summary;
    try {
      const response = await fetch('/api/v1/markets/ask', {method:'POST',
        headers:{'content-type':'application/json','x-osiris-lab':'1'},body:JSON.stringify({question,summary:snapshot})});
      const data = await response.json();
      setAnswer(data.answer ?? data.error);
    } catch { setAnswer('Could not reach Ask OSIRIS. Please try again.'); }
    finally { setSending(false); }
  }
  return <section className="lab-card">
    <div className="lab-row"><h2>Ask OSIRIS</h2><small>OpenAI</small></div>
    <p>Ask about this {summary.symbol} run. Only your question and a summary of the selected results go to OpenAI.</p>
    <button className="prompt" onClick={()=>setQuestion(summary.scored ? 'Does the selected signal reduce forecast error compared with the baselines? Explain the evidence and limits.' : 'What data do I still need to test this forecast?')}>
      {summary.scored ? 'Does this signal help?' : 'What data is still missing?'} <ArrowUpRight size={14}/>
    </button>
    <form onSubmit={event=>{event.preventDefault();void ask();}}>
      <textarea aria-label="Question about the results" placeholder="Ask about accuracy, signals or coverage…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={800} required rows={3}/>
      {suggest?.(question)}
      <button className="accent" disabled={sending || !question.trim()}><Send size={15}/>{sending?'Asking…':'Ask about this run'}</button>
    </form>
    {summary.measuredResults && (sending||answer) && <div className="research-note">
      <b>Measured by OSIRIS</b><p className="reply">{summary.measuredResults}</p>
    </div>}
    <p aria-live="polite" className="reply">{answer}</p>
  </section>;
}
