import { afterEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const request = (question:string, headers:Record<string,string>={}) => new Request('http://localhost/api/v1/markets/ask',{
  method:'POST', headers:{'content-type':'application/json','x-osiris-lab':'1',...headers},
  body:JSON.stringify({question,summary:{symbol:'BTC',scored:0},ignored:'do not forward'}),
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('rejects an oversized or cross-origin request before consulting OpenAI',async()=>{
  expect((await POST(request('a'.repeat(13000)))).status).toBe(413);
  expect((await POST(request('Hello',{origin:'https://example.com',host:'localhost'}))).status).toBe(403);
  expect((await POST(request(' '))).status).toBe(400);
});
it('uses only the selected summary and question and never includes credentials in the response',async()=>{
  vi.stubEnv('OSIRIS_OPENAI_KEY_FILE','');
  vi.stubEnv('OSIRIS_OPENAI_API_KEY','local-test-secret');
  const send=vi.fn().mockResolvedValue(Response.json({output:[{content:[{type:'output_text',text:'No scores yet'}]}]}));
  vi.stubGlobal('fetch',send);
  const response=await POST(request('Accuracy?'));
  expect(await response.json()).toEqual({answer:'No scores yet'});
  const body=JSON.parse(send.mock.calls[0][1].body);
  expect(body.store).toBe(false);
  expect(JSON.parse(body.input)).toEqual({dashboard:{symbol:'BTC',scored:0},question:'Accuracy?'});
});
