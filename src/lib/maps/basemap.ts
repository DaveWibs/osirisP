export const cartoStyle = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const alternative = 'https://tiles.openfreemap.org/styles/dark';

// Only these two fixed style documents can be queried. Geodata and feed
// overlays remain independent of which provider supplied the basemap.
export async function basemapResponse() {
  for (const url of [cartoStyle, alternative]) {
    try {
      const response = await fetch(url, {
        redirect: 'error', signal: AbortSignal.timeout(6500),
        headers: { Accept: 'application/json', 'User-Agent': 'Osiris-Tile-Proxy/1.0' },
        next: { revalidate: 3600 },
      });
      if (!response.ok) {
        await response.body?.cancel();
        continue;
      }
      const style = await response.json();
      if (style?.version !== 8 || !Array.isArray(style.layers) || !style.layers.length || !style.sources) continue;
      return Response.json(style, {headers:{
        'Cache-Control':'public, max-age=900',
        'X-Osiris-Basemap': url===cartoStyle?'CARTO':'OpenFreeMap',
      }});
    } catch {
      // A timeout or unreadable style must not prevent trying the other provider.
    }
  }
  return Response.json({error:'Map styles unavailable'}, {status:503,headers:{'Cache-Control':'no-store'}});
}

// OpenFreeMap serves Noto Sans. Existing OSIRIS overlays request Open Sans.
export function mapResourceUrl(url:string, origin:string) {
  if(url.startsWith('https://tiles.openfreemap.org/fonts/')) {
    return url.replace(/\/fonts\/[^/]+\//,'/fonts/Noto%20Sans%20Regular/');
  }
  if(url.includes('cartocdn.com')) return origin+'/api/proxy-tiles?url='+encodeURIComponent(url);
  return url;
}
