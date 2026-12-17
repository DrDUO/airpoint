"""End-to-end test: feeds synthetic hand landmarks through the real AirPoint pipeline in headless Chromium.
See tests/e2e/README.md."""
import asyncio, os
HERE = os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
URL = os.environ.get('AIRPOINT_URL', 'http://127.0.0.1:8099/index.php')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1366,'height':800})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500)
        await pg.add_script_tag(path=os.path.join(HERE, 'hand-fixture.js')); await pg.evaluate("AP.state.hand=true")
        async def hclick(sel, wait=450):
            await pg.evaluate(f"aim({sel!r})"); await pg.evaluate("runFrames('open',250)"); await pg.evaluate("pinchClick()"); await pg.wait_for_timeout(wait)
        async def hright(sel):
            await pg.evaluate(f"aim({sel!r})"); await pg.evaluate("runFrames('open',250)"); await pg.evaluate("(async()=>{await runFrames('mid',140);await runFrames('open',300)})()"); await pg.wait_for_timeout(200)
        # FILES
        await hclick('.icon[data-arg=files]', 900)
        await hclick('.fi[data-name=Projects]', 900)
        print('files: in Projects ->', await pg.evaluate("[...document.querySelectorAll('.fi span')].map(s=>s.textContent)"), '| crumbs', await pg.evaluate("[...document.querySelectorAll('.crumbs .btn')].map(b=>b.textContent.trim())"))
        await hclick('.fi[data-name="todo.md"]', 900)
        print('preview text:', (await pg.inner_text('.prev')).replace('\n',' | ')[:80])
        await hright('.fi[data-name="todo.md"]')
        print('file menu:', await pg.evaluate("[...document.querySelectorAll('#ctxm .btn')].map(b=>b.textContent)"))
        await pg.keyboard.press('Escape')
        await hclick('.crumbs .btn[data-act=fup]', 700)
        # Pictures: image preview
        await hclick('.fm-side .btn[data-arg=pictures]', 900); await hclick('.fi[data-name="photo.png"]', 1200)
        print('image preview:', await pg.evaluate("(()=>{const i=document.querySelector('.prev img');return i&&[i.naturalWidth,i.complete]})()"))
        await hclick('.x[data-act=close]', 500)
        # WHITEBOARD: pinch on canvas and move -> draws immediately
        await hclick('.icon[data-arg=board]', 900)
        await pg.evaluate("aim('#wbCanvas')"); await pg.evaluate("runFrames('open',250)")
        await pg.evaluate("""(async()=>{const s={...AP.state.tgt}; await runFrames('pinch',60);
           for(let i=0;i<40;i++){AP.state.tgt.x=s.x-100+i*5; AP.state.tgt.y=s.y+Math.sin(i/4)*40; await runFrames('pinch',16)} await runFrames('open',300)})()""")
        ink=await pg.evaluate("(()=>{const c=document.getElementById('wbCanvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()")
        print('whiteboard inked pixels:', ink)
        await hclick('.x[data-act=close]', 400)
        # CONVERTER 5 km -> mi via keypad
        await hclick('.icon[data-arg=conv]', 900)
        await pg.evaluate("document.querySelector('[data-act=cvkey][data-arg=C]').click()")
        await hclick('[data-act=cvkey][data-arg="5"]', 300)
        print('converter:', (await pg.inner_text('.conv-out')).strip())
        await hclick('.x[data-act=close]', 400)
        # TASKS: type with on-screen keyboard, add, toggle
        await hclick('.icon[data-arg=tasks]', 900)
        for k in ['a','i','r']:
            await hclick(f'.key[data-arg="{k}"]', 200)
        await hclick('[data-act=tadd]', 400)
        print('tasks:', await pg.evaluate("[...document.querySelectorAll('.task span')].map(s=>s.textContent)"))
        await hclick('.task', 500)
        print('task done class:', await pg.evaluate("document.querySelector('.task').classList.contains('done')"))
        await hclick('.x[data-act=close]', 400)
        # SETTINGS stepper
        await hclick('.icon[data-arg=set]', 900)
        v0=await pg.evaluate("AP.cfg.pinch"); await hclick('[data-act=cfgstep][data-arg="pinch|0.03"]', 400)
        print('pinch sensitivity', v0, '->', await pg.evaluate("AP.cfg.pinch"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
