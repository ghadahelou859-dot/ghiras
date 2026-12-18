"""Browser QA of owned Ghiras code only; no live Supabase or test account."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,time
from PIL import Image

with ThreadingHTTPServer(('127.0.0.1',0), partial(SimpleHTTPRequestHandler,directory='www')) as server:
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  c=browser.new_context(viewport={'width':1280,'height':980},service_workers='block')
  c.route('https://**/*',lambda r:r.abort())
  page=c.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  page.goto(f'http://127.0.0.1:{server.server_port}/')
  page.get_by_role('button',name='معاينة البستان',exact=True).click()
  page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  print('Desktop orchard ready, GLBs:',sum('.glb' in r for r in requests),flush=True)
  assert page.locator('#orchardCanvas canvas').count()==1
  page.locator('#orchardCanvas').screenshot(path='orchard-entrance.png',timeout=60000)
  page.get_by_role('button',name='شجرة زيتون مثمرة',exact=False).click()
  page.wait_for_timeout(1000)
  page.locator('#orchardCanvas').screenshot(path='orchard-olive.png',timeout=60000)
  # Real rendered image assets without UI overlays; no stock images.
  style=page.add_style_tag(content=".orchard-viewport > :not(.orchard-canvas){visibility:hidden!important}")
  page.locator('#orchardCanvas').screenshot(path='orchard-cover-raw.png',timeout=60000)
  im=Image.open('orchard-cover-raw.png').convert('RGB');im.thumbnail((540,380));im.save('assets/orchard/olive-cover.jpg',quality=82)
  for stage,name in [(4,'شجرة زيتون مثمرة'),(3,'زيتونة نامية'),(2,'غرسة صغيرة'),(1,'برعم زيتون'),(0,'بذرة زيتون')]:
   page.get_by_role('button',name=name,exact=False).click()
   page.wait_for_timeout(350)
   page.locator('#orchardCanvas').screenshot(path=f'orchard-stage-{stage}.png',timeout=60000)
   im=Image.open(f'orchard-stage-{stage}.png').convert('RGB');w,h=im.size;side=min(w,h)
   im=im.crop((int((w-side)/2),0,int((w+side)/2),side));im.thumbnail((240,240));im.save(f'assets/orchard/olive-stage-{stage}.jpg',quality=82)
  style.evaluate('(element)=>element.remove()')
  page.get_by_role('button',name='شجرة زيتون مثمرة',exact=False).click()
  before=page.evaluate('JSON.stringify(s.gardenCare||null)')
  page.locator('#orchardDetail').get_by_role('button',name='ري',exact=True).click()
  page.wait_for_timeout(550)
  page.locator('#orchardCanvas').screenshot(path='orchard-water.png',timeout=60000)
  assert page.evaluate('JSON.stringify(s.gardenCare||null)')==before
  page.get_by_role('button',name='تقدّمي').click()
  page.get_by_role('button',name='نظرة علوية').click()
  page.select_option('#orchardQuality','high');page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  assert any('olive-4-high.glb' in r for r in requests)
  page.locator('#orchardCanvas').screenshot(path='orchard-high.png',timeout=60000)
  page.select_option('#orchardQuality','medium');page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  page.get_by_role('button',name='زراعة زيتونة',exact=True).click()
  page.select_option('#olivePlantForm select','sub')
  page.get_by_role('button',name='ازرعي في بستان الزيتون').click()
  page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  assert page.evaluate("s.gardenCare.plants.length===1 && s.gardenCare.plants[0].planId==='sub'")
  assert page.evaluate("s.gardenCare.plants[0].species==='olive'")
  assert page.locator('#orchardDetail').get_by_role('button',name='ري',exact=True).is_disabled()
  page.evaluate("go('adhkar');tap('sub',1);openOwnedOlive(s.gardenCare.plants[0].id)")
  page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  page.locator('#orchardDetail').get_by_role('button',name='ري',exact=True).click()
  assert page.evaluate('s.gardenCare.plants[0].watered===today()')
  assert page.evaluate('aggregate().inside')==1
  page.reload();page.get_by_role('button',name='دخول البستان',exact=True).click()
  page.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  assert page.evaluate("s.gardenCare.plants[0].planId==='sub' && s.gardenCare.plants[0].watered===today()")
  assert not errors,errors
  c.close()
  m=browser.new_context(viewport={'width':390,'height':844},service_workers='block',is_mobile=True,has_touch=True,device_scale_factor=1)
  m.route('https://**/*',lambda r:r.abort());phone=m.new_page();phone.on('pageerror',lambda e:errors.append(str(e)))
  phone.goto(f'http://127.0.0.1:{server.server_port}/');phone.get_by_role('button',name='معاينة البستان',exact=True).click()
  phone.get_by_text('البستان جاهز للتجول.',exact=True).wait_for(timeout=60000)
  assert phone.locator('#orchardQuality').input_value()=='low'
  phone.locator('.orchard-viewport').screenshot(path='orchard-mobile.png',timeout=60000)
  assert not errors,errors
  print('Desktop/mobile WebGL, actual GLB, demo isolation, planting link, water condition, reload persistence passed',flush=True)
  browser.close()
 server.shutdown()
