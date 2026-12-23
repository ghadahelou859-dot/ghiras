"""Run from the repository root with Python Playwright and system Chromium."""
import os
import shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright


def check(browser, url, width):
    context = browser.new_context(timezone_id="Asia/Riyadh",viewport=dict(width=width, height=800))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto(url)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    assert page.locator("html").get_attribute("dir") == "rtl"
    for view in ("home", "adhkar", "history", "library", "community", "settings", "admin"):
        page.evaluate("view => go(view)", view)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, view)
    page.evaluate("go('adhkar')")
    page.locator('[onclick^="tap"][onclick$=",1)"]').first.click()
    assert page.evaluate("aggregate().shared === 0 && aggregate().inside === 1")
    page.evaluate("s.share=true; tap('sub',1); manualForm('sub')")
    page.fill('#manual input[name=n]', '23')
    page.click('#manual .primary')
    assert page.evaluate("aggregate().manual === 23 && aggregate().shared === 1")
    page.evaluate("s.share=false; tap('sub',-1)")
    page.reload()
    assert page.evaluate("aggregate()") == dict(inside=1, shared=0, manual=23, days=1)
    page.evaluate("""() => {
      record('sub',shift(today(),-370),true).manual=40
      go('history')
    }""")
    for key, expected in [('day',23), ('month',23), ('year',23), ('all',63)]:
        page.locator(f'''[onclick="period='{key}';render()"]''').click()
        assert page.evaluate("aggregate(inPeriod).manual") == expected
    page.evaluate("go('home')")
    assert page.locator(".garden svg path").count() > 20
    first_scene=page.locator(".garden svg").inner_html()
    page.get_by_role("button",name="تدوير يمين").click()
    assert page.evaluate("gardenViews.home.angle===30")
    assert page.locator(".garden svg").inner_html()!=first_scene
    scene=page.locator(".garden > svg")
    scene.dispatch_event("pointerdown",{"pointerId":1,"isPrimary":True,"button":0,"clientX":20,"clientY":40})
    scene.dispatch_event("pointerup",{"pointerId":1,"isPrimary":True,"button":0,"clientX":90,"clientY":42})
    assert page.evaluate("gardenViews.home.angle===60")
    page.get_by_role("button",name="تكبير الحديقة").click()
    assert page.evaluate("gardenViews.home.zoom>1")
    page.get_by_text("إعادة العرض",exact=True).click()
    assert page.evaluate("gardenViews.home.angle===0 && gardenViews.home.zoom===1")
    assert page.evaluate("gardenSlice([{n:1000000,level:3,type:'tree'}],80000).length===12")
    page.evaluate("go('community')")
    page.get_by_role("button",name="جزء الحديقة التالي").click()
    assert page.evaluate("gardenViews.community.index===1")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("go('home')")

    page.evaluate("go('adhkar')")
    page.locator('[onclick^="startSession"]').first.click()
    page.get_by_text('إخفاء العدد', exact=True).click()
    assert not page.locator('.tap .count').is_visible()
    page.evaluate("go('history')")
    with page.expect_download() as card:
        page.evaluate("shareCard()")
    assert card.value.suggested_filename == "ghiras-card.png"
    assert page.evaluate("""() => {
      const x=s.items[0]
      x.plan.interval=1
      const level=plants()[0].level
      advance(2)
      return plants()[0].dry && plants()[0].level===level && target(x)===15
    }""")
    page.evaluate("tap('sub',1)")
    assert page.evaluate("!plants()[0].dry")
    page.evaluate("editItem()")
    page.fill('#edit input[name=text]', 'ذكر تجريبي')
    page.click('#edit .primary')
    page.evaluate("editItem(s.items.at(-1).id)")
    page.fill('#edit input[name=text]', 'تعديل تجريبي')
    page.click('#edit .primary')
    assert page.evaluate("active().at(-1).text==='تعديل تجريبي'")
    page.once("dialog", lambda dialog: dialog.accept())
    page.evaluate("archive(s.items.at(-1).id)")
    assert page.evaluate("active().length===7 && s.items.length===8")
    page.evaluate("go('settings')")
    page.fill('input[type=time]', '18:45')
    with page.expect_download() as calendar:
        page.get_by_text("تنزيل تذكير للتقويم").click()
    payload = calendar.value.path().read_bytes()
    assert b"T184500\r\n" in payload and b"RRULE:FREQ=DAILY" in payload
    assert "تعديل تجريبي".encode() not in payload
    # Complete one goal at local midnight, retain only the history on rollover.
    page.clock.install(time="2026-12-18T20:59:50Z")
    page.clock.pause_at("2026-12-18T20:59:55Z")
    page.evaluate("""() => {
      s=fresh();s.items=s.items.slice(0,1);s.items[0].plan.base=1;
      go('adhkar');midnight()
    }""")
    assert not page.locator('#extra').count()
    page.evaluate("tap('sub',1)")
    page.locator('#extra .primary').click()
    page.locator('#extra .primary').click()
    page.locator('#extraUndo').click()
    assert page.evaluate("aggregate().inside===2 && daily(today()).done && !aggregate().shared")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for period in ('day','month','year'):
        assert page.evaluate("p=>{period=p;return aggregate(inPeriod).inside}",period)==2
    page.clock.fast_forward(6000)
    assert not page.locator('#extra').count()
    assert page.evaluate("today()==='2026-12-19' && aggregate().inside===2 && streak(today(),true)===1")
    page.evaluate("""() => {
      for(let i=0;i<4;i++){
        s.offset=i;tap('sub',1)
      }
      go('history')
    }""")
    assert page.evaluate("""() => {
      const entries=Object.values(s.extraDays)
      return entries.length===5 && new Set(entries.slice(0,4).map(x=>x.item)).size===4 &&
        entries[4].cycle===2 && entries[4].item===entries[0].item && streak(today(),true)===5
    }""")
    assert page.locator('#view time').count()==5
    assert not errors, errors
    context.close()
    print("Passed", width)


with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="www")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"))
        for width in (360, 390, 1280):
            check(browser, f"http://127.0.0.1:{server.server_port}/", width)
        browser.close()
    server.shutdown()
