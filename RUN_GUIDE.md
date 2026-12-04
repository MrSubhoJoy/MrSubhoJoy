# How to RUN "AVS Employee Attendance" (चलाने का तरीका)

इस सिस्टम के दो हिस्से हैं — **Google Sheet (database)** और **AppSheet (mobile app)**.
Sheet अभी live है, AppSheet app आपको अपने AppSheet account से बनाना होगा (नीचे exact clicks दिए हैं).

---

## 0. सबसे पहले — Sheet खोलें (ये already "running" है)

🔗 https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit

क्या दिखना चाहिए: नीचे 9 tabs — `Employees · Attendance · BikeReading · LeaveRequests · Holidays · Districts · Admins · Settings · AppSheet_Setup`.

अगर 9 tabs दिख रहे हैं → **Step 1 चल रहा है ✅**. अब Step 1 पर नीचे जाएँ.

---

## 1. AppSheet app बनाएँ (5–10 मिनट)

> AppSheet app कोई API से नहीं बनता — ये आपके Google account से browser में बनता है. नीचे exact click-path है.

1. Browser में खोलें **https://www.appsheet.com** → **Sign in with Google** → वही account: **mrsubhojoy@gmail.com** (यही Main Admin है).
2. **Create** → **App** → **Start with existing data**.
3. App name: `AVS Employee Attendance` → Category: **Custom** (या `Other`).
4. **Choose your data** → Google Sheets → वो spreadsheet चुनें जिसका नाम `AVS Employee Attendance` है.
   *(न दिखे तो "Browse / Add more" से Drive में search करें — permission माँगे तो Allow कर दें.)*
5. **Create app** दबाएँ. AppSheet 9 tables खुद पढ़ लेगा.
6. बाएँ **Data → Tables** खोलकर check करें — 9 rows दिखनी चाहिए, हर row पर **Regenerate Structure** दबाएँ (एक-एक करके), ताकि नए column types सही पकड़े जाएँ.

बस — इतने में app **preview में चलना शुरू** हो जाएगा (browser में mobile-shape preview).

### Preview कैसे चलाएँ
- ऊपर दाईं तरफ **Preview / Play** icon → mobile preview खुलेगा.
- Phone पर ले जाना है: **Manage → Deploy → Install link / Shortcut** → वो link phone में खोलें → "Add to Home Screen". (Publish करने पर ही स्थायी install link मिलता है; prototyping free है.)

---

## 2. चलने के बाद — 3 test (यही verify है)

| Test | कैसे | सही नतीजा |
|---|---|---|
| **Attendance** | App → *Mark Attendance* → Employee `AVS_JH_001` → Present → Save | Attendance tab में 1 row, `MarkedByEmail` = आपका email, `EntryTimestamp` भरा हुआ |
| **Duplicate guard** | वही employee, वही आज की date, दोबारा Save करें | App रोके — "duplicate" error (यही formula 2.7 का काम है) |
| **Bike flow** | *Bike Log* → `AVS_JH_001` (HasCompanyBike = Yes) → Morning reading `4520.50` + photo → Save → फिर वही row edit करके Evening `4538.20` | `TotalDistance` अपने आप **17.70** हो जाए |

फिर `AVS_JH_002` (HasCompanyBike = No) से Bike Log खोलें — dropdown में नहीं आना चाहिए. अगर आता है → Valid If वाला fix (guide 2.8 #5) लगाना बाकी है.

---

## 3. अगर AppSheet license नहीं है (free में चलाना)

- **Prototyping free है** — app बनाना, preview, 1–3 users तक test करना बिना पैसे के हो जाता है. Publish/scale पर plan लगता है (AppSheet Core, Workspace के साथ आता है).
- License नहीं लेना चाहते तो **Apps Script web app** से यही सिस्टम बन सकता है — Google Form जैसा mobile page, GPS timestamp, photo upload, WhatsApp link, बिलकुल free. बोलिए तो मैं वो version इसी sheet के ऊपर बना दूँ (code repo में आ जाएगा).

---

## 4. रोज़ का चलन (rollout)

1. **Subah 9:00** — rider: *Bike Log* form → Morning meter + GPS Map Camera photo + route → Save.
2. **दिन में** — admin: *Mark Attendance* (या app entry).
3. **शाम 6:00** — rider: *Ride Not Closed* slice → row edit → Evening meter + photo → Save → TotalDistance बन जाता है → **Share WhatsApp** बटन से report group में.
4. **रात** — admin: *Admin Dashboard* → Present Today / Absent Today / District chart.
5. Go-live से पहले 3 sample employees (AVS_JH_001–003) हटा दें और असली 40 rows डालें.

---

## 5. कुछ अटके तो

| दिक्कत | वजह / हल |
|---|---|
| Sheet AppSheet में नहीं दिख रही | AppSheet को Drive permission दें; या Sheet को "Anyone with link – Viewer" न रखें, owner account से login हो |
| Table का नाम `_ComputedKey` जैसा दिखे | Data → Tables → उस table पर **Regenerate Structure** |
| `DistrictName` column नहीं दिख रहा | वो **virtual column** है — AppSheet में ही बनता है, sheet में नहीं. Attendance → Add Virtual Column → `[EmployeeID].[District].[DistrictName]` |
| `TotalDistance` 0 रहता है | Evening reading भरने के बाद row **Save** करें — app formula update पर चलता है |
| WhatsApp में line break नहीं आ रहा | guide 2.8 #1 का `SUBSTITUTE(...,"%7C","%0A")` वाला expression लगाएँ (सीधा `"\n"` काम नहीं करता) |
| हर चीज़ एक साथ चाहिए | `AppSheet_Setup` tab खोलें — 48 numbered steps, हर column/formula/action वहीं है |

पूरा build guide repo में: `AVS_Employee_Attendance_AppSheet_Setup.md`
