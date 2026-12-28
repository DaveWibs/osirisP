// Fintraffic / Digitraffic, CC BY 4.0. Reports are observations in the
// provider's coverage area only. Never extrapolate a vessel's position.
const maxAge=600_000;
type Position = { mmsi:number; id:number; lat:number; lng:number; timestamp:number;
  name:string; type:string; heading?:number; speed?:number; destination?:string; source:string };
type Info = { mmsi:number; name?:string; shipType?:number; destination?:string };
type Feature = {
  mmsi?:number; geometry?:{type?:string;coordinates?:number[]};
  properties?:{mmsi?:number;timestampExternal?:number;sog?:number;cog?:number;heading?:number};
};
const clean = (s:unknown) => typeof s==='string' ? s.replace(/[^\p{L}\p{N} ./()-]/gu,'').trim().slice(0,80) : '';
export function balticPositions(features:Feature[],meta:Info[],now:number) {
  const info=new Map(meta.filter(Boolean).map(m=>[m.mmsi,m]));
  const result=new Map<number,Position>();
  for(const f of features) {
    const p=f?.properties;
    if(!p || f.geometry?.type!=='Point' || !Array.isArray(f.geometry.coordinates)) continue;
    const [lng,lat]=f.geometry.coordinates;
    const mmsi=p.mmsi??f.mmsi;
    const timestamp=p.timestampExternal;
    if(typeof mmsi!=='number'||!Number.isInteger(mmsi)||mmsi<100000000||mmsi>999999999||
      typeof timestamp!=='number'||!Number.isFinite(timestamp)||timestamp>now||timestamp<=now-maxAge||
      !Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180||
      (result.get(mmsi)?.timestamp??0)>=timestamp) continue;
    const m=info.get(mmsi);
    const code=m?.shipType??0;
    const type=code>=80&&code<90?'tanker':code>=70&&code<80?'cargo':code>=60&&code<70?'passenger':'vessel';
    const heading=[p.heading,p.cog].find(h=>typeof h==='number'&&h>=0&&h<360);
    const speed=typeof p.sog==='number'&&p.sog>=0&&p.sog<102.3?p.sog:undefined;
    result.set(mmsi,{mmsi,id:mmsi,lat,lng,timestamp,name:clean(m?.name)||String(mmsi),
      destination:clean(m?.destination),type,speed,heading,source:'Fintraffic / Digitraffic'});
  }
  return [...result.values()];
}

let records:Position[]=[];
let metadata:Info[]=[];
let next=0;
let refreshInfo=0;
let pending:Promise<void>|undefined;
async function request(path:'locations'|'vessels') {
  const r=await fetch('https://meri.digitraffic.fi/api/ais/v1/'+path,{
    headers:{'Digitraffic-User':'OSIRIS/1.0 github.com/DaveWibs/osirisP'},
    redirect:'error',signal:AbortSignal.timeout(9000),cache:'no-store',
  });
  if(!r.ok) throw new Error('Digitraffic HTTP '+r.status);
  return r.json();
}
async function update(now:number) {
  next=now+60_000;
  const [positions,info]=await Promise.allSettled([request('locations'),now>=refreshInfo?request('vessels'):undefined]);
  if(info.status==='fulfilled'&&Array.isArray(info.value)) {
    metadata=info.value;
    refreshInfo=now+900_000;
  }
  if(positions.status==='fulfilled'&&Array.isArray(positions.value?.features))
    records=balticPositions(positions.value.features,metadata,Date.now());
}
export async function recentBaltic() {
  const now=Date.now();
  if(now>=next && !pending) pending=update(now).finally(()=>{pending=undefined;});
  await pending;
  return records.filter(r=>r.timestamp>Date.now()-maxAge);
}
