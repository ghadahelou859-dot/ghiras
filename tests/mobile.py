"""Verify the synchronized bundles through simulated Capacitor bridges."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os
import plistlib

BRIDGE = """
window.calls = [];
window.Capacitor = {
  PluginHeaders: Object.entries({
    LocalNotifications:['checkPermissions','requestPermissions','schedule','cancel'],
    Filesystem:['rmdir','writeFile'], Share:['share']
  }).map(([name,methods])=>({name,methods:methods.map(name=>({name,rtype:'promise'}))})),
  async nativePromise(plugin,method,args){
    calls.push({plugin,method,args});
    if(method==='checkPermissions')return {display:'prompt'};
    if(method==='requestPermissions')return {display:'granted'};
    if(method==='writeFile')return {uri:'file:///cache/'+args.path};
    return {};
  }
}
"""
bundles = {
    "android": ("android/app/src/main/assets/public", "window.androidBridge = {};"),
    "ios": ("ios/App/App/public", "window.webkit = {messageHandlers:{bridge:{}}};"),
}
assert not plistlib.loads(Path("ios/App/App/PrivacyInfo.xcprivacy").read_bytes())["NSPrivacyTracking"]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"))
    for platform, (root, setup) in bundles.items():
        for file in Path("www").rglob("*"):
            if file.is_file():
                assert file.read_bytes() == (Path(root)/file.relative_to("www")).read_bytes()
        handler = partial(SimpleHTTPRequestHandler, directory=root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            page = browser.new_page(viewport={"width": 375, "height": 812})
            page.set_default_timeout(4000)
            page.add_init_script(setup + BRIDGE)
            page.route("https://**/*", lambda route: route.abort())
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            assert page.evaluate("Capacitor.getPlatform()") == platform
            page.evaluate("go('settings')")
            assert page.evaluate("calls.every(c=>c.method!=='requestPermissions')")
            page.fill("input[type=time]", "06:42")
            page.locator('[onchange^="enableReminder"]').check()
            page.wait_for_function("calls.some(c=>c.method==='schedule')")
            assert page.evaluate("calls.find(c=>c.method==='schedule').args.notifications[0].schedule.on") == dict(hour=6,minute=42)
            page.locator('[onchange^="enableReminder"]').uncheck()
            page.wait_for_function("calls.at(-1).method==='cancel'")
            page.evaluate("go('history');shareCard()")
            page.wait_for_function("calls.some(c=>c.method==='share')")
            assert page.evaluate("calls.find(c=>c.method==='writeFile').args.data.startsWith('iVBOR')")
            assert page.evaluate("calls.at(-1).args.files[0].endsWith('-ghiras-card.png')")
            page.close()
            server.shutdown()
            print(platform, "bundle parity and simulated notification/share bridge passed")
    browser.close()
