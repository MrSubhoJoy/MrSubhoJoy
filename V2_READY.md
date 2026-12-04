# v2.1 — "Ready to use" (Web app, phone par 4-digit PIN)

> v2.0 tak app **chalta** tha, lekin roz use karne me 4 dikkat thi. Ye version wahi theek karta hai.

## 1. Kya badla (v2.0 ➜ v2.1)

| # | Pehle (v2.0) | Ab (v2.1) |
|---|---|---|
| 1 | Employee ko **admin ka PIN** daalna padta tha (1111 se login hi nahi hota tha) | **Sirf apna PIN** — 1111 / 2222 / 3333 / 4444. Naam chunne ki zarurat nahi. |
| 2 | Phone par chhota keyboard, PIN type karna mushkil | **Bada keypad** — 3×3 buttons, C aur ⌫ |
| 3 | Page khulte hi 6-8 second blank | Login screen **turant** (data login ke baad load) |
| 4 | Employee apna mahina **dekh nahi sakta tha** | **📅 Mera tab** — din-wise Present/Absent/Leave, mahine ka KM, bike meter, Sunday + holiday |
| 5 | PIN badalne ke liye sheet kholni padti thi | **🔑 Mera PIN** — employee khud badal sakta hai |
| 6 | Selfie/GPS sirf browser me check hota tha | **Server bhi check karta hai** (bypass nahi ho sakta) |
| 7 | Admin purani date ki entry nahi kar sakta tha | Attendance me **Date** field (sirf admin) |
| 8 | 6 tab ek line me — phone par kate hue | Tabs **scroll** hote hain + icons (📸 🏍️ 📋 📅 🏖️) |
| 9 | Holidays tab me sirf 1 row | 5 holidays + har **Sunday** auto-holiday |
| 10 | Error `Exception: ...` dikhta tha | Saaf Hinglish message |

## 2. Login (yaad rakho)

| Kaun | PIN | Kya dikhega |
|---|---|---|
| **Admin** (aap) | **1234** | 8 tab: Attendance, Bike Log, Aaj, Mera, Dashboard, Approve, Leaves |
| AVS_JH_001 Ramesh | 1111 | 5 tab: Attendance, Bike Log, Aaj, Mera, Leave |
| AVS_JH_002 Sunita | 2222 | wahi |
| AVS_JH_003 Imran | 3333 | wahi |
| AVS_JH_004 Om | 4444 | wahi |

- Session **6 ghante** — ek baar login, poora din.
- **Do logon ka PIN same?** Login screen par *"Naam se login karo"* dabao → naam chuno + PIN.
- PIN bhool gaya → sheet `Employees` column **M** (AppPIN) me naya likh do. Admin ka PIN = `Admins` column **G**.

## 3. Upgrade kaise kare (3 minute, URL same rahega)

1. Sheet kholo → **Extensions → Apps Script**
2. Purana code: **Ctrl+A → Delete**
3. Drive se `AVS_App_v2.1_ReadyToUse.txt` kholo → **Ctrl+A → Ctrl+C** → Apps Script me **Ctrl+V**
4. **Ctrl+S**
5. **Deploy → Manage deployments → ✏️ (pencil) → Version: New version → Deploy**
6. Phone par purana bookmark/icon kholo → **pull-to-refresh**. Header me `v2.1` dikhna chahiye.

> Pehli baar deploy kar rahe ho? `Deploy → New deployment → ⚙ → Web app → Execute as: Me, Who has access: Anyone → Deploy → Authorize → Advanced → Go to project (unsafe) → Allow`.

## 4. Roz ka use (employee, 30 second)

1. Icon kholo → **PIN** → LOGIN
2. **📸 Attendance** tab → Status = Present → 📷 **selfie lo** → 📍 **Meri location lo** → **SAVE ATTENDANCE**
3. Bike rider? **🏍️ Bike Log** → morning meter + photo + (fuel) → SAVE MORNING. Shaam ko **Night Closing** → evening meter → SAVE (KM khud nikal jayega)
4. Mahina dekhna ho → **📅 Mera**

## 5. Test plan (5 minute, admin PIN 1234)

| # | Step | Pass ka matlab |
|---|---|---|
| 1 | 1234 → LOGIN | 🛡️ SHUBH BIJAY BAURI (Admin), 8 tab |
| 2 | 📊 Dashboard | December ke numbers + district bars |
| 3 | ✅ Approve | Ramesh ka bike log dikhe, ✓ dabao → sheet `BikeReading` me `Verified` |
| 4 | Logout → **4444** (Om) | 5 tab, admin tab **nahi**, Attendance me naam **locked** |
| 5 | 📅 Mera | Om ka December: din-wise list, KM 0.0 |
| 6 | 🏖️ Leave → Sick Leave → dates → BHEJO | "Request bhej di" |
| 7 | Logout → 1234 → 🏖️ Leaves | Om ki request Pending → ✓ → sheet `LeaveRequests` = Approved |
| 8 | 🔑 Mera PIN (Om se) | purana 4444, naya 5555 → "PIN badal gaya" → naye PIN se login |

## 6. Dhyan rakho (honest)

- **PIN plain text** hai sheet me (`Employees!M`, `Admins!G`). Attendance ke liye theek hai, bank jaisi security nahi. Sheet ka access sirf admin ke paas rakho.
- **URL jiske paas hai wo app khol sakta hai**, lekin bina PIN ke kuch dekh ya likh nahi sakta.
- **Session 6 ghante** + `localStorage` — shared phone par kaam ke baad **Logout** dabao.
- Sheet me manually row delete karo to formula wale columns dobara check kar lena.
- **Offline nahi chalta** — photo upload ke liye internet chahiye.

## 7. Agla (Phase C, jab bolo)

Geofence (site se X meter door ho to rok), monthly PDF/Excel auto-email, photo gallery, multi-admin, WhatsApp auto-send.
