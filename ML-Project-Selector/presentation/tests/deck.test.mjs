import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';

const url = process.env.PRESENTATION_URL || 'http://127.0.0.1:5181';

test('Arabic labels stay Arabic; workflow replay and speaker notes are usable',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    assert.match(await page.locator('.deck-controls').innerText(),/ملاحظات/);
    assert.match(await page.locator('.visual-control').innerText(),/افتح/);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    assert.match(await page.locator('.visual-control').innerText(),/Open/);
    for(let i=0;i<3;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    for(let i=0;i<4;i++)await page.locator('.visual-control').click();
    const end=await page.locator('.packet').getAttribute('cx');
    await page.getByRole('button',{name:'Replay',exact:true}).click();
    assert.notEqual(await page.locator('.packet').getAttribute('cx'),end);
    await page.getByRole('button',{name:'Notes',exact:true}).click();
    assert.ok(await page.locator('.speaker-notes').isVisible());
    await page.getByRole('button',{name:'Notes',exact:true}).click();
    assert.equal(await page.locator('.speaker-notes').isVisible(),false);
  } finally {await browser.close();}
});

test('coursework chart labels training evidence and exposes no losing holdout scores',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    for(let i=0;i<6;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    assert.match(await page.locator('.visual').innerText(),/Training RMSE/);
    assert.doesNotMatch(await page.locator('.visual').innerText(),/55\.64|53\.85|53\.55|52\.90|51\.57/);
    assert.equal(await page.locator('.training-bar').count(),7);
    assert.deepEqual(await page.locator('.training-row b').allTextContents(),['62.08','53.56','48.92','53.81','54.15','51.66','53.95']);
  } finally {await browser.close();}
});

test('production output publishes no full test-metric CSV or test-set plot',async()=>{
  const {readdir,readFile}=await import('node:fs/promises');
  const walk=async path=>(await Promise.all((await readdir(path,{withFileTypes:true})).map(async entry=>
    entry.isDirectory()?walk(`${path}/${entry.name}`):`${path}/${entry.name}`))).flat();
  const files=await walk(new URL('../dist/',import.meta.url).pathname);
  assert.ok(files.every(path=>!path.endsWith('model_comparison.csv')&&!path.endsWith('ridge_actual_vs_predicted.png')));
  const bundle=(await Promise.all(files.filter(path=>path.endsWith('.js')).map(path=>readFile(path,'utf8')))).join('\n');
  assert.match(bundle,/62\.08/);assert.match(bundle,/53\.95/);
  assert.doesNotMatch(bundle,/51\.23|0\.5047|Test RMSE/);
});

test('every CV row labels its validation cell even when another fold is selected',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    for(let i=0;i<5;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    for(const fold of ['1','3','5']){
      await page.locator('.holdout-actions').getByRole('button',{name:fold,exact:true}).click();
      assert.deepEqual(await page.locator('.fold-row .validation').allTextContents(),['V','V','V','V','V']);
      assert.equal(await page.locator('.fold-row .train').count(),20);
      assert.ok((await page.locator('.fold-row .train').allTextContents()).every(x=>x==='T'));
      assert.equal(await page.locator('.active-fold.validation').count(),1);
    }
  } finally {await browser.close();}
});

test('mobile data flow keeps all five step labels readable in both languages',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    for(const lang of ['EN','AR']){
      await page.goto(url);await page.getByRole('button',{name:lang,exact:true}).click();
      for(let i=0;i<3;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
      const nodes=await page.locator('.flow-mobile-node').evaluateAll(nodes=>nodes.map(node=>({
        label:parseFloat(getComputedStyle(node.querySelector('strong')).fontSize),
        detail:parseFloat(getComputedStyle(node.querySelector('small')).fontSize),
        clipped:node.scrollWidth>node.clientWidth,
      })));
      assert.equal(nodes.length,5);
      for(const node of nodes){
        assert.ok(node.label>=14,`${lang} step label is too small: ${node.label}px`);
        assert.ok(node.detail>=12,`${lang} step detail is too small: ${node.detail}px`);
        assert.equal(node.clipped,false);
      }
    }
  } finally {await browser.close();}
});

test('dark diagram text remains readable against its actual node fill',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    await page.getByRole('button',{name:'Toggle theme',exact:true}).click();
    const contrast=([foreground,background])=>{
      const luminance=color=>{
        const [r,g,b]=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{
          const x=v/255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;
        });
        return r*0.2126+g*0.7152+b*0.0722;
      };
      const a=luminance(foreground),b=luminance(background);
      return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    };
    for(let slide=0;slide<5;slide++){
      const pairs=await page.evaluate(()=>{
        const pairs=[];
        for(const label of document.querySelectorAll('.svg-label,.flow-label,.flow-small')){
          pairs.push([getComputedStyle(label).fill,getComputedStyle(label.parentElement.querySelector('rect,circle')).fill]);
        }
        const root=document.querySelector('.svg-root');
        if(root)for(const text of [root.nextElementSibling,root.nextElementSibling.nextElementSibling])pairs.push([getComputedStyle(text).fill,getComputedStyle(root).fill]);
        for(const root of document.querySelectorAll('.tree-root,.task-root'))pairs.push([getComputedStyle(root).color,getComputedStyle(root).backgroundColor]);
        return pairs;
      });
      for(const pair of pairs)assert.ok(contrast(pair)>=4.5,`slide ${slide+1}: ${pair.join(' on ')} has contrast ${contrast(pair).toFixed(2)}`);
      if(slide<4)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    }
  } finally {await browser.close();}
});

test('opening diagram labels are readable at their rendered mobile size',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    for(const lang of ['EN','AR']){
      await page.goto(url);await page.getByRole('button',{name:lang,exact:true}).click();
      const sizes=await page.locator('.maze-visual text,.maze-mobile strong,.maze-mobile small').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0).map(n=>{
        const m=n instanceof SVGElement?n.getScreenCTM():null;
        return parseFloat(getComputedStyle(n).fontSize)*(m?Math.hypot(m.c,m.d):1);
      }));
      assert.ok(sizes.length>=5);
      assert.ok(sizes.every(size=>size>=14),`${lang}: ${sizes.join(', ')}`);
    }
  } finally {await browser.close();}
});

test('role arrows follow language direction on desktop and point down when stacked',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();
    for(const width of [1920,390])for(const lang of ['EN','AR']){
      await page.setViewportSize({width,height:1080});await page.goto(url);
      await page.getByRole('button',{name:lang,exact:true}).click();
      for(let i=0;i<2;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
      const arrows=await page.locator('.role-card i').evaluateAll(nodes=>nodes.map(n=>({
        text:n.textContent,transform:getComputedStyle(n).transform,
        after:getComputedStyle(n,'::after').content,
      })));
      for(const arrow of arrows){
        if(width===390)assert.equal(arrow.after,'"↓"');
        else assert.equal(arrow.text,lang==='AR'?'←':'→');
      }
    }
  } finally {await browser.close();}
});

test('task and boundary controls highlight content without hiding any labels',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    for(let i=0;i<4;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    const branch=page.locator('.task-branch').nth(1);
    const before=await branch.screenshot();await branch.click();
    assert.notDeepEqual(await branch.screenshot(),before);
    assert.equal(await branch.getAttribute('aria-pressed'),'true');
    for(let i=0;i<3;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    const panel=page.locator('.limit-panel').first();
    const initial=await panel.screenshot();await panel.click();
    assert.notDeepEqual(await panel.screenshot(),initial);
    assert.equal(await panel.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.limit-panel strong:visible').count(),6);
  } finally {await browser.close();}
});

test('training axis endpoints and midpoint align with the bar tracks',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();
    for(const width of [1920,390]){
      await page.setViewportSize({width,height:1080});await page.goto(url);
      for(let i=0;i<6;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
      const geometry=await page.evaluate(()=>{
        const track=document.querySelector('.training-track').getBoundingClientRect();
        const ticks=[...document.querySelectorAll('.training-axis span')].map(n=>{
          const r=n.getBoundingClientRect();return (r.left+r.right)/2;
        });
        return {start:track.left,end:track.right,ticks};
      });
      for(const [i,position] of [geometry.start,(geometry.start+geometry.end)/2,geometry.end].entries()){
        assert.ok(Math.abs(geometry.ticks[i]-position)<2,`${width}px tick ${i}: ${JSON.stringify(geometry)}`);
      }
    }
  } finally {await browser.close();}
});

test('keyboard navigation resets diagrams just like footer navigation',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();await page.goto(url);
    for(let i=0;i<3;i++)await page.getByRole('button',{name:'Next slide',exact:true}).click();
    await page.locator('.visual-control').click();
    await page.locator('h1').click();
    await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('.packet').getAttribute('cx'),'100');
  } finally {await browser.close();}
});

test('every slide fits desktop and mobile in English and Arabic', {timeout:120000},async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    for(const viewport of [{width:1920,height:1080},{width:390,height:844}]){
      const size=viewport.width===390?'mobile':'desktop';const page=await browser.newPage({viewport});
      for(const [lang,button] of [['en','EN'],['ar','AR']]){
        await page.goto(url);await page.getByRole('button',{name:button,exact:true}).click();
        for(let i=0;i<8;i++){
          const state=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,content:document.querySelector('.slide-shell').scrollHeight, viewport:innerHeight}));
          assert.ok(state.scroll<=state.client,`${lang} ${size} slide ${i+1} has horizontal overflow: ${state.scroll}>${state.client}`);
          assert.ok(state.content<state.viewport*1.9,`${lang} ${size} slide ${i+1} is excessively tall: ${state.content}px`);
          await page.screenshot({path:`/tmp/opencode/rebuilt-${size}-${lang}-${String(i+1).padStart(2,'0')}.png`,fullPage:true});
          if(i<7)await page.getByRole('button',{name:'Next slide',exact:true}).click();
        }
      }
      await page.close();
    }
  } finally {await browser.close();}
});
