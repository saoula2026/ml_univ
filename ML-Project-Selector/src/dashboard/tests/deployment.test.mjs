import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'vite';
import {apiPath} from '../src/request.ts';

test('production build routes requests, plots and reports to the configured API origin', async () => {
  process.env.VITE_API_URL = 'https://api.deployment-test.example';
  try {
    const output = await build({build:{write:false,minify:false}});
    const js = output.output.filter(file=>file.type==='chunk').map(file=>file.code).join('\n');
    assert.ok(js.includes('https://api.deployment-test.example'), 'API origin must survive the production build');
    assert.equal(apiPath('/api/jobs/demo/plots/0','https://api.deployment-test.example'),'https://api.deployment-test.example/api/jobs/demo/plots/0');
    assert.equal(apiPath('/api/jobs/demo/report','https://api.deployment-test.example'),'https://api.deployment-test.example/api/jobs/demo/report');
  } finally {delete process.env.VITE_API_URL;}
});

test('the TypeScript checker accepts the Vite production API URL contract',async()=>{
  const {execFileSync}=await import('node:child_process');
  execFileSync('npx',['tsc','--noEmit'],{stdio:'pipe'});
});
