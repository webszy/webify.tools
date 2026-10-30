import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
const out='/tmp/webify-visual-evidence'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
const report={checks:[],errors:[],failedResponses:[],leaks:[],requests:[]}
page.on('pageerror',e=>report.errors.push(String(e)))
page.on('response',r=>{if(r.status()>=400)report.failedResponses.push({url:r.url(),status:r.status()})})
page.on('request',r=>{ if (/^https?:/.test(r.url())) { report.requests.push({url:r.url(),method:r.method()}); if ((r.url()+(r.postData()||'')).includes('VISUAL_PRIVATE_FIXTURE')) report.leaks.push(r.url()) } })
const open=async path=>{await page.goto('http://localhost:3001'+path);await page.waitForFunction(()=>document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating===false)}
const settled=async()=>{await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))))}
const shot=async name=>{await settled();await page.screenshot({path:`${out}/${name}.png`})}
const download=async selector=>{const pending=page.waitForEvent('download');await page.locator(selector).click();const d=await pending;const path=await d.path();assert.ok(readFileSync(path).length>0);return readFileSync(path)}
try {
  // Load the local reference styles explicitly: its root-relative URLs do not resolve under file://.
  await page.goto('file:///Volumes/Development/Templates/apps/flowcraft/targets/flowcraft/clone/index.html')
  for(const file of ['assets/css/00-22p82llcoxbse.css','assets/css/01-35ixt6fmpia-n.css','styles.css'])await page.addStyleTag({content:readFileSync('/Volumes/Development/Templates/apps/flowcraft/targets/flowcraft/clone/'+file,'utf8')})
  report.reference=await page.evaluate(()=>({variables:Object.fromEntries(['--background','--foreground','--primary','--muted-foreground','--border','--color-violet','--color-night'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue(k)])),buttons:[...document.querySelectorAll('button')].slice(0,4).map(e=>({text:e.textContent,color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor}))}))
  report.errors=[];report.failedResponses=[];report.requests=[]
  for(const [w,h]of [[1440,900],[1366,768],[1280,720],[390,844],[360,800]]){
    await page.setViewportSize({width:w,height:h});await open('/');await shot(`home-${w}`)
    if(w>=1280)assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.tool-card h3')].slice(0,4).every(e=>e.getBoundingClientRect().bottom<document.querySelector('.dockbar').getBoundingClientRect().top)))
  }
  await page.locator('.home-hero-search').click();await page.locator('.dockbar-search input').fill('compress');await shot('search-mobile')
  await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:900});await open('/');await page.locator('.dockbar-toggle').click();await shot('launcher-desktop');await page.keyboard.press('Escape')
  await page.locator('#about').scrollIntoViewIfNeeded();await shot('privacy')
  report.checks.push('Short desktop first-row titles above Dock at 1280/1366/1440; settled screenshots')
  const img={name:'VISUAL_PRIVATE_FIXTURE.png',mimeType:'image/png',buffer:readFileSync('app/processing/exif-viewer/fixtures/basic.png')}
  for(const locale of ['en','zh-cn','zh-tw','ja','es']){
    for(const tool of ['image-tools/compress-image','document-tools/merge-pdf','video-tools/video-frame-extractor','text-tools/word-counter']){
      await open(`/${locale}/${tool}`)
      for(const width of [1440,768,390,320]){
        await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${locale} ${tool} ${width}`)
      }
      await page.setViewportSize({width:1440,height:900})
      if(tool.includes('compress')){
        await page.locator('input[type=file]').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not an image')})
        await page.locator('.compression-error').first().waitFor()
        await page.locator('input[type=file]').setInputFiles(img)
        await page.locator('.compression-button-primary:not(:disabled)').waitFor()
        await page.locator('.compression-button-primary').click()
        await page.locator('.compression-file-action').nth(1).waitFor()
        await page.locator('.compression-button-primary').evaluate(e=>e.scrollIntoView({block:'center'}))
        assert.ok(await page.locator('.compression-button-primary').evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.compression-button-primary')===e}))
        await shot(`image-result-${locale}`)
        const output=await download('.compression-file-action >> nth=1')
        assert.ok(output.length>8)
        await page.locator('.compression-preview').last().click();await page.keyboard.press('Escape')
        await page.locator('.compression-file-action').first().click()
        await page.locator('input[type=file]').setInputFiles(img)
        await page.locator('.compression-button-primary:not(:disabled)').waitFor()
        await page.locator('.compression-button-primary').click()
        await page.locator('.compression-file-action').nth(1).waitFor()
      }else if(tool.includes('merge')){
        const pdf=readFileSync('app/processing/file-text/fixtures/sample.pdf')
        await page.locator('.file-picker input').setInputFiles([{name:'VISUAL_PRIVATE_FIXTURE-a.pdf',mimeType:'application/pdf',buffer:pdf},{name:'VISUAL_PRIVATE_FIXTURE-b.pdf',mimeType:'application/pdf',buffer:pdf}])
        await page.locator('.merge-primary:not(:disabled)').waitFor();await page.locator('.merge-primary').click();await page.locator('.merge-download').waitFor()
        const output=await download('.merge-download');const parsed=await PDFDocument.load(output);assert.ok(parsed.getPageCount()>=2)
      }else if(tool.includes('video')){
        await page.locator('input[type=file]').setInputFiles(resolve('app/processing/video-contact-sheet/fixtures/tiny.mp4'))
        await page.locator('.frame-button-primary:not(:disabled)').waitFor();await page.locator('.frame-button-primary').click();await page.locator('.frame-download').first().waitFor()
        const output=await download('.frame-download >> nth=0');assert.equal(output[0],255)
      }else{
        await page.locator('textarea').fill('one two three');await page.waitForFunction(()=>document.querySelector('.wc-primary-value')?.textContent==='3')
      }
      for(const width of [768,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`result ${locale} ${tool} ${width}`)}
      report.checks.push(`${locale} ${tool}: initial / input / result, responsive`)
    }
  }
  await open('/')
  report.delivery = []
  for (const path of ['/sitemap.xml','/robots.txt','/llms.txt','/llms-full.txt']) {
    const response = await page.request.get('http://localhost:3001'+path)
    assert.equal(response.status(),200)
    const body = await response.text()
    if (path.startsWith('/llms')) assert.equal(body,readFileSync('public'+path,'utf8'))
    report.delivery.push({path,status:response.status(),type:response.headers()['content-type']})
  }
  report.palette = await page.evaluate(() => Object.fromEntries(['--color-background','--color-on-surface','--color-secondary','--color-outline','--color-primary'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue(k)])))
  const luminance = hex => {const rgb=hex.replace('#','').match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
  report.contrast = ['#151519','#5b5b66','#72727e'].map(color=>({color,ratio:(luminance('#fafafb')+.05)/(luminance(color)+.05)}))
  assert.ok(report.contrast.every(pair=>pair.ratio>=4.5))
  assert.deepEqual(report.leaks,[])
}finally{writeFileSync(`${out}/tools-report.json`,JSON.stringify(report,null,2));await browser.close()}
