# 🚀 SIRF 3 KAAM (baaki sab bhool jao)

> Screenshot: [`visual-guide/00_start_here.png`](visual-guide/00_start_here.png)

---

## 😌 Pehle ye samajh lo

Aapko **poora system** ek saath nahi seekhna. Sirf **ek kaam** karna hai:

> **Sheet me roz data bharna.** Baaki (report, chart, WhatsApp) apne aap ban jayega.

Do raste hain. **Koi ek chuno:**

| | Rasta A — AppSheet | Rasta B — Free web app |
|---|---|---|
| Kya chahiye | AppSheet account (Gmail se free prototyping) | Sirf sheet + 5 min copy-paste |
| Kaisa dikhega | Mobile app jaisa | Browser me mobile page |
| Kharcha | Publish karne par paid plan | **0 rupaye, hamesha** |
| Setup time | 30–60 min (maine 48 step diye hain) | **5 min** |
| Mushkil | Thodi technical | Sirf 3 click |

👉 **Ulajhan ho rahi hai to Rasta B chuno.** Neeche sirf wahi hai.

---

# ✅ RASTA B — Free web app (5 minute)

## Step 1 — Sheet kholo
https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit

Neeche 9 tabs dikhne chahiye. Agar dikh rahe hain → **kaam ho gaya, aage badho.**

## Step 2 — Code paste karo (3 click)
1. Sheet me upar menu: **Extensions** → **Apps Script** (naya tab khulega)
2. Wahan pehle se `Code.gs` likha hoga — **sab select karke delete** karo
3. Is repo ki file [`apps-script/Code.gs`](apps-script/Code.gs) ka poora content copy karke **paste** karo
4. Left side **+** → **HTML** → naam do `Index` → us file
   [`apps-script/Index.html`](apps-script/Index.html) ka content paste karo
5. 💾 Save (Ctrl+S)

## Step 3 — Deploy (3 click)
1. Upar right: **Deploy** → **New deployment**
2. gear ⚙️ → **Web app**
3. **Execute as** = *Me* · **Who has access** = *Anyone with Google account* (ya *Anyone*)
4. **Deploy** → permission maange to **Authorize** → apna Gmail → *Advanced* → *Go to project (unsafe)* → **Allow**
5. Jo **Web app URL** mile — usko phone me kholo → **Add to Home Screen**

**Bas. App chal raha hai.** 🎉

---

## Ab roz kya karna hai (30 second)

**Subah (rider):**
`Bike Log` tab → rider chuno → morning meter likho → photo lo → SAVE MORNING

**Subah (admin):**
`Attendance` tab → employee chuno → Present → SAVE

**Shaam (rider):**
`Bike Log` tab → *Shaam - Night Closing* → evening meter likho → SAVE
→ **Total 17.70 KM apne aap** aa jayega

**Kabhi bhi:**
`Aaj ka Report` tab → poora din ka summary → **SHARE ON WHATSAPP**

---

## Kya-kya khud kaam karta hai

- ✅ Duplicate attendance **rok deta hai** (ek employee ek din me ek hi baar)
- ✅ Total distance **khud calculate** (evening − morning, 2 decimal)
- ✅ Evening reading morning se chhoti **nahi** ho sakti
- ✅ `AttendanceID`, `MarkedByEmail`, `EntryTimestamp`, `TotalDistance` — sab **auto**
- ✅ Photo Drive me `AVS Attendance Photos` folder me jati hai, URL sheet me aa jata hai
- ✅ Sheet me data waisa hi rehta hai — AppSheet wale format se **same**, dono saath chal sakte hain

---

## Kuch atke to

| Dikh raha hai | Karna hai |
|---|---|
| `Script ko spreadsheet se bind karein` | Apps Script **sheet ke andar se** khola hai? (Extensions menu) |
| `Tab nahi mila: Employees` | Tab ka naam bilkul same hona chahiye (capital E, koi space nahi) |
| `Authorization required` | Deploy → Authorize → Advanced → *Go to project (unsafe)* → Allow |
| Blank page | Deploy → *Who has access* = **Anyone** karo, phir naya URL kholo |
| Photo upload nahi hua | Photo 2 MB se chhoti rakho (app khud shrink karta hai) |
| Sab kuch phir se | Deploy → **Manage deployments** → pencil ✏️ → *Version: New version* → Deploy |

---

# 🅰️ RASTA A — AppSheet (baad me, agar zarurat pade)

Poora 48-step guide pehle se ready hai:
[`AVS_Employee_Attendance_AppSheet_Setup.md`](AVS_Employee_Attendance_AppSheet_Setup.md) · pictures: [`VISUAL_GUIDE.md`](VISUAL_GUIDE.md)

**Abhi isko mat kholo.** Pehle Rasta B chala lo — data aana shuru ho jaye — phir AppSheet wala version baad me bana lena. Data same sheet me hi rahega.

---

## Ek line me

**Sheet kholo → Extensions → Apps Script → 2 file paste → Deploy → phone me kholo. Ho gaya.**
