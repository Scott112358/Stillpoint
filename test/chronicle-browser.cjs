// Optional multi-day integration check. Runs the built game in a fresh browser
// with every request intercepted. No server, personal saves or provider.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function main() {
  const browser=await chromium.launch({channel:process.env.STILLPOINT_BROWSER||undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try {
    const page=await browser.newPage({viewport:{width:740,height:480}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.text().startsWith('[bus]'))errors.push(m.text().slice(0,100));});
    await page.route('**/*',r=>r.request().url().startsWith('http://localhost/?')
      ? r.fulfill({path:path.join(__dirname,'../dist/index.html'),contentType:'text/html'})
      : r.abort());
    await page.goto('http://localhost/?notitle=1&skipprologue=1&q=low&brain=offline&mindsio=0&npcplans=0&npcambient=0&time=07:50&seed=1987&population=84');
    await page.waitForFunction(()=>window.__game?.ready,null,{timeout:90000});
    const report=await page.evaluate(async ()=>{
      const g=window.__game, t=g.time, S=g.debug.lives.S, timings=[];
      const review=g.minds.dayAccounts;
      g.minds.dayAccounts=day=>{
        const start=performance.now(), rows=review(day);
        timings.push(performance.now()-start);
        return rows;
      };
      const first=t.day;
      g.brain.fastForward=true;
      S.ff=true;
      try {
        for(let i=0;i<144*5;i++) {
          t.update(600/t.timeScale);
          if(t.hold||t.paused)throw Error('Clock stopped');
          if(i%6===0)g.npcs.resync();
          S.advance(600,true);
          g.generations.update();g.econ.update();g.town.update(t.simDt);
          g.minds.update(t.simDt);g.phones.update(t.simDt);
          await Promise.resolve();await Promise.resolve();
        }
      } finally { S.ff=false; }
      const rows=g.chronicle.list(), meta=g.chronicle.meta();
      const copy=JSON.parse(JSON.stringify(g.chronicle.save()));
      g.chronicle.load();g.chronicle.load(copy);
      const counts={};
      for(const r of rows)(counts[r.day]||={})[r.kind]=(counts[r.day][r.kind]||0)+1;
      const link=rows.find(r=>r.kind==='Partnership' && r.related && rows.some(b=>b.id===r.related[0]&&b.day<r.day));
      return {first,last:t.day,meta,counts,timings,
        chain:link?[rows.find(r=>r.id===link.related[0]),link]:[],
        ordered:rows.every((r,i)=>!i||r.day>=rows[i-1].day),
        intact:JSON.stringify(g.chronicle.list())===JSON.stringify(rows),
        drift:g.debug.econ.E.ledger.audit().drift};
    });
    console.log(JSON.stringify(report,null,2));
    if (process.argv[2]) {
      const folder=path.resolve(process.argv[2]);
      await page.setViewportSize({width:1400,height:900});
      await page.keyboard.press('j');
      await page.locator('[data-s="village"]').click({timeout:10000});
      await page.waitForTimeout(600);
      await page.screenshot({path:path.join(folder,'Stillpoint-village-journal.png')});
      await page.locator('.jb-export summary').click();
      const start=page.waitForEvent('download',{timeout:10000});
      await page.locator('[data-file="json"]').click();
      await (await start).saveAs(path.join(folder,'Stillpoint-village-journal.json'));
    }
    assert.deepEqual(errors,[]);
    assert.equal(report.last-report.first,5);
    assert.equal(report.timings.length,5);
    assert.equal(report.meta.reviewedThrough,report.last-1);
    assert.ok(report.ordered && report.intact && report.meta.retained>0);
    assert.equal(report.drift,0);
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
