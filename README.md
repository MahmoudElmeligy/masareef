# Masareef — personal finance tracker (EGP)

An English note on what this repo is. The full technical README is below, in Arabic.

**What it does:** Arabic RTL personal finance app. Income and expense entries with category,
date, payment method and note; 14 default categories; a monthly budget with progress
thresholds; a dashboard with SVG charts; an analysis page (daily average, biggest expense,
month-over-month comparison, savings rate, six-month bars, top five); search and filters;
CSV export that opens correctly in Excel; phone + password accounts; dark mode; mobile layout.

**How it was tested:** signup and login, CRUD on transactions and categories, budget
thresholds, every chart, CSV export opened in Excel with Arabic text intact, month
boundaries, mobile layout, session expiry.

**Demo-only:** there is no seeded financial data. A fresh account starts empty.

**Honest limits:** EGP only, no bank sync or statement import, no recurring transactions, no
sharing between accounts. One Durable Object per user holds that user's data. Admin routes use
a single shared password rather than roles.

> Published copy. Cloudflare KV namespace ids in `wrangler.toml` are replaced with a
> placeholder, there are no secrets or `.env` files, and no real user data (registrations,
> orders, bookings, applications, CVs) is included. Demo/seed data is invented; where the
> original seed contained real contact details from public listings, they were replaced
> with placeholders.

---

# مصاريفي — تطبيق تتبع المصاريف الشخصية بالجنيه المصري

تطبيق ويب كامل لتسجيل الدخل والمصاريف، مع ميزانية شهرية وتحليل بالرسوم البيانية.
واجهة عربية من اليمين لليسار، وضع ليلي ونهاري، حسابات مستخدمين، وبيانات محفوظة على السيرفر.

- الموقع المباشر: https://masareef.awel-shoghlana.workers.dev
- تطوير: المهندس محمود المليجي

---

## 1) المميزات

| الميزة | التفاصيل |
| --- | --- |
| تسجيل الدخل والمصاريف | المبلغ، التصنيف، التاريخ، طريقة الدفع (كاش / فيزا / محفظة / تحويل)، وملاحظة اختيارية |
| تصنيفات | ١٤ تصنيف جاهز (١٠ مصروف + ٤ دخل) قابلين للإضافة والحذف، مع لون ورمز لكل تصنيف |
| ميزانية شهرية | سقف مصروف لكل شهر، شريط تقدم يتغير لونه عند ٨٠٪ وعند تجاوز الميزانية |
| لوحة رئيسية | الدخل والمصروف والمتبقي والميزانية، رسم المصروف اليومي، دونات توزيع التصنيفات، آخر الحركات |
| صفحة التحليل | متوسط المصروف اليومي، أكبر مصروف، مقارنة بالشهر السابق، نسبة الادخار، أعمدة آخر ٦ شهور، توزيع المصاريف، أكبر ٥ مصاريف |
| فلترة وبحث | بحث في الملاحظات والتصنيفات + فلتر بالنوع والتصنيف |
| تصدير CSV | كل الحركات بترميز UTF-8 مع BOM و CRLF، بيفتح عربي صح في Excel مباشرة |
| حسابات | تسجيل برقم موبايل مصري وكلمة سر، جلسة على كوكي HttpOnly لمدة ٣٠ يوم |
| الوضع الليلي | تبديل فوري ومحفوظ في المتصفح |
| موبايل | تصميم متجاوب مع شريط تنقل سفلي على الشاشات الصغيرة |

## 2) التقنيات

- **Cloudflare Workers** — السيرفر والـ API (بدون سيرفر تقليدي، على الخطة المجانية).
- **Durable Objects + SQLite** — تخزين البيانات. كل مستخدم له Durable Object خاص بيه، وده اللي بيمنع تعارض الكتابة المتزامنة اللي كانت بتحصل مع KV.
- **HTML/CSS/JS خالص** — بدون أي framework، والرسوم كلها SVG مرسومة بالكود (دونات، خط، أعمدة).
- **Web Crypto** — PBKDF2-SHA256 (١٠٠٬٠٠٠ دورة) لكلمات السر، و HMAC-SHA256 لتوقيع الجلسات.

## 3) هيكل المشروع

```
masareef/
├── wrangler.toml        إعدادات النشر والـ Durable Object
├── package.json
├── src/
│   ├── worker.js        كل مسارات الـ API + تقديم الملفات الثابتة
│   └── ledger.mjs       كلاس Ledger (Durable Object) وكل عمليات قاعدة البيانات
└── public/
    ├── index.html
    ├── app.js           منطق الواجهة والراوتر والرسوم
    └── style.css        التصميم + الوضع الليلي
```

### قاعدة البيانات (SQLite داخل الـ Durable Object)

| الجدول | الأعمدة |
| --- | --- |
| `users` | id, name, phone (unique), salt, hash, created_at |
| `tx` | id, user_id, type (income/expense), amount, cat, date, note, method, created_at |
| `cats` | id, user_id, name, type, color, icon, created_at |
| `budgets` | user_id, month (YYYY-MM), amount |

كل مستخدم معزول في Durable Object مستقل (`u:<userId>`)، وفيه فهرس واحد للمستخدمين (`users`) للبحث برقم الموبايل عند الدخول.

## 4) الـ API

| المسار | الطريقة | الوظيفة |
| --- | --- | --- |
| `/api/register` | POST | إنشاء حساب (اسم، موبايل، كلمة سر) + زرع التصنيفات الافتراضية |
| `/api/login` | POST | تسجيل الدخول وإصدار كوكي `ms_s` |
| `/api/logout` | POST | إنهاء الجلسة |
| `/api/me` | GET | المستخدم الحالي |
| `/api/data` | GET | الحركات + التصنيفات + الميزانيات (كل حاجة الواجهة محتاجاها) |
| `/api/tx` | POST | إضافة حركة |
| `/api/tx/:id` | PUT / DELETE | تعديل / حذف حركة |
| `/api/cat` | POST | إضافة تصنيف |
| `/api/cat/:id` | DELETE | حذف تصنيف (الحركات بتفضل موجودة بدون تصنيف) |
| `/api/budget` | POST | تحديد ميزانية شهر |
| `/api/wipe` | POST | مسح كل حركات وميزانيات المستخدم |
| `/api/export.csv` | GET | تصدير كل الحركات CSV |

فيه rate limit بسيط على تسجيل الدخول والتسجيل (١٢ محاولة في ١٠ دقائق لكل IP).

## 5) التشغيل والنشر

```bash
npm install
npx wrangler login                     # أو استخدم CLOUDFLARE_API_TOKEN
npx wrangler secret put SESSION_SECRET # أي نص طويل عشوائي، بيوقّع الجلسات
npx wrangler deploy
```

للتشغيل محليًا: `npx wrangler dev`.

## 6) حدود معروفة (بصراحة)

- مفيش استرجاع كلمة سر (لا إيميل ولا OTP)، لأن التسجيل برقم موبايل بس. الحل الحالي إن الحساب يتعمل من جديد.
- حذف تصنيف بيخلي حركاته بدون تصنيف، مش بيحذفها. ده مقصود للحفاظ على البيانات.
- العملة جنيه مصري بس، مفيش عملات متعددة ولا أسعار صرف.
- الرسوم SVG مرسومة بالكود: خفيفة وسريعة، لكن مفيش zoom أو tooltips متحركة زي مكتبات الشارت الكبيرة.
- مفيش إشعارات push أو إيميل تذكير بالميزانية؛ التنبيه بصري جوه الصفحة بس.
- مفيش تصدير Excel أو PDF، التصدير CSV فقط.
- البيانات مربوطة بالحساب: مسح كوكيز المتصفح مش بيضيّع البيانات، لكن نسيان كلمة السر بيمنع الوصول ليها.
- الأرقام بتتحسب بتوقيت جهاز المستخدم، والميزانية شهرية ميلادية.
