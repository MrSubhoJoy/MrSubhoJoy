# 🚀 SIRF 3 KAAM — 5 minute

> Screenshot: [`visual-guide/00_start_here.png`](visual-guide/00_start_here.png)

**Naya update: ab sirf EK file paste karni hai** (`Code.gs` + `Index.html` — dono ek me mila diye).

---

## v2.1 ready-to-use

- One-file code: Drive `AVS_App_v2.1_ReadyToUse.txt`
- Login: admin 1234, employees 1111/2222/3333/4444 (PATTERN: `Employees!M`, `Admins!G`)
- Naya: PIN keypad login, 📅 Mera Mahina, 🔑 self-service PIN, admin Date field, server-side selfie+GPS check
- Poora detail: `V2_READY.md`

## ❓ "Code.gs ka content mitao" kahan?

**`Code.gs` aapke computer me nahi hai — wo Apps Script ke ANDAR hota hai.**

Jab aap sheet ke menu se **Extensions → Apps Script** kholte ho, to Google ek naya tab kholta hai jisme pehle se ye likha hota hai:

```js
function myFunction() {

}
```

**Yahi hai "Code.gs".** Usko mitaana hai. Bas.

---

## 🖐️ Step 1 — Sheet kholo

https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit

## 🖐️ Step 2 — Apps Script kholo

Sheet ke **upar wale menu** me:

```
File   Edit   View   Insert   Format   Data   Tools   ✱ Extensions ✱   Help
                                                            ↑
                                                        yahan click
```

→ **Extensions** → **Apps Script**

Naya tab khulega. Left side me **`Code.gs`** likha dikhega (browser/file list me).

## 🖐️ Step 3 — Purana code mitao + naya paste karo

1. Apps Script ke beech wale bade white box me click karo (jahan `function myFunction()` likha hai)
2. **Ctrl + A** (Mac: **⌘ + A**) → sab select ho jayega
3. **Delete** dabao → box khaali ho jayega
4. Ab **code copy** karo. Do tareeke — jo chale wahi:

   **Tareeka A (sabse aasaan) — Google Drive:**
   👉 **https://drive.google.com/file/d/1orQvx8fgJ79fJI5ZWhmZ0t1ALnrb3Edr/view**
   → file khulegi (`AVS_App_OneFile_v1.1.txt`) → **Ctrl + A** → **Ctrl + C**

   **Tareeka B — GitHub:**
   👉 https://github.com/MrSubhoJoy/MrSubhoJoy/blob/arena/493f0a22-mrsubhojoy/apps-script/AVS_App_OneFile.gs
   → upar **"Copy raw file"** icon (⧉) dabao
5. Apps Script ke khaali box me **Ctrl + V** → paste
6. **Ctrl + S** (Save) — upar naam `Code.gs` hi rehne do

> ✅ Ek hi file hai. **Koi HTML file banane ki zarurat nahi** — UI usi file ke neeche `INDEX_HTML` me hai.

## 🖐️ Step 4 — Deploy (app public karo)

1. Upar **right** me: **Deploy** → **New deployment**
2. **gear ⚙️** icon → **Web app** chuno
3. **Execute as** = `Me`
4. **Who has access** = `Anyone`
5. **Deploy** dabao
6. **Authorize access** → apna Gmail chuno → *"Google hasn't verified this app"* → **Advanced** → **Go to project (unsafe)** → **Allow**
7. Ab **Web app URL** dikhega → **Copy** karo

## 🖐️ Step 5 — Phone me chalao

Wo URL phone ke Chrome me kholo → menu (3 dot) → **Add to Home screen** → icon ban jayega.

**Bas. App chal raha hai.** 🎉

---

---

## 🆕 Update v1.2 — Selfie + GPS location (aapki nayi demand)

Attendance ab **selfie + location** dono leta hai:

| Kya | Kaise |
|---|---|
| **Selfie** | Front camera khulta hai (`capture="user"`), photo save hoti hai |
| **Location** | Phone ka GPS — lat, long, accuracy (± meter) |
| **Address** | Lat-long se readable address (OpenStreetMap, free, koi API key nahi) |
| **Photo ke andar** | GPS photo ke **EXIF** me bhi likha jata hai — photo kholo to location dikhti hai |
| **Sheet me** | 4 naye column: `GPSLat`, `GPSLong`, `GPSAccuracy`, `GPSAddress` (Attendance!O:R) |
| **Report** | Location par tap → **Google Maps** me khul jata hai; WhatsApp message me bhi map link |
| **Bike log** | Morning + evening dono jagah location (MorningGPS / EveningGPS) |

Selfie aur location **zaroori** hain — dono ke bina Save nahi hoga. Address na mile to "17.52, 85.31" jaisa text chala jata hai (kaam rukta nahi).

**Code copy karo:** 👉 **https://drive.google.com/file/d/1b-jNvdS7CKwG8rXAQyB7NHJL2n2i0L-3/view** (ya [GitHub](apps-script/AVS_App_OneFile.gs))

**Lagane ke liye 3 step:** Ctrl+A → Delete → naya code paste → Ctrl+S → **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**

---

## 🔧 Update v1.1 — inhe ek baar kar lo (app ka code refresh)

Aapka data aa gaya hai (`AVS_JH_001` attendance + `BikeReading` 120.29 → 150.28 = **29.99 KM** ✅).
Bas 4 chhoti cheezein theek ki hain — inhe lene ke liye **same 3 step** dobara karo:

1. Sheet → **Extensions → Apps Script** → box me **Ctrl+A → Delete**
2. Naya code copy karo → **https://drive.google.com/file/d/1orQvx8fgJ79fJI5ZWhmZ0t1ALnrb3Edr/view** · ya [GitHub](apps-script/AVS_App_OneFile.gs) → **paste** → **Ctrl+S**
3. **Deploy → Manage deployments** → ✏️ pencil → **Version: New version** → **Deploy**
   *(URL same rahega, phone par kuch nahi badalna)*

Kya theek hua:

| Pehle | Ab |
|---|---|
| Bike dropdown me **sabhi** employees aate the | Sirf **HasCompanyBike = Yes** wale |
| `HasCompanyBike` me `Yes/No` aur `TRUE/FALSE` mix ho jata tha | Dono ek jaisa samjha jata hai |
| Sheet ke photo cell me **2 URL** chipke the | Chhoti **thumbnail** + poori photo ka link |
| HR (bina bike) bhi bike log bhar sakta tha | Server bhi **rok deta hai** |

---

## 📱 Ab roz ka kaam (30 second)

| Kab | Tab | Kya |
|---|---|---|
| Subah | **Bike Log** | rider → morning meter → photo → *SAVE MORNING* |
| Subah | **Attendance** | employee → Present → *SAVE* |
| Shaam | **Bike Log** → *Shaam - Night Closing* | evening meter → *SAVE* → **Total khud aa jayega** |
| Kabhi bhi | **Aaj ka Report** | summary → *SHARE ON WHATSAPP* |

---

## ⚠️ 3 galtiyan jo sab karte hain

| Galti | Sahi |
|---|---|
| HTML file alag banane ki koshish | **Zarurat nahi** — sab ek file me hai |
| Sheet ke bahar se `script.google.com` kholna | ✗ — **sheet ke andar** se Extensions → Apps Script kholo (warna "Tab nahi mila" error) |
| Deploy me access `Only myself` chhod dena | ✗ — **Anyone** karo, warna phone par login maangta rahega |

---

## 🆘 Atke to — sirf ye 4 line

| Screen par likha hai | Matlab | Karna hai |
|---|---|---|
| `Script ko spreadsheet se bind karein` | sheet ke bahar se khola | sheet ke andar se Extensions → Apps Script |
| `Tab nahi mila: Employees` | tab ka naam alag hai | tab ka naam exactly `Employees` |
| `Authorization required` | permission nahi di | Deploy → Authorize → Advanced → *Go to project (unsafe)* → Allow |
| Page blank | access galat | Deploy → Manage deployments → ✏️ → Access = **Anyone** → Deploy → naya URL |
| `SyntaxError: Unexpected identifier 'AVS_App_v1' line 512` | paste me ek adhoori line ghus gayi (pehle wala code ek bahut lambi line thi) | **v1.3** lagao (ab HTML chhote tukdon me hai, lambi line nahi). Ctrl+A → Delete → paste → Save |
| GitHub par **404** | code `main` branch par nahi, kaam ki branch par hai | upar diya **Drive link** use karo, ya GitHub me branch dropdown se `arena/493f0a22-mrsubhojoy` chuno |

---

## 🅰️ AppSheet wala raasta (baad me)

Poora 48-step guide ready hai — **abhi mat kholo**:
[`AVS_Employee_Attendance_AppSheet_Setup.md`](AVS_Employee_Attendance_AppSheet_Setup.md) · pictures: [`VISUAL_GUIDE.md`](VISUAL_GUIDE.md)

---

## Ek line me

**Sheet → Extensions → Apps Script → Ctrl+A → Delete → paste `AVS_App_OneFile.gs` → Save → Deploy → URL phone me kholo.**
