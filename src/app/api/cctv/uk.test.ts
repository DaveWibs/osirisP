import { expect, it } from 'vitest';
import { ukDirectory, ukSites } from './uk';

it('links four public networks without inventing coordinates or copying images',()=>{
  const all=[...ukSites,...ukDirectory];
  expect(new Set(all.map(row=>row.id)).size).toBe(all.length);
  expect(new Set(all.map(row=>row.source)).size).toBe(4);
  expect(ukSites.every(c=>c.lat>=49&&c.lat<=61&&c.lng>=-9&&c.lng<=2)).toBe(true);
  expect(ukDirectory.every(c=>!('lat' in c) && !('lng' in c))).toBe(true);
  const hosts=['public.highwaystrafficcameras.co.uk','www.traffic.gov.scot','traffic.wales','trafficwatchni.com'];
  for(const source of hosts) expect(all.some(c=>new URL(c.external_url!).hostname===source)).toBe(true);
  expect(all.every(c=>c.external_url?.startsWith('https://')&&hosts.includes(new URL(c.external_url).hostname)&&c.name)).toBe(true);
  expect(ukDirectory.filter(c=>c.source==='Traffic Wales').every(c=>c.external_url.includes('?open=true#TS'))).toBe(true);
});
