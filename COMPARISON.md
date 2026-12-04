# AppSheet spec vs jo abhi bana hai — sach-sach

> Aapne poocha: "isme aur jo code ready hua, dono me kya kam hai?"
> Ye poora, honest hisaab hai. Kuch bhi chhupaya nahi.

---

## 1. Ek line ka jawab

| | Status |
|---|---|
| **Google Sheet (9 tabs)** | ✅ **100% ready** — aapke spec ke hisaab se exact |
| **AppSheet app (spec ka hissa 2 & 3)** | ❌ **0% configured** — main ise bana hi nahi sakta (neeche wajah) |
| **Apps Script web app (jo chalta hai)** | ⚠️ **~65%** — core kaam karta hai, 6 cheezein missing |

---

## 2. Sheet — sab ready hai ✅

9 tabs, exact headers, dropdowns (Employees 7, Attendance 6, BikeReading 1, LeaveRequests 2), Admins me aapki entry, 5 districts, 5 holidays, Settings 19 keys, AppSheet_Setup me 48 steps.

**Sirf 2 chhoti cheezein:**
- `LeaveType` dropdown me 5 option daale (`Casual/Sick/Earned/Comp Off/Unpaid`) — spec me "Enum" likha tha, option nahi
- `Employees` me sirf 4 rows hain — 40 aapko bharni hain

---

## 3. AppSheet wala hissa — main kyun nahi bana sakta ❌

| Spec ka kaam | Ho sakta hai? | Kyun |
|---|---|---|
| Tables connect, Ref, Valid If, App formula | ❌ | AppSheet me **koi public API nahi** hai app banane/config karne ka — sirf browser UI |
| Slices, Views, Dashboard | ❌ | wahi wajah |
| Format rules, action buttons | ❌ | wahi wajah |
| WhatsApp action attach | ❌ | wahi wajah |

Isliye maine aapko **48-step AppSheet_Setup tab** + **3 annotated screenshot guide** diya — wo "recipe" hai. Khana aapko AppSheet ke UI me banana padega (30–60 min).

**AppSheet me 6 galtiyan hain** jo maine guide me fix ki hain:
`\n` URL-encode nahi hota · `EveningGPS` ka `Initial value HERE()` night closing par kabhi nahi chalta · bike-rider filter missing · evening < morning guard missing · AppSheet me `REGEXMATCH` nahi hota · duplicate guard numeric key par fail hota hai.

---

## 4. Jo code chalta hai — 65% — kya-kya missing ⚠️

### ✅ Jo hai (spec se match)
Attendance (6 status), selfie, GPS lat/long/accuracy/address, photo, note, duplicate guard, morning/evening meter, **TotalDistance auto**, BikeReading morning + night closing, WhatsApp share, today's report, **+ cheezein jo spec me nahi thi**: readable address, EXIF geotag, Google Maps link, photo thumbnail.

### ❌ Jo missing hai

| # | Spec ka hissa | Status abhi | Priority |
|---|---|---|---|
| 1 | **LeaveRequests** (apply/approve) | sheet ready, koi UI nahi | 🔴 high |
| 2 | **Holidays** app me dikhana | sheet me data, UI nahi | 🟡 medium |
| 3 | **Admin Dashboard + District chart** | nahi hai (sirf list) | 🔴 high |
| 4 | **FuelAmount** | column hai, form me field nahi | 🟢 low |
| 5 | **Notes** | column hai, UI nahi | 🟢 low |
| 6 | **EntryMode** = Admin Manual / App Entry / Correction | hamesha `App Entry` hard-coded | 🟡 medium |
| 7 | **ApprovalStatus** (Pending → Verified → Rejected) | hamesha `Pending`, verify karne ka koi tareeka nahi | 🔴 high |
| 8 | **Districts** dropdown | app me **text box** hai, `DST_001` likhna padta hai | 🔴 high (galti hoti hai) |
| 9 | **Role-based login** — har employee apna data | koi login nahi, sab ek hi page | 🟡 medium |
| 10 | **"Kaun mark kar raha hai"** | `getActiveUser()` `Anyone` access par **khaali** aa sakta hai → email owner ke naam par save ho jayega | 🔴 high (data integrity) |

**#10 sabse gambhir hai.** `Anyone` access me Google pehchaan nahi deta. Matlab: *Sunita ne apni attendance lagayi* — sheet me `MarkedByEmail` **aapka** email aa sakta hai.

---

## 5. AppSheet vs ye code — sahi comparison

| Cheez | AppSheet | Abhi wala code |
|---|---|---|
| Kharcha | publish par **per-user paid** plan | **₹0** |
| Setup | 30–60 min, 48 steps, browser UI | 15 min, 1 file paste |
| Native app feel | ✅ | link / home-screen shortcut |
| **Offline** (network nahi) | ✅ strong | ❌ (dubara chala nahi jab tak net na ho) |
| Admin ko row edit/delete | ✅ built-in table | ❌ (sheet me karna padega) |
| Roles / per-user data | ✅ security filters | ❌ (banana padega) |
| Dashboard chart | ✅ drag-drop | ❌ (banana padega) |
| **Selfie + GPS + address** | ⚠️ HERE() hacks, `EveningGPS` bug | ✅ behtar |
| **WhatsApp report** | ⚠️ `\n` broken | ✅ chalta hai + map link |
| Photo **EXIF me location** | ❌ nahi hota | ✅ hota hai |
| Naya feature jodna | aapko khud UI me | mujhe bol do, code de dunga |

---

## 6. Meri saaf salah

**Agar team 5–40 log, roz 2 entry, budget nahi** → **ye wala code complete karwao**. #10, #8, #7, #3, #1 karwao (lagbhag 1 baithak ka kaam). AppSheet ka kharcha nahi lagega.

**Agar admin ko bahut edit/delete karna hai, ya network nahi rehta, ya 20+ log ek saath use karenge** → **AppSheet hi karo**, mera 48-step guide + screenshot follow karke. Sheet dono me same rahegi.

**Dono saath bhi chal sakte hain** — sheet ek hi hai, code usme likhta hai, AppSheet bhi usme likh sakta hai. Ek saath mat chalao (duplicate guard confuse hoga), par bad me switch kar sakte ho.

---

## 7. Aage ka plan — bolo, main bana deta hoon

**Phase A — surakshit karo (sabse pehle)**
1. `#10` **Employee PIN login** — har employee 4-digit PIN daale, `MarkedByEmail` sach me usi ka aaye
2. `#8` **District dropdown** — text ki jagah list
3. `#7` **Approval flow** — admin Pending → Verified/Rejected kar sake

**Phase B — poora karo**
4. `#3` **Dashboard** — present/absent/leave count + district chart
5. `#1` **LeaveRequests** — apply + approve
6. `#6` EntryMode · `#4` Fuel · `#5` Notes · `#2` Holidays

**Phase C — AppSheet (optional)**
7. 48-step guide se native app; sheet same

---

## 8. Technical note (AppSheet ka apna bug, spec me hai)

Spec Step 3.5 me likha hai: *"share ... directly to the WhatsApp group"* aur *"attach these actions to **Form Saved**"*.

- `wa.me/?text=` **group choose karne ka picker** kholta hai — seedha group me post kisi bhi official API se nahi hota.
- **Form Saved** par action chalega to report **do baar** jayegi (subah morning, shaam evening). Isliye morning par sirf **Pending** bhejo, poora report shaam me (`ISNOTBLANK([EveningMeterReading])`).
