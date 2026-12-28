// Regenerate link metadata only. Never download or publish CCTV imagery.
// node tools/build-uk-cameras.mjs [local directory of public listing fixtures]
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { join } from 'node:path';
const local=process.argv[2];
async function listing(file,url) {
  if(local) return readFile(join(local,file),'utf8');
  await wait(900);
  const response=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{'User-Agent':'OSIRIS-UK/1.0 (+https://github.com/DaveWibs/osirisP)'}});
  if(!response.ok) throw new Error(file+' returned '+response.status);
  return response.text();
}
const clean=name=>name.replace(/&amp;/g,'&').replace(/&#0*39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const rows={england:[],scotland:[],wales:[],ni:[]};
const england=JSON.parse(await listing('atpe.geojson','https://data.alltheplaces.xyz/runs/latest/output/traffic_england_gb.geojson'));
for (const {properties:p,geometry:g} of england.features) {
  const id=p.website?.match(/^https?:\/\/public\.highwaystrafficcameras\.co\.uk\/cctvpublicaccess\/html\/(\d+)\.html$/)?.[1];
  if(id && p.name && g?.type==='Point') rows.england.push([id,clean(p.name),g.coordinates[1],g.coordinates[0]]);
}
for (const r of JSON.parse(await listing('scot.json','https://www.traffic.gov.scot/tsis/cameras')).results) {
  if(/^\d+$/.test(r.sid) && r.title) rows.scotland.push([r.sid,clean(r.title),Number(r.lat),Number(r.lng),r.region]);
}
const wales=await listing('wroad.html','https://traffic.wales/road-cameras');
const roads=new Set(Array.from(wales.matchAll(/href="\/cctv-cameras\/([am]\d+m?)"/g),m=>m[1]));
for (const road of roads) {
  const html=await listing('w'+road.toUpperCase()+'.html','https://traffic.wales/cctv-cameras/'+road);
  for(const [,id,name] of html.matchAll(/<div id="(TS\w+)" class="camera camera--teaser">[\s\S]*?<img [^>]+alt="([^"]+)"/g))
    rows.wales.push([id,clean(name).replace(/ Camera$/,''),road]);
}
const ni=await listing('ni.html','https://trafficwatchni.com/twni/cameras');
for(const block of ni.split('<div class="camera-group-name">').slice(1)) {
  const region=clean(block.split('<')[0]);
  for(const [,id,name] of block.matchAll(/href="\/twni\/cameras\/static\?id=(\d+)">\s*<span class="cctv-truncated-text">([^<]+)<\/span>/g))
    rows.ni.push([id,clean(name),region]);
}
for(const [provider,items] of Object.entries(rows)) {
  rows[provider]=[...new Map(items.map(item=>[item[0],item])).values()];
  if(!rows[provider].length || items.some(([,name,lat,lon])=>!name || name.length>175 ||
     (['england','scotland'].includes(provider) && !(lat>=49&&lat<=61&&lon>=-9&&lon<=2)))) throw new Error('Check '+provider+' listing');
  console.log(provider,rows[provider].length);
}
const json=JSON.stringify(rows).replaceAll('],[','],\n[');
await writeFile('src/app/api/cctv/uk-sites.json',json+'\n');
