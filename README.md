# غِراس | حديقة الأذكار

تطبيق عربي مجاني وواجهة RTL. الحديقة للتشجيع فقط، ولا تقيس الإيمان أو الثواب. هذه نسخة تطوير للمراجعة قبل النشر.

[متابعة النسخة التجريبية — 18 ديسمبر 2026](docs/private-beta-2026-12-18.md)

[التقرير السابق للنسخة التجريبية](docs/beta-review.md)

## التشغيل

من جذر المستودع، باستخدام Node.js 24 وnpm وPython 3 ومتصفح Chromium، شغّل

```sh
npm ci
npm run build
python3 -m http.server 8000 --bind 127.0.0.1 --directory www
```

افتح الصفحة الرئيسية على المنفذ 8000. يستخدم عامل الخدمة HTTPS أو العنوان المحلي. بعد أول تحميل ناجح يمكن إعادة فتح التطبيق دون شبكة. يحدّث البناء معرّف التخزين المؤقت بتغيّر ملفات الواجهة. لإكمال تحديث عامل الخدمة أغلق التبويبات السابقة ثم افتح التطبيق. لا تقدّم جذر المستودع على الإنترنت.

وضع الضيف متاح دون إعداد. يحتفظ بالمفتاح المحلي السابق `ghiras-full-v2` وبيانات الحديقة الجماعية فيه أمثلة. لا يرسل سجلات الضيف إلى الحساب تلقائيًا. لا تمسح بيانات الموقع قبل مزامنة الأعداد. لا تستخدم حسابًا شخصيًا على جهاز مشترك، فالتقدم والطابور محفوظان في تخزين المتصفح لكل حساب حتى بعد تسجيل الخروج. لا تفتح نسختين للتحرير بالتزامن في المتصفح نفسه.

## ربط الحسابات

المشروع الوحيد المسموح به هو `lzezjvshyaulfvsvyvcn`. راجع [دليل الربط والخصوصية](docs/implementation.md) قبل تطبيق الترحيل. لا تشغّل ملف البنية المرجعي على المشروع. اقرأ متغير البيئة العام `GHIRAS_PUBLISHABLE_KEY` عند البناء من إعدادات البيئة، ولا تستخدم مفاتيح سرية. المفتاح العام من نوع `sb_publishable_` فقط. يُضمَّن في تطبيق المتصفح. لا يُفعّل الاتصال عند غيابه.

## الاختبارات

بعد البناء ثبّت Python Playwright وopenpyxl في بيئة اختبار، وتحقق من وجود Chromium على PATH. لا تحتاج الاختبارات إلى حساب حقيقي أو مفاتيح.

```sh
npm test
python3 tests/smoke.py
python3 tests/cloud.py
```

- يختبر `tests/security.js` البنية المرجعية والترحيل في محرك PostgreSQL محلي مؤقت PGlite مع أدوار مصطنعة وبديل محلي لدالة auth.uid.
- يفحص `tests/smoke.py` حزمة www في Chromium دون شبكة، بعروض 360 و390 و1280، بما يشمل نمو النبات والعطش والأهداف والتراجع والتعديل وإخفاء الأعداد وإنشاء صورة.
- يستخدم `tests/cloud.py` مكتبة Supabase الفعلية مع اعتراض طلبات HTTPS وإجابات مصطنعة داخل المتصفح. يفحص الدخول والطابور وإعادة الاتصال والإدارة وتصدير Excel والطباعة ومعاينة مظهر. لا يثبت سلامة إعدادات مشروع مستضاف.

## نسختا الهاتف

بعد تثبيت الاعتماديات شغّل `npm run mobile` لإعادة بناء www ونسخها إلى Android وiOS وتحديث إضافات Capacitor. كرر الأمر بعد تعديل الواجهة أو مفتاح البناء. شغّل `python3 tests/mobile.py` بعد المزامنة لمقارنة الملفات واختبار واجهات الإشعارات والمشاركة بمحاكاة جسر الهاتف في Chromium.

- يتطلب Android مترجم JDK 21 وحزمة Android SDK 36 مرخّصة، مع ضبط ANDROID_HOME. من مجلد android شغّل `./gradlew :app:assembleDebug`. لا توجد مفاتيح توقيع إصدار في المستودع.
- يتطلب iOS نظام macOS وXcode. افتح `ios/App/App.xcodeproj` بعد المزامنة. راجع المعرّف والفريق والتوقيع وإفصاحات الخصوصية قبل التوزيع.
- في الويب يتيح قسم الإعدادات تنزيل ملف تقويم يومي اختياري. بعد استيراده يدير التقويم توقيته وإلغاءه. في تطبيق الهاتف يُطلب إذن الإشعار عند التفعيل وتُستخدم جدولة النظام المحلية دون خادم دفع.

راجع [دليل ربط Supabase وصلاحيات الفحص والترحيل](docs/supabase-access.md) قبل الاتصال الحي.

[النسخ الاحتياطي المجاني واختبار الاستعادة قبل أول ترحيل](docs/backup.md)

### Free personal dhikr plants (beta)
One ordinary plant per distinct personal dhikr; existing unclaimed dhikr may
choose any ordinary species without consuming the bonus seed balance. Archived
dhikr reactivate their original plan. Pinned annual rules grant one renewed
cycle after completion; loss requires a replacement seed rather than another
free claim. The additive 202612180009 migration preserves JSON, records and
legacy specimens while backfilling a private identity ledger and rejecting
duplicate claims and removal/reassignment. Existing reward and annual policy
screens remain authoritative. Rare types are bonus-only; standalone bonus
plants use extra dhikr activity. The server validates claim uniqueness and
ownership; existing client-authored growth/reward state is not a complete
server-side proof of worship or anti-cheat system.

### Approved visual identity (beta)
The fixed terrace uses the user's approved Palestinian terrace photograph,
cropped only to remove the decorative phone clock and compressed as WebP
(`assets/identity/terrace-day.webp`). The sixteen original botanical photo
illustrations in `assets/plants/` were generated as a single 4×4 catalogue
with realistic botanical plants, neutral daylight and matching backgrounds,
then individually cropped and optimized as WebP. They identify species;
only the olive stage-specific illustrations depict individual growth stages.
All actual stage, health, linked dhikr and progress values remain data-driven.
The existing 3D orchard remains separate. CSS variables and body attributes
for season/light/weather prepare the shell for future same-view variants;
no live weather service or permission is enabled. The approved terrace and
logo are stable across themes; custom uploaded art remains in the admin
preview. Anonymous public totals come from the existing Supabase RPC;
guest-only samples are labelled local and not counted in the live total.

### Daily personal goal completion
Every personal dhikr card now has a daily "تم" button, which records only
the remaining daily target as a private manual contribution. The green
completed state derives from the total, regardless of source. Undo targets
the exact completion request, not ordinary manual counts or counter presses.
The additive `202612230010_daily_goal_completion.sql` migration extends the
existing submission gateway: it computes the remaining target under its
per-account transaction lock and records request IDs (including no-ops) in a
private ledger. The existing ledger still drives streaks, annual growth and
once-per-day rewards across devices. The local date resets the button without
deleting prior days; unsynced completion intents are saved to the usual queue.
Ordinary manual corrections exclude the separately reversible completion
amount. Run `node tests/goal-completion.js` for the isolated database and
client regression tests.

### Orchard HUD and all-species 3D beta
Every unlocked orchard uses the same WebGL viewport and compact glass HUD. Plant details are on demand, care actions retain existing requirements and save once before rendering. Camera eases into the interaction and blocks movement/actions until completion; immersive view restores with the eye or Escape. Existing olive GLBs are unchanged; other species have original instanced procedural preview meshes pending final botanical GLB approval. Browsers without WebGL use a clearly labeled photo fallback that still runs/saves care. No database schema changes. Run `node tests/orchard-hud.js` to exercise species geometry and camera framing.

### Connected orchard world
Dar Ghiras is the central anchor of a single spatial world. First planting of each species group reserves an orchard in planting-ledger order; additional plants fill six stable slots per expansion plot. All persisted garden records, including lost plants, retain their slots; no schema migration or modification of plant/dhikr records is required. The append-only garden ledger must remain ordered and must not be filtered before layout. The renderer draws continuous limestone paths and a shared terrain, supports walk and overhead views, and streams detailed plant stages around the camera (10/18/26 by quality), with an interactive map fallback without WebGL.
