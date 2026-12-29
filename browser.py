"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import subprocess
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    errors=[]
    seen=set()

    def open_page():
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
        page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
        page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
        return page,page.locator

    page,L=open_page()

    def click(id):
        L('#'+id).click()

    def layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors

    def ready():
        expect(L('#value')).to_have_text('12')
        expect(L('#choices b').nth(0)).to_have_text('902')
        expect(L('#trials button')).to_have_count(40)
        expect(L('#preview text')).to_have_count(24)
        expect(L('#choices button').nth(1)).to_be_disabled()
        expect(L('#choices button').nth(2)).to_be_disabled()
        layout()

    def download(id):
        page.wait_for_timeout(180)
        with page.expect_download() as d:
            L('#'+id).press('Enter') if id=="input" else click(id)
        return d.value.path().read_bytes()

    def verify(small=False):
        with tempfile.TemporaryDirectory() as tmp:
            j=Path(tmp)/'input.json'
            f=Path(tmp)/'report.json'
            j.write_bytes(download('input'))
            f.write_bytes(download('report'))
            data=json.loads(f.read_bytes())
            assert data['job']==json.loads(j.read_bytes())
            def cli(*args):
                return subprocess.check_output(['node','cli.mjs',*args],cwd=ROOT)
            assert cli('verify',j,f)==b'Verified\n'
            from reference import audit
            assert audit(data)
            raw=download('svg')
            assert raw==cli('svg',j,L('#limit').input_value())
            from xml.etree.ElementTree import fromstring
            labels=[e.text for e in fromstring(raw).iter('{http://www.w3.org/2000/svg}text')]
            assert labels==L('#preview text').all_text_contents()
            assert L('#preview text').evaluate_all('''ts=>ts.every(t=>{
                const b=t.getBBox(), x=+t.getAttribute('x')
                return b.x>=x-1 && b.x+b.width<=x+t.textContent.length*10+2
                    && b.y>=0 && b.y+b.height<=t.ownerSVGElement.viewBox.baseVal.height
            })''')
            if small:
                from reference import check as exhaustive
                assert exhaustive(data)

    page.goto(url,wait_until='networkidle')
    ready()
    for lang in ('en','zh'):
        if w<=390:
            L('h1').tap()
        page.mouse.move(1,1)
        page.wait_for_timeout(250)
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=out/f'{lang}-{w}.png',full_page=True)
        if lang=='en':
            if w<=390:
                L('#lang').tap()
            else:
                L('#lang').press('Enter')
            expect(L('h1')).to_have_text('双栏校样')
            layout()
    click('help')
    expect(L('#guide')).to_be_visible()
    page.keyboard.press('Escape')
    click('lang')
    verify()
    L('#more').tap() if w<=390 else L('#limit').press('ArrowRight')
    expect(L('#choices b').nth(0)).to_have_text('297')
    expect(L('#metrics')).to_contain_text('11 / 13')
    L('#choices button').nth(1).press('Enter')
    expect(L('#metrics')).to_contain_text('383')
    L('#choices button').nth(2).click()
    expect(L('#metrics')).to_contain_text('297')
    click('zoom')
    layout()
    click('zoom')
    L('#trials button').nth(10).click()
    expect(L('#empty')).to_contain_text('12')
    expect(L('#svg')).to_be_disabled()
    click('min')
    ready()
    click('edit')
    L('#copy').fill('aa~~b')
    click('apply')
    expect(L('#invalid')).to_contain_text('letters')
    L('#copy').fill('X')
    click('apply')
    expect(L('#empty')).to_contain_text('40')
    expect(L('#min')).to_be_disabled()
    click('edit')
    L('#inset').fill('0')
    L('#depth').fill('0')
    L('#copy').fill('<script>&\nA&amp;B')
    click('apply')
    expect(L('#preview text').first).to_have_text('<script>&')
    expect(L('#preview script')).to_have_count(0)
    verify(True)
    click('edit')
    job=json.loads((ROOT/'evidence/benchmark.json').read_bytes())['stress']['job']
    for k in ['width','inset','depth']:
        L('#'+k).fill(str(job[k]))
    L('#copy').fill('\n'.join(job['paragraphs']))
    click('apply')
    click('min')
    expect(L('#value')).to_have_text('24')
    expect(L('#preview text')).to_have_count(48)
    verify()
    layout()
    click('reset')
    ready()
    page.reload(wait_until='networkidle')
    ready()
    assert all(url+f in seen for f in WEB if f not in ('.nojekyll','LICENSE','index.html'))
    assert all(u.startswith(url) for u in seen),seen
    assert not errors,errors
    page.close()
    print("PASS",w,h,"EN ZH, height, alternatives, no fit, keyboard, SVG, report, invalid, maximum size, reload, console",flush=True)


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/galleyfit/'
        else:
            stage=Path(temp)/'galleyfit'
            stage.mkdir()
            for f in WEB:
                (stage/f).parent.mkdir(exist_ok=True,parents=True)
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/galleyfit/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        if not args.live:
            p=browser.new_page()
            p.route('**/examples/night.json',lambda route:route.fulfill(status=200,body='broken'))
            p.goto(url)
            expect(p.locator("#error")).to_contain_text("Example unavailable")
            expect(p.locator('#reset')).to_be_disabled()

            p.unroute('**/examples/night.json')
            p.reload()
            expect(p.locator('#value')).to_have_text('12')
            p.close()
            delayed=browser.new_page()
            waiting=[]
            delayed.route('**/examples/night.json',lambda route:waiting.append(route))
            delayed.goto(url,wait_until='domcontentloaded')
            delayed.locator('#edit').click()
            delayed.locator('#copy').fill('A\nB')
            delayed.locator('#apply').click()
            expect(delayed.locator('#preview text')).to_have_count(2)
            waiting[0].continue_()
            expect(delayed.locator('#reset')).to_be_enabled()
            expect(delayed.locator('#preview text')).to_have_count(2)
            delayed.close()
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
