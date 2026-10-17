import { chromium } from 'playwright-core'
const b = await chromium.launch()
const p = await b.newPage()
await p.setContent('<h1 id=t>ok</h1>')
console.log('launched:', await p.textContent('#t'), '| version:', b.version())
await b.close()
