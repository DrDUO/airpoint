"""End-to-end test: feeds synthetic hand landmarks through the real AirPoint pipeline in headless Chromium.
See tests/e2e/README.md."""
import asyncio, os
HERE = os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
URL = os.environ.get('AIRPOINT_URL', 'http://127.0.0.1:8099/index.php')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page(viewport={'width':1366,'height':800})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.add_script_tag(path=os.path.join(HERE, 'hand-fixture.js'))
        await pg.evaluate("AP.state.hand=true; document.getElementById('cam').style.display='block'")
        await pg.evaluate("runFrames('open',400)")
        # 1 CLICK via index pinch -> opens Trainer
        await pg.evaluate("aim('.icon[data-arg=train]')"); await pg.evaluate("runFrames('open',300)")
        await pg.evaluate("pinchClick()"); await pg.wait_for_timeout(300)
        print('1 click opened:', await pg.evaluate("AP.state.appId"))
        await pg.wait_for_timeout(500)
        # 2 DOUBLE CLICK on the double-click pad
        await pg.evaluate("aim('.pad[data-dbl=trdbl]')"); await pg.evaluate("runFrames('open',250)")
        await pg.evaluate("(async()=>{await runFrames('pinch',110);await runFrames('open',130);await runFrames('pinch',110);await runFrames('open',300)})()")
        print('2 dbl counter:', await pg.inner_text('#trD'), '| click counter:', await pg.inner_text('#trC'))
        # 3 single click pad
        await pg.evaluate("aim('.pad[data-act=trclick]')"); await pg.evaluate("runFrames('open',250)")
        await pg.evaluate("pinchClick()")
        print('3 click counter:', await pg.inner_text('#trC'))
        # 4 RIGHT CLICK (middle finger pinch)
        await pg.evaluate("aim('.pad[data-ctx=trainer]')"); await pg.evaluate("runFrames('open',250)")
        await pg.evaluate("(async()=>{await runFrames('mid',140);await runFrames('open',300)})()")
        print('4 context menu:', await pg.evaluate("getComputedStyle(document.getElementById('ctxm')).display"), await pg.evaluate("[...document.querySelectorAll('#ctxm .btn')].map(b=>b.textContent)"), '| right counter:', await pg.inner_text('#trR'))
        # choose a menu item with a click
        await pg.wait_for_timeout(400)
        await pg.evaluate("aim('#ctxm .btn:nth-child(2)')"); await pg.evaluate("runFrames('open',250)"); await pg.evaluate("pinchClick()")
        print('5 menu item clicked -> counters reset, menu hidden:', await pg.evaluate("getComputedStyle(document.getElementById('ctxm')).display"), await pg.inner_text('#trC'))
        # 6 DRAG the window by pinch-hold on its empty area
        before=await pg.evaluate("[AP.winPos.x,AP.winPos.y]")
        await pg.evaluate("aim('#win .meters')"); await pg.evaluate("runFrames('open',250)")
        await pg.evaluate("""(async()=>{
          const s={...AP.state.tgt};
          await runFrames('pinch',500);                       // hold past 350 ms -> drag starts
          for(let i=0;i<20;i++){ AP.state.tgt.x=s.x+i*6; AP.state.tgt.y=s.y+i*3; await runFrames('pinch',16) }
          await runFrames('open',300)})()""")
        print('6 window moved:', before, '->', await pg.evaluate("[Math.round(AP.winPos.x),Math.round(AP.winPos.y)]"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
