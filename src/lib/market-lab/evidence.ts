import { duration, type Study } from './study';

const signed=(n:number,unit=' pp',precision=3)=>(n>0?'+':'')+n.toFixed(precision)+unit;

// The model interprets the exact same figures the user sees. Keep the
// separate absolute-move metric out of ordinary return questions.
export function measuredEvidence(result:Pick<Study,'selection'|'stats'|'models'|'trials'>) {
  const {stats,selection:s,models,trials}=result;
  const summary=[s.market+' · '+duration(s.market,s.horizon)+' · '+trials.length+' forecasts'];
  if(stats) {
    summary.push(stats.n+' pairs. Mean return after reports '+signed(stats.event,'%')+
      ' versus '+signed(stats.control,'%')+' for controls.');
    summary.push('Mean return difference '+signed(stats.mean)+'. Median difference '+signed(stats.median)+'.');
    summary.push(stats.interval?'Approximate 95% interval '+signed(stats.interval[0])+' to '+signed(stats.interval[1])+'.':
      'Too few matches or months for an interval.');
  } else summary.push('No matched windows.');
  if(models.length) {
    const gain=models[1].mae-models[0].mae;
    summary.push('Adding the signal '+(gain>0?'reduced':gain<0?'increased':'did not change')+
      ' ridge forecast error (MAE)'+(gain?' by '+Math.abs(gain).toFixed(5)+' pp':'')+'.');
  }
  return summary.join('\n');
}

export function includeMagnitude(question:string) {
  return /\b(volatil\w*|absolute (?:return|move\w*|change)|magnitude|size of (?:the )?move\w*|swing\w*)\b/i.test(question);
}
