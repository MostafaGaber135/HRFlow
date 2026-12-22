# E-mail delivery / إرسال البريد

HRFlow sends 20 kinds of e-mail (codes, invites, password, address and role changes, new sign-in and signed-out-device
alerts, leave notices, the monthly report, the check-in reminder) in Arabic and English. Every message has an HTML part with inline styles and a plain-text part.

- [English](#english)
- [العربية](#العربية)

---

## English

### 1. Two modes

| `MAIL_MODE`         | Where mail goes                                    | When                                 |
| ------------------- | -------------------------------------------------- | ------------------------------------ |
| `mailpit` (default) | Mailpit on your computer (<http://localhost:8025>) | Development, demos, end-to-end tests |
| `smtp`              | Your provider, through `SMTP_URL` (real inboxes)   | Production, and deliverability tests |

In `smtp` mode the API refuses to start unless `SMTP_URL`, `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME`
are all set; the error names the missing variables, never their values. Production (`NODE_ENV=production`) refuses
any mode but `smtp`.

**Safety outside production:** with `MAIL_MODE=smtp` and `NODE_ENV` not `production`, mail to demo and test domains
(`example.com/.net/.org`, `test.com`, `*.example`, `*.test`, `*.local`, `*.localhost`, `*.invalid` and the sample
company's `nile-tech.example`) is not sent. The log says which domain was refused, never the address.

### 2. Choosing a provider

Any provider that offers SMTP works; HRFlow does not depend on one. Look for:

- **Transactional sending** (one message per event), not a newsletter tool.
- **Domain verification** with SPF and DKIM records you add to your DNS.
- **Bounce and complaint handling** and a dashboard of what was delivered.
- **Region and data terms** that suit your company and your employees' data.
- **SMTP on port 465 (TLS) or 587 (STARTTLS).**

Common choices include Amazon SES, Postmark, Mailgun, SendGrid, Brevo, Zoho ZeptoMail and Google Workspace's SMTP
relay. Start in the provider's sandbox or test mode if it has one.

### 3. SMTP credentials

1. In the provider's console, create **SMTP credentials** (often a separate user name and password, or an API key used
   as the password) limited to sending only.
2. Write them into `.env` on the server only, as one URL:
   `SMTP_URL=smtps://USER:PASSWORD@smtp.provider.example:465` (or `smtp://…:587` for STARTTLS).
   Characters such as `@`, `:` or `/` inside the user name or password must be percent-encoded (`@` → `%40`).
3. Never commit `.env`, never paste the URL into a ticket or chat, and never log it. HRFlow logs only the host.
   `.env.example` keeps placeholders only.

```dotenv
MAIL_MODE=smtp
SMTP_URL=smtps://USER:PASSWORD@smtp.provider.example:465
MAIL_FROM_ADDRESS=no-reply@hr.yourcompany.com
MAIL_FROM_NAME=HRFlow
MAIL_REPLY_TO=   # optional; a shared mailbox such as hr-replies@yourcompany.com
MAIL_SUPPORT_ADDRESS=hr-support@yourcompany.com   # optional
MAIL_LOGO_URL=https://hr.yourcompany.com/email/logo.png   # optional
WEB_APP_URL=https://hr.yourcompany.com
```

**Logo.** By default the header's logo mark (the rounded purple square with a check, then "HRFlow") is drawn in HTML,
so no picture is loaded: it shows in Gmail and Outlook even when pictures are blocked, and on a local computer too.
Outlook on Windows draws the square without rounded corners. `MAIL_LOGO_URL` is optional: a public **PNG** (not SVG,
which Gmail and Outlook do not show), https in production; when set, it replaces the drawn mark.

### 4. Sender address and domain verification

- Send from a domain you own, ideally a subdomain used only for this (for example `hr.yourcompany.com`), so its
  reputation is separate from your staff's own mail.
- Verify that domain in the provider's console. Free mailbox domains (gmail.com, outlook.com, …) cannot be used as
  `MAIL_FROM_ADDRESS`: other servers will reject or junk them.
- `MAIL_REPLY_TO` (optional) is the only source of the Reply-To header; nothing in the code, the seeds or the examples
  sets one. Use a shared mailbox somebody reads, **never a person's own address**: every recipient can see it in the
  message headers. Empty means no Reply-To header.
- The footer follows it: without `MAIL_REPLY_TO` it says _"please don't reply"_, with it _"You can reply to it if you
  need help"_.
- `MAIL_SUPPORT_ADDRESS` (optional) is the help address the footer names: _"Need help? Write to …"_. Use a shared
  mailbox such as `hr-support@`. Without it the footer has no help line.

### 5. SPF, DKIM and DMARC

Add the records the provider gives you to your DNS, then wait for the console to show them as verified.

| Record    | Type         | Purpose                                         | Example (values come from your provider)                               |
| --------- | ------------ | ----------------------------------------------- | ---------------------------------------------------------------------- |
| **SPF**   | TXT          | Which servers may send for the domain           | `hr.yourcompany.com TXT "v=spf1 include:<provider-spf> ~all"`          |
| **DKIM**  | TXT or CNAME | Signs each message so it cannot be altered      | `<selector>._domainkey.hr.yourcompany.com CNAME <provider-target>`     |
| **DMARC** | TXT          | What receivers do when SPF/DKIM fail, + reports | `_dmarc.hr.yourcompany.com TXT "v=DMARC1; p=none; rua=mailto:dmarc@…"` |

- A domain has **one** SPF record; merge `include:` entries instead of adding a second record.
- Start DMARC with `p=none`, read the reports for a few weeks, then move to `p=quarantine` and later `p=reject`.
- Many providers also ask for a custom **Return-Path / MAIL FROM** subdomain; add it so SPF aligns with your domain.

### 6. Testing delivery

1. Start the API once with the new settings; the log says `Account mail is ready (smtp at <host>)` or names the problem.
2. Send a test to an inbox you own:

   ```bash
   pnpm mail:send-test you@yourcompany.com
   ```

   It shows mode, server host, sender and recipient, and sends one message per language only after you type `y`.
   With no terminal (CI, a pipe) it sends nothing.

3. In the received message, open "show original" and check `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`, that the logo
   shows (also with pictures blocked), that Arabic reads right to left, and that the plain-text version is readable.
4. Try at least Gmail and Outlook, on the web and on a phone, in light and dark mode.
5. Watch the provider's dashboard for bounces and complaints during the first days.

Locally, `pnpm mail:preview` writes all 20 kinds in both languages to `apps/api/mail-preview/` without sending, and
`pnpm mail:test` checks the queue, the mail server and the running API.

### 7. When sending fails

- Each e-mail is retried 5 times with exponential backoff (5 s, 10 s, 20 s, 40 s). Failures are logged with the mail
  kind and an id, never the address, code or content; addresses inside server errors are replaced by `[address]`.
- For codes, the screen asks whether the e-mail went out. If sending failed it says _"We couldn't send the e-mail with
  your code"_ and the person can ask for a new code.

### 8. Rotating credentials

1. Create a **new** SMTP credential in the provider's console (keep the old one for now).
2. Put the new `SMTP_URL` in the server's `.env` (or secret store) and restart the API.
3. Check the startup log and send `pnpm mail:send-test` to yourself.
4. Delete the old credential in the console.

Rotate at least once a year, whenever someone with access leaves, and at once if the URL was ever exposed.

### 9. Languages and security notices

- **Language:** every message about an account, codes included, is in the language that person saved on their profile.
  An invite is in the language chosen for the invited person, which is saved with their account. Without a saved
  language the company's default counts. Only the sign-up code, sent before any account exists, uses the language on
  screen. Arabic messages are right to left.
- **New sign-in:** sent for every new session, from a known browser too. The one exception is the session that comes
  with creating the company account, which the welcome message announces.
- **Role changed:** sent to the person when their role changes, including being made or removed as a Company Admin.
  People who have not accepted their invite yet get none.
- **Another company tried to add you:** when an admin adds an address that has an account in another company. It names no
  company, and one person gets at most 3 a day.
- **Ownership transferred:** one message to the new owner and one to the former one.
- **Address changed:** goes to the old address. Employees are told to contact their company admin; an admin is told to
  reset their password, because there may be no other admin to turn to.
- **Deactivated or activated: no e-mail, on purpose.** Telling people is the company's own conversation to have, and
  the sign-in page already says that an account is deactivated to whoever has its password.

---

## العربية

### 1. وضعان للإرسال

| `MAIL_MODE`           | فين بيروح البريد                                    | إمتى                          |
| --------------------- | --------------------------------------------------- | ----------------------------- |
| `mailpit` (الافتراضي) | Mailpit على جهازك (<http://localhost:8025>)         | التطوير والعروض واختبارات e2e |
| `smtp`                | مزوّد البريد عن طريق `SMTP_URL` (صناديق بريد حقيقية) | الإنتاج واختبار وصول الرسائل  |

في وضع `smtp` الـ API مش بيشتغل إلا لو `SMTP_URL` و`MAIL_FROM_ADDRESS` و`MAIL_FROM_NAME` كلهم
موجودين؛ رسالة الخطأ بتذكر أسماء المتغيرات الناقصة بس، من غير قيمها. وفي الإنتاج (`NODE_ENV=production`) لازم الوضع
يكون `smtp`.

**أمان خارج الإنتاج:** لو `MAIL_MODE=smtp` و`NODE_ENV` مش `production`، البريد لنطاقات العرض والاختبار
(`example.com/.net/.org` و`test.com` و`*.example` و`*.test` و`*.local` و`*.localhost` و`*.invalid` ونطاق الشركة
التجريبية `nile-tech.example`) مش بيتبعت. السجل بيذكر النطاق المرفوض بس، مش العنوان.

### 2. اختيار المزوّد

أي مزوّد عنده SMTP ينفع، وHRFlow مش مربوط بمزوّد معيّن. دوّر على:

- **إرسال transactional** (رسالة لكل حدث)، مش أداة نشرات بريدية.
- **توثيق النطاق** بسجلات SPF وDKIM تضيفها في الـ DNS.
- **متابعة الرسائل المرتدة والشكاوى** ولوحة توضّح اللي اتسلّم.
- **منطقة تخزين وشروط بيانات** مناسبة لشركتك ولبيانات الموظفين.
- **SMTP على المنفذ 465 (TLS) أو 587 (STARTTLS).**

من الاختيارات المنتشرة: Amazon SES وPostmark وMailgun وSendGrid وBrevo وZoho ZeptoMail وخدمة SMTP relay في
Google Workspace. ابدأ بوضع الـ sandbox أو الاختبار عند المزوّد لو موجود.

### 3. بيانات دخول SMTP

1. من لوحة المزوّد اعمل **SMTP credentials** (غالبًا اسم مستخدم وكلمة مرور منفصلين، أو API key بيُستخدم ككلمة مرور)
   بصلاحية الإرسال بس.
2. اكتبهم في ملف `.env` على السيرفر بس، كرابط واحد:
   `SMTP_URL=smtps://USER:PASSWORD@smtp.provider.example:465` (أو `smtp://…:587` مع STARTTLS).
   لو اسم المستخدم أو كلمة المرور فيهم `@` أو `:` أو `/` لازم يتكتبوا بالـ percent-encoding (`@` ← `%40`).
3. ممنوع تعمل commit لملف `.env`، وممنوع تلصق الرابط في تذكرة أو شات، وممنوع يتكتب في السجلات. HRFlow بيكتب اسم
   السيرفر (host) بس. ملف `.env.example` فيه قيم placeholder بس.

```dotenv
MAIL_MODE=smtp
SMTP_URL=smtps://USER:PASSWORD@smtp.provider.example:465
MAIL_FROM_ADDRESS=no-reply@hr.yourcompany.com
MAIL_FROM_NAME=HRFlow
MAIL_REPLY_TO=   # اختياري؛ صندوق مشترك زي hr-replies@yourcompany.com
MAIL_SUPPORT_ADDRESS=hr-support@yourcompany.com   # اختياري
MAIL_LOGO_URL=https://hr.yourcompany.com/email/logo.png   # اختياري
WEB_APP_URL=https://hr.yourcompany.com
```

**اللوجو.** افتراضيًا علامة اللوجو في أول الرسالة (المربع البنفسجي بحواف مستديرة وجواه علامة صح، وبعده "HRFlow")
بتترسم بالـ HTML، فمفيش صورة بتتحمّل: بتظهر في Gmail وOutlook حتى لو الصور مقفولة، وكمان على جهازك المحلي. Outlook على
Windows بيرسم المربع من غير حواف مستديرة. `MAIL_LOGO_URL` اختياري: صورة **PNG** عامة (مش SVG، لأن Gmail وOutlook مش
بيعرضوه)، وhttps في الإنتاج؛ لو اتحط بيحل محل العلامة المرسومة.

### 4. عنوان المُرسِل وتوثيق النطاق

- ابعت من نطاق تملكه، والأفضل نطاق فرعي مخصّص للغرض ده (مثلًا `hr.yourcompany.com`) علشان سمعته تبقى منفصلة عن بريد
  الموظفين نفسه.
- وثّق النطاق ده في لوحة المزوّد. نطاقات البريد المجانية (gmail.com وoutlook.com …) ماتنفعش تكون
  `MAIL_FROM_ADDRESS`، لأن السيرفرات التانية هترفضها أو تحطها في الـ spam.
- `MAIL_REPLY_TO` (اختياري) هو المصدر الوحيد للـ Reply-To header؛ مفيش قيمة ليه في الكود ولا الـ seeds ولا الأمثلة.
  استخدم صندوق مشترك حد بيقرأه، و**مش عنوان شخصي أبدًا**، لأن أي مستلم يقدر يشوفه في الـ headers. لو فاضي مفيش
  Reply-To.
- آخر الرسالة بيمشي معاه: من غيره بيقول _"من فضلك لا ترد عليها"_، ومعاه بيقول _"يمكنك الرد عليها إذا احتجت إلى مساعدة"_.
- `MAIL_SUPPORT_ADDRESS` (اختياري) هو عنوان المساعدة اللي بيظهر في آخر الرسالة: _"للمساعدة راسلنا على …"_. استخدم
  صندوق مشترك زي `hr-support@`. من غيره آخر الرسالة مش هيبقى فيه سطر المساعدة.

### 5. سجلات SPF وDKIM وDMARC

ضيف السجلات اللي المزوّد بيديهالك في الـ DNS، واستنى لحد ما اللوحة تقول إنها اتوثّقت.

| السجل     | النوع        | الغرض                                             | مثال (القيم الحقيقية من المزوّد)                                        |
| --------- | ------------ | ------------------------------------------------- | ---------------------------------------------------------------------- |
| **SPF**   | TXT          | السيرفرات المسموح لها تبعت باسم النطاق            | `hr.yourcompany.com TXT "v=spf1 include:<provider-spf> ~all"`          |
| **DKIM**  | TXT أو CNAME | توقيع كل رسالة علشان محدش يعدّلها                  | `<selector>._domainkey.hr.yourcompany.com CNAME <provider-target>`     |
| **DMARC** | TXT          | المستقبِل يعمل إيه لو SPF/DKIM فشلوا، ومعاه تقارير | `_dmarc.hr.yourcompany.com TXT "v=DMARC1; p=none; rua=mailto:dmarc@…"` |

- النطاق ليه سجل SPF **واحد** بس؛ ادمج الـ `include:` بدل ما تضيف سجل تاني.
- ابدأ DMARC بـ `p=none`، اقرأ التقارير كام أسبوع، وبعدين انقل لـ `p=quarantine` وبعدها `p=reject`.
- مزوّدين كتير بيطلبوا نطاق فرعي لـ **Return-Path / MAIL FROM**؛ ضيفه علشان SPF يبقى متوافق مع نطاقك.

### 6. اختبار الوصول

1. شغّل الـ API مرة بالإعدادات الجديدة؛ السجل هيقول `Account mail is ready (smtp at <host>)` أو هيذكر المشكلة.
2. ابعت رسالة اختبار لصندوق بريد بتاعك:

   ```bash
   pnpm mail:send-test you@yourcompany.com
   ```

   الأمر بيعرض الوضع واسم السيرفر والمُرسِل والمستلم، ومش بيبعت (رسالة بكل لغة) غير لما تكتب `y`. ومن غير terminal
   (CI أو pipe) مش بيبعت حاجة.

3. في الرسالة اللي وصلت افتح "show original" واتأكد من `SPF: PASS` و`DKIM: PASS` و`DMARC: PASS`، وإن اللوجو بيظهر (حتى والصور مقفولة)،
   والعربي من اليمين للشمال، والنسخة النصية مقروءة.
4. جرّب على الأقل Gmail وOutlook، على الويب والموبايل، في الوضع الفاتح والداكن.
5. تابع لوحة المزوّد للرسائل المرتدة والشكاوى في الأيام الأولى.

محليًا: `pnpm mail:preview` بيكتب الـ 20 نوع باللغتين في `apps/api/mail-preview/` من غير إرسال، و`pnpm mail:test`
بيفحص الطابور (queue) وسيرفر البريد والـ API الشغّال.

### 7. لما الإرسال يفشل

- كل رسالة بتتعاد 5 مرات بـ exponential backoff (5 ث، 10 ث، 20 ث، 40 ث). الفشل بيتسجّل بنوع الرسالة ورقم (id)، من غير
  العنوان أو الرمز أو المحتوى؛ والعناوين اللي جوّه أخطاء السيرفر بتتبدّل بـ `[address]`.
- في رموز التحقق، الشاشة بتسأل هل البريد اتبعت. لو فشل بتقول _"تعذّر إرسال البريد الذي يحتوي على الرمز"_ والشخص يقدر
  يطلب رمز جديد.

### 8. تغيير بيانات الدخول (rotation)

1. اعمل SMTP credential **جديد** في لوحة المزوّد (وسيب القديم مؤقتًا).
2. حط `SMTP_URL` الجديد في `.env` على السيرفر (أو مخزن الأسرار) وأعد تشغيل الـ API.
3. راجع سجل التشغيل وابعت لنفسك `pnpm mail:send-test`.
4. امسح الـ credential القديم من اللوحة.

غيّرها مرة في السنة على الأقل، وكل ما حد عنده صلاحية يسيب الشغل، وفورًا لو الرابط اتكشف في أي وقت.

### 9. اللغة ورسائل الأمان

- **اللغة:** كل رسالة عن الحساب، ومعاها الرموز، بلغة الشخص المحفوظة في ملفه. الدعوة بلغة المدعو اللي اتحددت وقت
  إضافته واتحفظت مع حسابه. ولو مفيش لغة محفوظة بنستخدم لغة الشركة الافتراضية. رمز التسجيل بس، قبل ما يكون فيه حساب،
  بلغة الشاشة. الرسائل العربية من اليمين للشمال.
- **تسجيل دخول جديد:** بتتبعت مع كل جلسة جديدة، حتى من متصفح معروف. الاستثناء الوحيد الجلسة اللي بتيجي مع إنشاء حساب
  الشركة، لأن رسالة الترحيب بتقوم بالدور ده.
- **تغيير الدور:** بتتبعت للشخص لما دوره يتغير، ومنها لما يبقى مدير شركة أو يبطل يكون. اللي لسه ماقبلش الدعوة مابيوصلوش.
- **شركة أخرى حاولت تضيفك:** لما مدير يضيف عنوان له حساب في شركة تانية. الرسالة مابتذكرش اسم أي شركة، وبحد أقصى 3 في اليوم
  للشخص الواحد.
- **نقل ملكية الشركة:** رسالة للمالك الجديد ورسالة للمالك السابق.
- **تغيير البريد:** بتروح للعنوان القديم. الموظف بنقوله يتواصل مع مدير الشركة، والمدير بنقوله يعيد تعيين كلمة المرور.
- **إيقاف الحساب أو تفعيله: مفيش رسالة، وده مقصود.** إبلاغ الشخص مسؤولية الشركة، وصفحة الدخول بتوضح إن الحساب موقوف
  للي معاه كلمة المرور الصحيحة.
