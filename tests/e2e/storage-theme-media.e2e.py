"""End-to-end: JSON-file storage, theme, transparent logo, Photos and Music.
Asserts (exit code 1 on failure). See tests/e2e/README.md."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get('AIRPOINT_URL', 'http://127.0.0.1:8099/index.php')
DATA = os.path.join(os.environ.get('AIRPOINT_DATA_DIR', '/tmp/airpoint-data'), 'airpoint.json')
failures = []

def check(name, ok, detail=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))
    if not ok: failures.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1366, 'height': 800}, color_scheme='dark')
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.add_script_tag(path=os.path.join(HERE, 'hand-fixture.js')); await pg.evaluate("AP.state.hand=true")

        async def hclick(sel, wait=450):
            await pg.evaluate(f"aim({sel!r})"); await pg.evaluate("runFrames('open',250)"); await pg.evaluate("pinchClick()"); await pg.wait_for_timeout(wait)

        # start from a clean state (earlier runs and other tests may have saved a note or a theme)
        await pg.evaluate("AP.store.setNow('note', ''); AP.cfg.theme = 'auto'; AP.applyTheme(); AP.store.setNow('settings', AP.cfg)")
        check('data.php is used for storage', await pg.evaluate("AP.store.server") is True)
        check('logo has a transparent background', await pg.evaluate("getComputedStyle(document.querySelector('.logo')).backgroundColor") == 'rgba(0, 0, 0, 0)')
        check('dark theme shows the light-lettered logo', await pg.evaluate("getComputedStyle(document.querySelector('.logo-dark')).display") == 'block')

        await hclick('#themeBtn', 500)                      # auto -> light
        check('theme: light', await pg.evaluate("document.documentElement.dataset.theme") == 'light')
        check('light theme shows the original logo', await pg.evaluate("getComputedStyle(document.querySelector('.logo-light')).display") == 'block')
        await hclick('#themeBtn', 500)                      # light -> dark
        check('theme: dark', await pg.evaluate("document.documentElement.dataset.theme") == 'dark')

        await hclick('.icon[data-arg=notes]', 900)
        for k in 'hi': await hclick(f'.key[data-arg="{k}"]', 200)
        await pg.wait_for_timeout(900)
        doc = json.load(open(DATA))
        check('note saved to data/airpoint.json', doc.get('note') == 'hi', doc.get('note'))
        check('theme saved to data/airpoint.json', doc.get('settings', {}).get('theme') == 'dark')
        await hclick('.x[data-act=close]', 400)

        await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(900)
        await pg.add_script_tag(path=os.path.join(HERE, 'hand-fixture.js')); await pg.evaluate("AP.state.hand=true")
        check('after wiping browser storage, data comes back from the file', await pg.evaluate("[AP.cfg.theme, AP.store.get('note')]") == ['dark', 'hi'])

        await hclick('.icon[data-arg=photos]', 1500)
        check('Photos lists thumbnails from the local folder', await pg.locator('.ph').count() >= 1)
        check('thumbnails load', await pg.evaluate("[...document.querySelectorAll('.ph img')].some(i=>i.complete&&i.naturalWidth>0)"))
        await hclick('.ph', 900)
        check('photo opens large', await pg.evaluate("(()=>{const i=document.querySelector('.ph-view img');return !!i&&i.naturalWidth>0})()"))
        await hclick('[data-act=phback]', 500); await hclick('.x[data-act=close]', 500)

        await hclick('.icon[data-arg=music]', 1500)
        n = await pg.locator('.trk').count()
        check('Music lists tracks from the local folder', n >= 1, n)
        if n:
            await hclick('.trk:nth-child(1)', 700)
            check('selecting a track updates the player', await pg.evaluate("document.querySelector('.trk.on')!==null"))

        # PHP unreachable -> browser storage fallback keeps working
        ctx2 = await b.new_context(viewport={'width': 1366, 'height': 800})
        pg2 = await ctx2.new_page()
        await pg2.route('**/data.php*', lambda r: r.abort())
        await pg2.goto(URL); await pg2.wait_for_timeout(800)
        check('fallback: server storage is off when data.php is unreachable', await pg2.evaluate("AP.store.server") is False)
        await pg2.evaluate("AP.cfg.theme='light'; AP.applyTheme(); AP.saveCfg()"); await pg2.wait_for_timeout(600)
        await pg2.reload(); await pg2.wait_for_timeout(800)
        check('fallback: settings survive a reload via localStorage', await pg2.evaluate("AP.cfg.theme") == 'light')

        check('no page errors', not errs, errs)
        await b.close()

asyncio.run(main())
sys.exit(1 if failures else 0)
