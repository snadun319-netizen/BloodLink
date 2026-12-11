import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';

// No application database or account is used by this regression.
process.env.NODE_ENV='development';
process.env.RATE_LIMITS_ENABLED='false';
process.env.RATE_LIMIT_STORE='memory';
process.env.DATABASE_URL='postgresql://unused:unused@127.0.0.1:1/unused';
let server: http.Server|undefined;
async function main() {
  const { rateLimitsEnabled }=await import('./config/rateLimits');
  const limiters=await import('./middleware/rateLimiter.middleware');
  const app=express();
  for(const [name,limiter] of Object.entries(limiters)) app.get('/'+name,limiter,(_req,res)=>res.sendStatus(204));
  server=http.createServer(app);
  await new Promise<void>(resolve=>server!.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  async function call(name:string) { const response=await fetch(base+'/'+name);await response.body?.cancel();return response; }
  assert.equal(rateLimitsEnabled(),false);
  for(const name of Object.keys(limiters)) {
    for(let i=0;i<120;i++) {
      const response=await call(name);
      assert.equal(response.status,204,`${name} must allow repeated development requests`);
      assert.equal(response.headers.get('ratelimit'),null);
    }
  }
  console.log('PASS: all seven development limiters allow 120 requests each without throttling');
  delete process.env.NODE_ENV;
  assert.equal(rateLimitsEnabled(),false,'Unset NODE_ENV supports local testing');
  process.env.RATE_LIMITS_ENABLED='true';
  assert.equal(rateLimitsEnabled(),true,'Development can opt into limits');
  process.env.RATE_LIMITS_ENABLED='false';
  process.env.NODE_ENV='production';
  assert.equal(rateLimitsEnabled(),true,'Production cannot inherit the development bypass');
  for(const name of Object.keys(limiters)) {
    let throttled=false;
    for(let i=0;i<102;i++) {if((await call(name)).status===429){throttled=true;break;}}
    assert.ok(throttled,`${name} must enforce production limits`);
  }
  process.env.NODE_ENV='test';
  assert.equal(rateLimitsEnabled(),true);
  assert.equal((await call('generalLimiter')).status,429,'Security tests continue to enforce limits');
  console.log('PASS: development opt-in, production enforcement and security-test enforcement');
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  if(server)await new Promise<void>(resolve=>server!.close(()=>resolve()));
  await (await import('./db')).pool.end();
});
