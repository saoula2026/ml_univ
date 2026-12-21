import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {after, before, test} from 'node:test';
import {request,apiPath} from '../src/request.ts';
import {errorMessage, classifyError} from '../src/errors.ts';

let server, base;
test('API paths preserve local proxy requests and explicit HTTP URLs',()=>{
  assert.equal(apiPath('/api/health'),'/api/health');
  assert.equal(apiPath('https://api.example/api/health'),'https://api.example/api/health');
});
before(async () => {
  server = createServer((req, res) => {
    const cases = {
      '/empty-404': [404, '', 'text/plain'],
      '/empty-500': [500, '', 'text/plain'],
      '/html': [200, '<html>Vite fallback</html>', 'text/html'],
      '/invalid': [200, '{broken', 'application/json'],
      '/validation': [422, JSON.stringify({detail:'CSV must be UTF-8 encoded'}), 'application/json'],
      '/validation-array': [422, JSON.stringify({detail:[{loc:['body','target'],msg:'ValueError: secret traceback'}]}), 'application/json'],
      '/unsafe': [500, JSON.stringify({detail:'Traceback: /private/server.py secret'}), 'application/json'],
      '/valid': [200, JSON.stringify({rows:442}), 'application/json'],
    };
    if(req.url==='/slow')return;
    if(req.url==='/slow-body'){res.writeHead(200,{'Content-Type':'application/json'});res.write('{');return;}
    const [status, body, type] = cases[req.url];
    res.writeHead(status, {'Content-Type':type}); res.end(body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {server.closeAllConnections();return new Promise(resolve => server.close(resolve));});
test('empty 404 reports the missing API endpoint rather than a JSON syntax error', async () => {
  await assert.rejects(request(base+'/empty-404'), e=>e.code==='notFound');
});
test('empty 500 preserves the server status', async () => {
  await assert.rejects(request(base+'/empty-500'), e=>e.code==='server');
});
test('HTML success response identifies wrong API routing', async () => {
  await assert.rejects(request(base+'/html'), e=>e.code==='response');
});
test('malformed JSON success response is an API error', async () => {
  await assert.rejects(request(base+'/invalid'), e=>e.code==='response');
});
test('known validation detail is mapped, never rendered verbatim', async () => {
  await assert.rejects(request(base+'/validation'), e=>e.code==='encoding' && e.field==='file');
});
test('valid JSON remains typed data', async () => {
  assert.deepEqual(await request(base+'/valid'), {rows:442});
});
test('offline API gets an actionable connection message', async () => {
  await assert.rejects(request('http://127.0.0.1:1/api/health'), e=>e.code==='network');
});
test('validation arrays become safe field errors',async()=>{
  await assert.rejects(request(base+'/validation-array'),e=>e.code==='validation'&&e.field==='target');
});
test('unknown server details stay developer-only in both languages',async()=>{
  try{await request(base+'/unsafe');assert.fail('must reject');}catch(e){
    assert.equal(e.code,'server');assert.match(e.details.body.detail,/secret/);
    for(const ar of [true,false])assert.doesNotMatch(errorMessage(e,ar),/Traceback|secret|server\.py|\{|HTTP/);
  }
});
for(const path of ['/slow','/slow-body'])test('timeout covers '+path,async()=>{
  await assert.rejects(request(base+path,{timeoutMs:30}),e=>e.code==='timeout');
});
test('caller cancellation remains distinct from a timeout',async()=>{
  const controller=new AbortController();controller.abort();
  await assert.rejects(request(base+'/slow',{signal:controller.signal}),e=>e.code==='cancelled');
});
test('unexpected exceptions have a safe actionable fallback',()=>{
  const e=classifyError(new Error('secret stack'));assert.equal(e.code,'unknown');
  assert.match(errorMessage(e,false),/try again/i);assert.doesNotMatch(errorMessage(e,true),/secret/);
});
