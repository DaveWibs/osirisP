import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
import {GET} from '@/app/api/proxy-tiles/route';
import {cartoStyle,mapResourceUrl} from './basemap';

const style={version:8,sources:{},layers:[{id:'sea',type:'background'}]};
const query=(url=cartoStyle)=>GET(new NextRequest('http://localhost/api/proxy-tiles?url='+encodeURIComponent(url)));
afterEach(()=>vi.unstubAllGlobals());

it('keeps working CARTO basemaps',async()=>{
  const get=vi.fn().mockResolvedValue(Response.json(style));
  vi.stubGlobal('fetch',get);
  const res=await query();
  expect(res.headers.get('X-Osiris-Basemap')).toBe('CARTO');
  expect(get).toHaveBeenCalledTimes(1);
});
it('recovers a denied style from the fixed alternate provider',async()=>{
  const get=vi.fn().mockResolvedValueOnce(new Response('',{status:403})).mockResolvedValueOnce(Response.json(style));
  vi.stubGlobal('fetch',get);
  const res=await query();
  expect(get.mock.calls[1][0]).toBe('https://tiles.openfreemap.org/styles/dark');
  expect(res.status).toBe(200);
  expect(res.headers.get('X-Osiris-Basemap')).toBe('OpenFreeMap');
  expect(await res.json()).toEqual(style);
  expect(mapResourceUrl('https://tiles.openfreemap.org/fonts/Open%20Sans%20Bold/0-255.pbf','')).toBe('https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf');
});
it('keeps the public tile proxy limited to CARTO URLs and does not cache failed styles',async()=>{
  const get=vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch',get);
  expect((await query('https://tiles.openfreemap.org/styles/dark')).status).toBe(403);
  expect(get).not.toHaveBeenCalled();
  const res=await query();
  expect(res.status).toBe(503);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
});
