import { expect,it } from 'vitest';
import { balticPositions } from './baltic';
it('keeps only the newest observed Baltic position, rejects stale or invalid reports and filters AIS sentinel values',()=>{
  const now=1725000000000, mmsi=234567890;
  const sample=(age:number,x=23)=>({geometry:{type:'Point',coordinates:[x,60]},
    properties:{mmsi,timestampExternal:now-age,cog:90,heading:511,sog:102.3}});
  const rows=balticPositions([sample(40),sample(30,25),sample(35),sample(1,200),sample(-2)],[{mmsi,name:'TEST<>',shipType:64}],now);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({lng:25,heading:90,type:'passenger',name:'TEST',speed:undefined});
  expect(balticPositions([sample(600000),sample(700000),{}],[],now)).toEqual([]);
});
