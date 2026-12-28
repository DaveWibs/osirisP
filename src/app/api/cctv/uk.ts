import sites from './uk-sites.json';
import { type CctvCamera } from './types';

export const ukSites: CctvCamera[] = [
  ...sites.england.map(([id,name,lat,lng])=>({
    id:'nh-'+id, name:String(name), lat:Number(lat), lng:Number(lng), city:'England', country:'UK', source:'National Highways',
    external_url:'https://public.highwaystrafficcameras.co.uk/cctvpublicaccess/html/'+id+'.html',
  })),
  ...sites.scotland.map(([id,name,lat,lng,region])=>({
    id:'ts-'+id, name:String(name), lat:Number(lat), lng:Number(lng), city:String(region), country:'UK', source:'Traffic Scotland',
    external_url:'https://www.traffic.gov.scot/tsis/camerahtml?sid='+id,
  })),
];

// The public road directories don't provide per-camera coordinates. Expose
// exact official views separately so they can't become fictitious map points.
export const ukDirectory = [
  ...sites.wales.map(([id,name,road])=>({
    id:'tw-'+id, name, city:road.toUpperCase(), country:'UK',source:'Traffic Wales',
    external_url:'https://traffic.wales/cctv-cameras/'+road+'?open=true#'+id,
  })),
  ...sites.ni.map(([id,name,region])=>({
    id:'ni-'+id,name,city:region,country:'UK',source:'TrafficWatchNI',
    external_url:'https://trafficwatchni.com/twni/cameras/static?id='+id,
  })),
];
