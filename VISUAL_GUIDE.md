<div align="center">

# AVS Employee Attendance — Visual Guide (चित्रों के साथ)

**नीचे 5 तस्वीरें हैं — क्रम से देखें। हर तस्वीर में लाल गोले (① ② ③) बताते हैं कहाँ click करना है।**

[![STEP 1 — Create app](visual-guide/01_create_app.png)](visual-guide/01_create_app.png)

</div>

---

## 🟦 तस्वीर 1 — App बनाना (STEP 1)

`appsheet.com` → sign in (mrsubhojoy@gmail.com) → **+ Create** → **App** → **Start with existing data**

| # | कहाँ | क्या |
|---|---|---|
| ① | ऊपर बाएँ | **+ Create** बटन |
| ② | बीच में | **Apps** tab (Databases नहीं) |
| — | Dialog | App name = `AVS Employee Attendance`, Category = Custom |
| — | Dialog | **Google Sheets** चुनें → फिर file picker में `AVS Employee Attendance` spreadsheet चुनें |
| — | Dialog | **Choose your data** → **Create app** (20–30 सेकंड) |

> ⚠️ AppSheet पहली बार Drive permission माँगेगा — **Allow** कर दें, वरना sheet list में नहीं दिखेगी।

---

## 🟦 तस्वीर 2 — Editor में Data → Tables (STEP 2)

[![STEP 2 — Data tables](visual-guide/02_editor_data_tables.png)](visual-guide/02_editor_data_tables.png)

| # | कहाँ | क्या |
|---|---|---|
| ① | बाएँ rail | **database icon** = Data tab |
| ② | बाएँ panel | table list — आपकी 9 tables |
| ③ | ऊपर दाएँ | **refresh icon** = *Regenerate Structure* (हर table पर एक बार) |
| ④ | column row | **KEY** checkbox — हर table में सिर्फ़ एक |
| ⑤ | column row | **TYPE** dropdown — Text/Date/Ref/Enum/Image/LatLong |

नीचे वाली table में हर tab का setup लिखा है — `Admins`, `Settings`, `AppSheet_Setup` को **READ_ONLY** रखना है (वो app में edit नहीं होंगी)।

---

## 🟦 तस्वीर 3 — एक column की setting (STEP 2b)

[![STEP 2b — Column settings](visual-guide/03_column_settings.png)](visual-guide/03_column_settings.png)

| # | कहाँ | क्या |
|---|---|---|
| ① | column row | **TYPE** — Decimal / Date / Image / Enum |
| ② | column row | **KEY** checkbox |
| ③ | column row | **FORMULA box (=)** — यहीं *App formula* और *Initial value* |
| ④ | column row | **SHOW? / EDITABLE? / REQUIRE?** — field छिपाना, lock करना, ज़रूरी बनाना |

नीचे `Attendance` table की 9 columns की exact setting दी है — बस वही copy करनी है।
**Virtual column** (`DistrictName`) table header के **+** से बनता है, sheet में नहीं।

---

## 🟦 तस्वीर 4 — App ऐसा दिखेगा (3 screen)

[![App screens](visual-guide/04_app_screens.png)](visual-guide/04_app_screens.png)

यही तीन screen आपके users चलाएँगे:

1. **Mark Attendance** — सुबह: तारीख़, employee, status, meter reading, GPS photo → Save
2. **Bike Log** — सुबह: bike no, morning meter + GPS photo, route → Save (evening खाली छोड़ें)
3. **Night Closing** — शाम: वही row खोलें → Evening meter + photo → **TotalDistance auto (17.70 KM)** → **Share on WhatsApp**

> इसीलिए `Ride Not Closed` slice बनाया है — शाम को rider को सिर्फ़ 2 field भरने पड़ते हैं।

---

## 🟦 तस्वीर 5 — Admin Dashboard + WhatsApp report

[![Dashboard + WhatsApp](visual-guide/05_dashboard_whatsapp.png)](visual-guide/05_dashboard_whatsapp.png)

- **Dashboard** = 4 panel: Attendance History + Present Today + Absent Today + District chart
- **WhatsApp** = action *External: go to a website* → `https://wa.me/?text=<ENCODEURL(message)>`

⚠️ दो सच्चाइयाँ:
1. **Photo WhatsApp में अपने आप नहीं जाती** — photo का link अलग action से भेजना पड़ता है।
2. `wa.me/?text=` से **share picker** खुलता है — user group चुनता है। किसी भी official API से group में automatic post नहीं हो सकता (spam protection)।

---

## ✅ अब क्या करें (5 मिनट का काम)

1. तस्वीर 1 देखकर app बनाएँ → 2. तस्वीर 2 से tables जाँचें (Regenerate Structure) → 3. तस्वीर 3 से columns set करें → 4. तस्वीर 4 जैसा form मिले तो **test** करें: `AVS_JH_001` morning `4520.50`, evening `4538.20` → **17.70 KM** आना चाहिए।

अटकें तो screenshot भेज दें — मैं उसी screen पर बता दूँगा कि कौन-सा button दबाना है।

📘 पूरा 48-step config: [`AppSheet_Setup` tab](https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit) · 📄 [`AVS_Employee_Attendance_AppSheet_Setup.md`](AVS_Employee_Attendance_AppSheet_Setup.md) · 🏃 [`RUN_GUIDE.md`](RUN_GUIDE.md)
