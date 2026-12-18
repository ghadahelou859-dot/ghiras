"""Exercise Supabase JS with intercepted requests. Never contact a hosted project."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import json
import time
import uuid
import subprocess
from urllib.parse import urlparse, parse_qs
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright

owner = str(uuid.uuid4())
plans, events, prefs = [], {}, []
admin = False
requests = []
subtotals = {}
theme_rows = []
garden_rows = []
auth_calls = []
AUTH_REDIRECT = "https://ghiras-private-beta.ghadahelou859.chatgpt.site/"


def api(route):
    req = route.request
    name = req.url.split('?')[0].split('/')[-1]
    requests.append(name)
    body = req.post_data_json if req.post_data else {}
    if name == 'settings':
        result = {'external': {'email': True}}
    elif name in ('signup','resend','recover'):
        query = parse_qs(urlparse(req.url).query)
        assert query.get('redirect_to') == [AUTH_REDIRECT], (name,query)
        auth_calls.append(name)
        if name == 'signup':
            result = dict(id=owner, aud="authenticated", email="test@example.invalid", identities=[dict(id=owner)])
        else:
            result = {}
    elif name == 'token':
        result = dict(access_token="test-only", token_type="bearer", refresh_token="dummy",
                      expires_in=3600, expires_at=int(time.time())+3600, user=dict(id=owner))
    elif name == 'ghiras_plans':
        if body:
            plans.append(body)
        result = plans
    elif name == 'ghiras_submit':
        for e in body['batch']:
            events[e['id']] = dict(id=e['id'], plan_id=e['plan'], source=e['source'],
                count_delta=e['delta'], community_eligible=e['share'], reversal_of=e['undo'],
                local_day=e['day'], received_at=str(len(events)))
        result = None
    elif name == 'ghiras_extra_sync':
        device = body['device']
        for update in body['updates']:
            if update['revision'] > subtotals.get(device, (0, 0))[1]:
                subtotals[device] = (update['qty'], update['revision'])
        qty, revision = subtotals.get(device, (0, 0))
        result = [dict(day=body['local_today'],item=owner,text='ذكر إضافي',goal=5,cycle=1,
                       qty=qty,revision=revision,others=sum(v[0] for k,v in subtotals.items() if k!=device))] if events else []
    elif name == 'ghiras_events':
        result = list(events.values())
    elif name == 'ghiras_preferences':
        if body:
            prefs[:] = [body]
        result = prefs
    elif name == 'ghiras_garden_care':
        if body:
            garden_rows[:] = [dict(user_id=owner, **{k:v for k,v in body.items() if k != 'user_id'})]
        result = garden_rows
    elif name == 'ghiras_themes':
        result = theme_rows
    elif name == 'ghiras_is_admin':
        result = admin
    elif name == 'ghiras_totals':
        result = {'total': 1}
    elif name == 'ghiras_report':
        result = {'users': 5, 'manual': 9, 'counter': 1, 'participants': 1, 'individuals': [{'code':'ab1234567890cdef','manual':9,'counter':1,'active_days':4,'streak':2}]}
    else:
        result = []
    route.fulfill(status=200, content_type='application/json', body=json.dumps(result))


with TemporaryDirectory() as tmp, ThreadingHTTPServer(('127.0.0.1',0), partial(SimpleHTTPRequestHandler, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    bundle = Path(tmp)/'app.js'
    subprocess.run(['node_modules/.bin/esbuild','src/vendor.js','--bundle',
                    '--define:GHIRAS_KEY="sb_publishable_mock"',f'--outfile={bundle}'],check=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"))
        c=browser.new_context(service_workers='block',viewport=dict(width=390,height=844))
        c.route('https://**/*',api)
        c.route('**/dist/app.js',lambda route:route.fulfill(path=bundle))
        page=c.new_page()
        page.set_default_timeout(5500)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.click('#account')
        page.click('#connectionCheck')
        page.get_by_text('الاتصال بقاعدة غِراس يعمل.',exact=True).wait_for()
        page.click('#authChange')
        page.click('#auth button[type=submit]')
        page.get_by_text('أدخلي بريدًا إلكترونيًا صحيحًا.',exact=True).wait_for()
        assert not auth_calls
        page.fill('[name=email]','test@example.invalid')
        page.fill('[name=password]','test-only-password')
        page.fill('[name=confirmation]','wrong-password')
        page.click('#auth button[type=submit]')
        page.get_by_text('كلمتا المرور غير متطابقتين.',exact=True).wait_for()
        assert not auth_calls
        page.fill('[name=confirmation]','test-only-password')
        page.click('#auth button[type=submit]')
        page.get_by_text('أكّدي بريدك الإلكتروني',exact=True).wait_for()
        assert auth_calls==['signup']
        page.click('#confirmForm button[type=submit]')
        page.get_by_text('تم قبول طلب إعادة الإرسال.',exact=False).wait_for()
        assert auth_calls==['signup','resend']
        page.click('#confirmedLogin')
        page.click('#authRecovery')
        page.click('#recoverForm button[type=submit]')
        page.get_by_text('إذا كان الحساب مؤهلًا، ستصلك رسالة.',exact=False).wait_for()
        assert auth_calls==['signup','resend','recover']
        page.click('#recoverBack')
        page.fill('[name=password]','test-only-password')
        page.locator('#auth button').first.click()
        try:
            page.wait_for_function("account && !busy && $('sync').textContent==='تمت المزامنة'")
            assert not page.locator('#nav').get_by_text('الإدارة').count()
            assert prefs and garden_rows and garden_rows[0]['state']['version']==1
            assert page.evaluate('s.gardenRemoteReady && s.gardenCare.version===1')
            page.evaluate("go('adhkar');editItem()")
            page.fill('#edit input[name=text]','الحمد لله')
            page.click('#edit .primary')
            page.evaluate("changeConsent('share',true)")
            page.wait_for_function("s.items[0]?.revision===1 && !busy")
            c.set_offline(True)
            page.evaluate("tap(s.items[0].id,1);manualForm(s.items[0].id)")
            page.click('#manual .primary')
            assert page.evaluate('s.queue.length')==2
            c.set_offline(False)
            page.evaluate('sync()')
            page.wait_for_function("!busy && !s.queue.length")
            assert page.evaluate('aggregate()')==dict(inside=1,manual=10,shared=1,days=1)
            assert len(events)==2
            page.evaluate("tap(s.items[0].id,-1);sync()")
            page.wait_for_function('!busy && !s.queue.length')
            assert page.evaluate('aggregate().shared')==0
            c.set_offline(True)
            page.locator('#extra .primary').click()
            assert page.evaluate('s.extraDays[today()].pending')
            c.set_offline(False)
            page.evaluate('sync()')
            page.wait_for_function('!busy && !s.extraDays[today()].pending')
            second=browser.new_context(service_workers='block')
            second.route('https://**/*',api)
            second.route('**/dist/app.js',lambda route:route.fulfill(path=bundle))
            other=second.new_page()
            other.goto(page.url)
            other.click('#account')
            other.fill('[name=email]','test@example.invalid')
            other.fill('[name=password]','test-only-password')
            other.locator('#auth button').first.click()
            other.wait_for_selector('#extra')
            assert other.evaluate("extraTotal(s.extraDays[today()])===1")
            other.locator('#extra .primary').click()
            other.evaluate('sync()')
            other.wait_for_function('!busy && !s.extraDays[today()].pending')
            page.evaluate('sync()')
            page.wait_for_function('!busy && extraTotal(s.extraDays[today()])===2')
            assert page.evaluate('!aggregate().shared && aggregate().inside===2')
            theme_rows[:] = [dict(id=str(uuid.uuid4()),name="رمضان",published=True,
                starts_at=None,ends_at=None,priority=10,updated_at="2026-12-18T00:00:00Z",
                configuration=dict(green="#214b4c",cream="#faf4e1",leaves="#5c8967",roses="#cd9866",icon="🌙"))]
            page.evaluate("refreshContent()")
            other.evaluate("refreshContent()")
            for client in (page,other):
                client.wait_for_function("theme.icon==='🌙' && theme.green==='#214b4c'")
                client.evaluate("go('home')")
                assert client.locator(".garden svg path").count()>20
            theme_rows.clear()
            page.evaluate("refreshContent()")
            second.close()
            assert page.evaluate("rebuild([], [{local_day:today(),plan_id:s.items[0].id,target:33}])[today()][s.items[0].id].goal===33")
            admin=True
            page.evaluate('sync()')
            page.evaluate("go('admin')")
            page.wait_for_selector('.actions')
            page.get_by_text('ab1234567890cdef',exact=True).wait_for()
            assert page.locator('.member-list').get_by_text('الاستمرار:',exact=False).count()==1
            with page.expect_download() as download:
                page.get_by_text('Excel').click()
            file=Path(tmp)/'report.xlsx'
            download.value.save_as(file)
            assert load_workbook(file).active['B1'].value==5
            assert page.pdf(format='A4').startswith(b'%PDF')
            page.evaluate("editor('extra_library')")
            assert page.locator('#editor input[name=goal]').count()==1
            page.evaluate("closeModal();editor('themes')")
            page.fill('#editor input[name=name]', 'رمضان')
            page.locator('#editor input[name=name]').blur()
            page.set_input_files('#upload','icons/192.png')
            page.select_option("select[name=crown]", "مخروطي")
            page.select_option("select[name=bloom]", "مزدوجة")
            page.click('#preview')
            page.wait_for_selector('#sample svg path')
            assert page.evaluate("theme.background.startsWith('data:image/png') && theme.green==='#214b4c' && theme.crown==='مخروطي' && theme.bloom==='مزدوجة'")
            page.evaluate("closeModal();switchUser(null)")
            assert page.evaluate("aggregate().manual===0 && !canManage")
            assert not errors,errors
            print('Mock auth, offline queue, consent, reversal, Excel, preview and logout passed')
        except Exception:
            print(requests,errors,page.locator('body').inner_text()[:300])
            raise
        browser.close()
    server.shutdown()
