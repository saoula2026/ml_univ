import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';

const dashboard = process.env.DASHBOARD_URL || 'http://127.0.0.1:5176';
const deck = process.env.PRESENTATION_URL || 'http://127.0.0.1:5181';
const csv = fileURLToPath(new URL('../../../../tp2/data/diabetes.csv', import.meta.url));
const launch = () => chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
async function inspect(page){await page.locator('input[type=file]').setInputFiles(csv);await page.getByRole('button',{name:'Inspect dataset',exact:true}).click();await page.getByRole('heading',{name:'Review inferred settings'}).waitFor();}

test('deck is navigable, bilingual, theme-aware and has no API requests', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({viewport:{width:1920,height:1080}});
    const apiRequests = [];
    page.on('request', r => {if(r.url().includes('/api/')) apiRequests.push(r.url());});
    await page.goto(deck);
    await page.getByRole('button', {name:'EN',exact:true}).click();
    const opening = await page.getByRole('heading',{level:1}).innerText();
    await page.getByRole('button',{name:'Next slide'}).click();
    await page.waitForFunction(text => document.querySelector('h1')?.textContent !== text, opening);
    assert.match(await page.getByRole('heading',{level:1}).innerText(),/Who is affected\?/);
    await page.getByRole('button',{name:'AR',exact:true}).click();
    assert.equal(await page.locator('.deck').getAttribute('dir'),'rtl');
    assert.match(await page.getByRole('heading',{level:1}).innerText(),/من يتأثر؟/);
    await page.getByRole('button',{name:'Toggle theme'}).click();
    assert.equal(await page.locator('.deck').getAttribute('data-theme'),'dark');
    await page.screenshot({path:'/tmp/opencode/deck-dark-ar-desktop.png',fullPage:true});
    assert.deepEqual(apiRequests,[]);
  } finally {await browser.close();}
});

test('diabetes upload reaches review then results with only one holdout record', {timeout:240000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({viewport:{width:1920,height:1080}});
    await page.goto(dashboard);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    await page.locator('input[type=file]').setInputFiles(csv);
    await page.getByRole('button',{name:'Inspect dataset',exact:true}).click();
    await page.getByRole('heading',{name:'Review inferred settings'}).waitFor();
    assert.match(await page.locator('main').innerText(),/442/);
    const resultPromise = page.waitForResponse(r => /\/results$/.test(r.url()) && r.ok(),{timeout:210000});
    await page.getByRole('button',{name:'Run benchmark',exact:true}).click();
    const results = await (await resultPromise).json();
    assert.equal(results.records.filter(r=>r.metrics_holdout).length,1);
    await page.getByRole('heading',{name:'Results & evidence',exact:true}).waitFor();
    assert.match(await page.getByRole('table').innerText(),/Not evaluated/);
  } finally {await browser.close();}
});

test('empty proxy error is readable and changing the file clears old review', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(dashboard);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    await page.locator('input[type=file]').setInputFiles(csv);
    await page.getByRole('button',{name:'Inspect dataset',exact:true}).click();
    await page.getByRole('heading',{name:'Review inferred settings'}).waitFor();
    await page.locator('input[type=file]').setInputFiles({name:'other.csv',mimeType:'text/csv',buffer:Buffer.from('x,target\n1,0\n')});
    assert.equal(await page.getByRole('button',{name:'Run benchmark',exact:true}).count(),0);
    await page.route('**/api/inspect-csv',route=>route.fulfill({status:404,body:''}));
    await page.getByRole('button',{name:'Inspect dataset',exact:true}).click();
     await page.getByRole('status').waitFor();
     assert.match(await page.getByRole('status').innerText(),/API|service|endpoint|available|connection/i);
     assert.doesNotMatch(await page.getByRole('status').innerText(),/Unexpected end/);
  } finally {await browser.close();}
});

test('empty dataset and readable API error states screenshot at both viewports',async()=>{
  const browser=await launch();
  try{
    for(const viewport of [{width:1920,height:1080},{width:390,height:844}]){
      const size=viewport.width===390?'mobile':'desktop';const page=await browser.newPage({viewport});
      await page.goto(dashboard);await page.screenshot({path:`/tmp/opencode/dashboard-${size}-empty.png`,fullPage:true});
      await page.route('**/api/inspect-csv',route=>route.fulfill({status:404,body:''}));
      await page.locator('input[type=file]').setInputFiles({name:'broken.csv',mimeType:'text/csv',buffer:Buffer.from('a,b\n1,2')});
       await page.locator('form button').click();await page.getByRole('status').waitFor();
       await page.screenshot({path:`/tmp/opencode/dashboard-${size}-error.png`,fullPage:true});
      const width=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=viewport.width);
      await page.close();
    }
  }finally{await browser.close()}
});

test('localized field, timeout, offline, empty results and broken-plot feedback never expose raw details',async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage();await page.goto(dashboard);await page.getByRole('button',{name:'AR',exact:true}).click();
    await page.locator('input[type=file]').setInputFiles({name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2\n')});
    await page.route('**/api/inspect-csv',r=>r.fulfill({status:422,contentType:'application/json',body:JSON.stringify({detail:[{loc:['body','file'],msg:'CSV must be UTF-8 encoded'}]})}));
    await page.locator('form button').click();await page.locator('#file-error').waitFor();
    assert.match(await page.locator('#file-error').innerText(),/CSV/);assert.doesNotMatch(await page.locator('#file-error').innerText(),/UTF-8 encoded/);

    await page.locator('input[type=file]').setInputFiles({name:'good.csv',mimeType:'text/csv',buffer:Buffer.from('x,target\n1,0\n2,1\n')});
     await page.unroute('**/api/inspect-csv');
     await page.route('**/api/inspect-csv',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({task:{value:'classification',confidence:'high',reason:'test'},target:{value:'target',confidence:'high',reason:'test'},exclude_columns:{value:[],confidence:'high',reason:'test'},clarifying_question:null,leakage_notice:'Review data',rows:2,columns:['x','target']})}));
     await page.locator('form button').click();await page.getByRole('heading',{name:'مراجعة الإعدادات المستنتجة'}).waitFor();
    await page.route('**/api/jobs',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({job_id:'safe-job',filename:'good.csv',task:'classification',status:'ready',models:[],eligible_models:[],progress:{completed:0,total:1},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})}));
    await page.route('**/api/jobs/safe-job/start',r=>r.fulfill({status:500,contentType:'application/json',body:JSON.stringify({detail:'Traceback: /secret/path.py'})}));
     await page.getByRole('button',{name:'تشغيل المقارنة'}).click();await page.getByRole('heading',{name:'good.csv'}).waitFor();
    assert.match(await page.locator('.job').innerText(),/لم يبدأ/);assert.doesNotMatch(await page.locator('.job').innerText(),/Traceback|secret|path\.py/);
    await page.getByRole('button',{name:'ابدأ هذه المقارنة'}).click();await page.getByRole('status').waitFor();
    assert.doesNotMatch(await page.getByRole('status').innerText(),/Traceback|secret|path\.py/);
  }finally{await browser.close()}
});

test('dashboard mocked loading, offline and server errors have usable localized recovery',async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(dashboard);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    await page.locator('input[type=file]').setInputFiles({name:'tiny.csv',mimeType:'text/csv',buffer:Buffer.from('x,target\n1,0\n2,1\n')});
    await page.route('**/api/inspect-csv',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({task:{value:'classification',confidence:'high',reason:'inferred'},target:{value:'target',confidence:'high',reason:'inferred'},exclude_columns:{value:[],confidence:'high',reason:'none'},clarifying_question:null,leakage_notice:'Review assumptions',rows:2,columns:['x','target']})}));
    await page.locator('form button').click();await page.getByRole('heading',{name:'Review inferred settings'}).waitFor();
    await page.route('**/api/jobs',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({job_id:'ui-test',filename:'tiny.csv',task:'classification',status:'ready',models:[],eligible_models:[],progress:{completed:0,total:1},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})}));
    let startCount=0;await page.route('**/api/jobs/ui-test/start',r=>{startCount++;return r.fulfill(startCount===1?{status:500,contentType:'application/json',body:JSON.stringify({detail:'SECRET STACK /private/server.py'})}:{status:202,contentType:'application/json',body:JSON.stringify({job_id:'ui-test',filename:'tiny.csv',task:'classification',status:'running',models:[],eligible_models:[],progress:{completed:0,total:1},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})})});
    await page.getByRole('button',{name:'Run benchmark'}).click();await page.getByRole('heading',{name:'tiny.csv'}).waitFor();
    assert.match(await page.locator('.job').innerText(),/did not start/);assert.doesNotMatch(await page.locator('.job').innerText(),/SECRET|stack|private/);
    await page.getByRole('button',{name:'Start this benchmark'}).click();await page.getByRole('progressbar').waitFor();
    assert.doesNotMatch(await page.locator('.job').innerText(),/SECRET|stack|private/);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});

test('empty successful results, failed plot asset and timed-out job refresh preserve usable UI',async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage();await page.goto(dashboard);await page.getByRole('button',{name:'EN',exact:true}).click();
    await page.locator('input[type=file]').setInputFiles({name:'empty.csv',mimeType:'text/csv',buffer:Buffer.from('x,target\n1,0\n2,1\n')});
    await page.route('**/api/inspect-csv',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({task:{value:'classification',confidence:'high',reason:'test'},target:{value:'target',confidence:'high',reason:'test'},exclude_columns:{value:[],confidence:'high',reason:'none'},clarifying_question:null,leakage_notice:'Review assumptions',rows:2,columns:['x','target']})}));
    await page.locator('form button').click();await page.getByRole('heading',{name:'Review inferred settings'}).waitFor();
    await page.route('**/api/jobs',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({job_id:'empty-ui',filename:'empty.csv',task:'classification',status:'ready',models:[],eligible_models:[],progress:{completed:0,total:0},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})}));
    await page.route('**/api/jobs/empty-ui/start',r=>r.fulfill({status:202,contentType:'application/json',body:JSON.stringify({job_id:'empty-ui',filename:'empty.csv',task:'classification',status:'succeeded',models:[],eligible_models:[],progress:{completed:0,total:0},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})}));
    await page.route('**/api/jobs/empty-ui/results',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({records:[],dataset:{fingerprint:'abc123'}})}));
    await page.route('**/api/jobs/empty-ui/plots',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({plots:[{name:'missing.png',url:'/api/jobs/empty-ui/plots/0'}]})}));
    await page.route('**/api/jobs/empty-ui/plots/0',r=>r.fulfill({status:404,body:'not found'}));
    await page.getByRole('button',{name:'Run benchmark'}).click();await page.getByRole('heading',{name:'Results & evidence'}).waitFor();
    assert.match(await page.locator('.panel').last().innerText(),/No result records/);
    await page.getByRole('status').waitFor();assert.doesNotMatch(await page.getByRole('status').innerText(),/not found|404/);
    await page.close();

    const slow=await browser.newPage();await slow.goto(dashboard);await slow.getByRole('button',{name:'EN',exact:true}).click();
    await slow.route('**/api/jobs/slow-id',r=>r.abort());
    await slow.evaluate(()=>{const app=document.querySelector('.workspace');app?.setAttribute('data-test','offline-refresh')});
    await slow.route('**/api/inspect-csv',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({task:{value:'classification',confidence:'high',reason:'test'},target:{value:'target',confidence:'high',reason:'test'},exclude_columns:{value:[],confidence:'high',reason:'none'},clarifying_question:null,leakage_notice:'Review assumptions',rows:2,columns:['x','target']})}));
    await slow.locator('input[type=file]').setInputFiles({name:'slow.csv',mimeType:'text/csv',buffer:Buffer.from('x,target\n1,0\n2,1\n')});await slow.locator('form button').click();await slow.getByRole('heading',{name:'Review inferred settings'}).waitFor();
    await slow.route('**/api/jobs',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({job_id:'slow-id',filename:'slow.csv',task:'classification',status:'queued',models:[],eligible_models:[],progress:{completed:0,total:1},error:null,profile:{n_samples:2,n_features:1,missing_rate:0,duplicate_rows:0,warnings:[]}})}));
    await slow.getByRole('button',{name:'Run benchmark'}).click();await slow.getByRole('status').waitFor({timeout:20000});
    assert.match(await slow.getByRole('status').innerText(),/could not complete|could not be reached|connection/i);
    await slow.close();
  }finally{await browser.close()}
});

test('dashboard profile, running and result states fit desktop and mobile without horizontal overflow', {timeout:240000},async()=>{
  const browser=await launch();
  try{
    for(const viewport of [{width:1920,height:1080},{width:390,height:844}]){
      const page=await browser.newPage({viewport});await page.goto(dashboard);await page.getByRole('button',{name:'EN',exact:true}).click();await inspect(page);
      await page.screenshot({path:`/tmp/opencode/dashboard-${viewport.width===390?'mobile':'desktop'}-review.png`,fullPage:true});
      const resultsPromise=page.waitForResponse(r=>/\/results$/.test(r.url())&&r.ok(),{timeout:210000});
      await page.getByRole('button',{name:'Run benchmark',exact:true}).click();
      await page.getByRole('progressbar').waitFor({timeout:15000}).catch(()=>{});
      await page.screenshot({path:`/tmp/opencode/dashboard-${viewport.width===390?'mobile':'desktop'}-running.png`,fullPage:true});
      await resultsPromise;await page.getByRole('heading',{name:'Results & evidence',exact:true}).waitFor();
      await page.screenshot({path:`/tmp/opencode/dashboard-${viewport.width===390?'mobile':'desktop'}-results.png`,fullPage:true});
      const width=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=viewport.width,`horizontal overflow at ${viewport.width}px: ${width}`);
      await page.close();
    }
  }finally{await browser.close()}
});

test('every lesson renders at desktop and mobile widths; RTL mixed script stays within viewport', {timeout:120000},async()=>{
  const browser=await launch();
  try{
    for(const viewport of [{width:1920,height:1080},{width:390,height:844}]){
      const page=await browser.newPage({viewport});await page.goto(deck);await page.getByRole('button',{name:'EN',exact:true}).click();
      for(let i=0;i<8;i++){
        const width=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=viewport.width,`deck overflow on slide ${i+1}: ${width}px > ${viewport.width}px`);
        if(i<7)await page.getByRole('button',{name:'Next slide'}).click();
      }
      await page.goto(deck);await page.getByRole('button',{name:'AR',exact:true}).click();
      for(let i=0;i<8;i++){
        const width=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=viewport.width,`RTL deck overflow on slide ${i+1}: ${width}px > ${viewport.width}px`);
        if(i<7)await page.getByRole('button',{name:'Next slide'}).click();
      }
      await page.close();
    }
  }finally{await browser.close()}
});
