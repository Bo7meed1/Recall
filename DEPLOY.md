# RECALL — نشر وتشغيل / Deploy & run

## النشر (الأسهل)
1. ارفع هذا المجلد كاملاً إلى Netlify Drop أو Cloudflare Pages أو GitHub Pages (لازم HTTPS).
2. افتح الرابط بكروم أندرويد ← **Install app / تثبيت التطبيق**.
3. بياناتك الحالية تبقى: نفس قاعدة البيانات المحلية `recall` تُرقّى تلقائياً بدون حذف أي ذكرى.
4. الذكاء الاصطناعي (اختياري): aistudio.google.com/apikey ← Create API key، ثم داخل التطبيق:
   الإعدادات ← الذكاء الاصطناعي ← الصق المفتاح ← حفظ واختبار.
   ملاحظة: الخطة المجانية قد تستخدم Google المحتوى لتحسين منتجاتها، فلا تحلّل بيانات حساسة.
5. عند نشر إصدار جديد، يظهر داخل التطبيق إشعار "أكو إصدار جديد" — التحديث ما يمسح بياناتك.

## Deploy
1. Upload this whole folder to Netlify Drop, Cloudflare Pages, or GitHub Pages (HTTPS required).
2. Open the URL in Android Chrome → **Install app**.
3. Existing data is preserved: the same local `recall` database is upgraded in place.
4. Optional AI: create a key at aistudio.google.com/apikey, then in the app
   **Settings → Artificial Intelligence → paste → Save and test**.
5. New deploys surface an in-app update prompt; updating never deletes local memories.

## Local development
```bash
python3 -m http.server 8080   # http://localhost:8080
node --test "tests/*.test.mjs"
```

## Optional private proxy
See `optional-proxy/cloudflare-worker.js`. Environment variables:
`GEMINI_API_KEY` (secret) and `ALLOWED_ORIGIN` (your deployed origin).
Then paste `https://your-worker.workers.dev/v1beta/` into
Settings → AI → Private proxy URL. No other configuration is required.
