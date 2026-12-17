"""End-to-end test: feeds synthetic hand landmarks through the real AirPoint pipeline in headless Chromium.
See tests/e2e/README.md."""
import asyncio, os
HERE = os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
URL = os.environ.get('AIRPOINT_URL', 'http://127.0.0.1:8099/index.php')
async def center(pg,sel):
    b=await pg.locator(sel).first.bounding_box(); return b['x']+b['width']/2, b['y']+b['height']/2
async def mclick(pg,sel,**kw):
    x,y=await center(pg,sel); await pg.mouse.move(x,y); await pg.wait_for_timeout(350); await pg.mouse.click(x,y,**kw); await pg.wait_for_timeout(500)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page(viewport={'width':1366,'height':800})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        # ---- FULLSCREEN: browser window is .wide; double-click the title bar (mouse demo)
        await mclick(pg,'.icon[data-arg=web]'); await pg.wait_for_timeout(500)
        x,y=await center(pg,'#win .wh h5'); await pg.mouse.move(x,y); await pg.wait_for_timeout(300)
        await pg.mouse.click(x,y); await pg.wait_for_timeout(140); await pg.mouse.click(x,y); await pg.wait_for_timeout(500)
        r=await pg.evaluate("(()=>{const r=document.getElementById('win').getBoundingClientRect();return [r.left,r.top,r.width,r.height,innerWidth,innerHeight, document.getElementById('win').classList.contains('full'), Math.round(document.getElementById('fr').getBoundingClientRect().height)]})()")
        print('fullscreen rect (l,t,w,h | viewport | full | iframe h):', r)
        # F key -> real browser fullscreen API (trusted key press)
        await pg.keyboard.press('f'); await pg.wait_for_timeout(500)
        print('after F key, win.full:', await pg.evaluate("document.getElementById('win').classList.contains('full')"))
        await pg.keyboard.press('f'); await pg.wait_for_timeout(300)
        # ---- BRIDGE demo site inside the browser app
        await pg.evaluate("AP.browser.go(location.origin+'/demo-site.html')"); await pg.wait_for_timeout(1500)
        print('bridge ready note hidden:', await pg.evaluate("document.getElementById('bnote').hidden"))
        fr=pg.frame_locator('#fr')
        async def fpos(sel):
            e=await pg.frame(url=lambda u:'demo-site' in u).locator(sel).bounding_box(); return e['x']+e['width']/2, e['y']+e['height']/2
        demo=pg.frame(url=lambda u:'demo-site' in u)
        for sel,label,kw in [('#padClick','click',{}),('#padDbl','dblclick',{'dbl':1}),('#padCtx','ctx',{'right':1})]:
            x,y=await fpos(sel); await pg.mouse.move(x,y); await pg.wait_for_timeout(500)
            if kw.get('dbl'):
                await pg.mouse.click(x,y); await pg.wait_for_timeout(140); await pg.mouse.click(x,y)
            elif kw.get('right'):
                await pg.mouse.click(x,y,button='right')
            else: await pg.mouse.click(x,y)
            await pg.wait_for_timeout(500)
        print('demo counters click/dbl/ctx:', await demo.inner_text('#nClick'), await demo.inner_text('#nDbl'), await demo.inner_text('#nCtx'))
        # right click on a link/background -> page cancels contextmenu (custom menu) 
        x,y=await fpos('h1'); await pg.mouse.move(x,y); await pg.wait_for_timeout(400); await pg.mouse.click(x,y,button='right'); await pg.wait_for_timeout(500)
        print('page custom menu shown:', await demo.evaluate("getComputedStyle(document.getElementById('menu')).display"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
