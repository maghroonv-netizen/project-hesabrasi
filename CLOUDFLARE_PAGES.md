# انتشار نسخهٔ وب در Cloudflare Workers (Static Assets)

این مخزن برای انتشار از Git به‌صورت یک Worker ایستا آماده شده است. مخزن شامل فایل‌های توسعه و آزمون است؛ فرمان `npm run build:pages` فقط این دو فایل را در `dist/` می‌سازد:

- `index.html`
- `audit-google-auto-redesigned.html`

پیکربندی `wrangler.jsonc` به Cloudflare می‌گوید فقط `dist/` را به‌عنوان static assets منتشر کند. نام Worker در این فایل باید با مقصد زنده (`project-hesabrasi.maghroonv.workers.dev`) یکی باشد. بنابراین فایل‌های آزمون و دیگر فایل‌های مخزن وارد سایت نمی‌شوند. `dist/` خروجی تولیدی است و در Git ثبت نمی‌شود.

## اتصال مخزن از داشبورد

1. در Cloudflare از **Workers & Pages → Create application → From Git repository** وارد شوید. برای این پروژه، این مسیر Git-based Worker با دارایی‌های ایستا است.
2. GitHub را وصل کنید و مخزن `maghroonv-netizen/project-hesabrasi` را انتخاب کنید.
3. در تنظیمات ساخت:
   - **Build command:** `npm run build:pages`
   - **Production branch:** `arena/f1d36130-project-hesabrasi` برای انتشار همین شاخه
   - **Preview builds:** روشن
   - **Protect with Cloudflare Access:** خاموش اگر سایت باید برای همه باز باشد
   - **Advanced settings / Root directory:** `/` یا ریشهٔ مخزن
   - **Deploy command:** مقدار پیش‌فرض `npx wrangler deploy` را نگه دارید
4. Deploy را بزنید. Wrangler از `wrangler.jsonc` مسیر `dist` را می‌خواند و نشانی `*.workers.dev` را در داشبورد نشان می‌دهد.
5. (اختیاری) دامنهٔ شخصی را از تنظیمات Worker به پروژه وصل کنید.

## نکات امنیت و دسترسی

- مخزن GitHub را در صورت نیاز خصوصی نگه دارید؛ اتصال Worker به مخزن خصوصی ممکن است، مشروط به مجوز GitHub App. بااین‌حال هر چیزی که به مرورگر بازدیدکننده فرستاده شود (از جمله HTML/JavaScript برنامه) قابل مشاهده است. انتشار استاتیک، پنهان‌سازی کد نیست.
- هیچ رمز، توکن یا کلید API را در HTML یا متغیرهای عمومی سمت مرورگر قرار ندهید.
- انتشار موفق Cloudflare دسترسی از داخل ایران را تضمین نمی‌کند؛ نشانی `workers.dev` و دامنهٔ سفارشی را از چند اپراتور داخل ایران آزمایش کنید.
- میزبانی استاتیک به‌تنهایی فایل‌های پرونده را به فضای ابری منتقل یا بین کاربران همگام نمی‌کند؛ ذخیره‌سازی فعلی برنامه در مرورگر کاربر است.
