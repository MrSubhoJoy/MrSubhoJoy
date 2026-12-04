# v2.0 — Phase A + B poora ✅

**Kya naya hai:** PIN login, roles (admin/employee), Dashboard, Approvals, Leaves, Corrections, District dropdown, Fuel, Notes, EntryMode.

📥 **Naya code:** **https://drive.google.com/file/d/17iUG3GCH4uOnmJ7ocOT4u43ogCc3tvLI/view**
*(`AVS_App_v2.0_PhaseAB.txt` — 949 line, sabse lambi line 1136 char, copy-safe)*

---

## 🔑 Login PIN (pehle ye set karo)

Sheet me 3 jagah PIN hai — **abhi demo value hai, apne hisaab se badlo:**

| Kaun | Kidhar | Abhi PIN |
|---|---|---|
| **Admin (aap)** | `Admins` tab → column **G** `AppPIN` | **1234** |
| Ramesh (AVS_JH_001) | `Employees` tab → column **M** `AppPIN` | **1111** |
| Sunita (AVS_JH_002) | wahi | **2222** |
| Imran (AVS_JH_003) | wahi | **3333** |
| Om (AVS_JH_004) | wahi | **4444** |

> Hamare paas **Email** column bhi aa gaya (`Employees` L). Jo employee login karega, `MarkedByEmail` me **usi ka email** jayega — aapka nahi. (Ye #10 gap fix.)

---

## 🚀 Upgrade kaise karo (3 min)

1. Sheet → **Extensions → Apps Script** → **Ctrl+A → Delete**
2. Naya code paste karo → **Ctrl+S**
3. **Deploy → Manage deployments → ✏️ → Version: `New version` → Deploy**
   *(URL same rahega, phone par kuch nahi badalna — bas refresh)*

✅ **Check:** file ke end me `END OF FILE` line dikhni chahiye

---

## 📱 Ab app kaisa chalega

### Login screen
- **Admin** → Employee dropdown me `— Admin login —` chhodo → PIN `1234`
- **Employee** → apna naam chuno → apna PIN

Login **6 ghante** tak yaad rehta hai. Logout button upar hai.

### Employee ko kya dikhega
| Tab | Kaam |
|---|---|
| Attendance | sirf **apni** attendance (duplicate + doosre ki attendance block) |
| Bike Log | sirf **apna** log (sirf bike wale) |
| Aaj ka Report | aaj ka summary |
| **Meri Leave** | leave apply + apni leave list |

### Admin ko extra
| Tab | Kaam |
|---|---|
| 📊 **Dashboard** | Present / Absent / Leave / Half Day / **Total KM** / Pending verify + **District-wise chart** + aane wali holidays |
| ✅ **Approve** | bike log **Verified / Rejected** · attendance **status correction** (EntryMode = Correction ho jata hai) |
| 🏖️ **Leaves** | Pending / Sab / Approved / Rejected — ✓ Approve ya ✗ Reject |
| Attendance | kisi bhi employee ki attendance + **Entry Mode** chunne ka option |

---

## 🆕 Phase A — kya fix hua

| # | Gap | Ab |
|---|---|---|
| **10** | `MarkedByEmail` galat aa sakta tha | **PIN login** → session me employee ka email/naam |
| **10** | koi bhi kisi ki attendance laga sakta tha | server bhi rokta hai: *"Aap sirf apni hi attendance laga sakte hain"* |
| **8** | District type karna padta tha | `Employees!F` me **dropdown** (Districts se) |
| **7** | ApprovalStatus hamesha Pending | **Approve tab** → Verified / Rejected |

## 🎯 Phase B — kya add hua

| # | Gap | Ab |
|---|---|---|
| **1** | LeaveRequests UI nahi | **Leave apply** (employee) + **approve/reject** (admin) |
| **1** | approve karne par attendance update nahi | Approved hote hi us date ka `Absent` → **`Approved Leave`** ho jata hai |
| **2** | Holidays app me nahi | Dashboard me **aane wali holidays** |
| **3** | Dashboard + chart nahi | **KPIs + district-wise stacked chart** + month total KM |
| **4** | FuelAmount | Bike Log me **Fuel (₹)** — morning aur night closing dono |
| **5** | Notes | Bike Log me **Notes** field |
| **6** | EntryMode hamesha App Entry | Admin ke liye **Admin Manual / App Entry / Correction** |

---

## 🧪 Test plan (5 min)

**1. Admin login**
`— Admin login —` + PIN `1234` → upar 🛡️ dikhna chahiye + 3 naye tab

**2. Dashboard**
📊 tab → Present/Absent/Total KM dikhne chahiye + Ranchi/Dhanbad ke bars
*(aapki 1 attendance + 29.99 KM wali entry dikhegi)*

**3. Approval**
✅ Approve tab → Ramesh ka bike log → **✓** dabao → "Sab verify ho gaya ✅"
Sheet → `BikeReading` → `ApprovalStatus` = **Verified**

**4. Leave (employee)**
Logout → Ramesh (PIN `1111`) → 🏖️ Meri Leave → Sick Leave + kal ki date → Bhejo
Sheet → `LeaveRequests` me nayi row, status `Pending`

**5. Leave approve**
Logout → admin (1234) → 🏖️ Leaves → ✓ Approve
Sheet → status `Approved`, `ApproverEmail` = aapka email, `DecisionDate` = aaj

**6. Employee sirf apna data**
Ramesh se login → Attendance tab → employee dropdown **locked** (sirf Ramesh)
Doosre employee ki attendance laga kar dekho → ❌ *"Aap sirf apni hi..."*

**7. Correction**
Admin → ✅ Approve → Attendance Correction → kisi row ka status badlo → sheet me `EntryMode` = **Correction**

---

## ⚠️ Chhoti baatein

- **PIN plain text** me sheet me hai — attendance app ke liye theek, bank jaisi security nahi. Sheet ko sirf admin ke paas rakho.
- Login session **6 ghante** — subah login, shaam tak chalega.
- Admin PIN **1234** turant badal do.
- Employee login karne ke liye `Employees` me **AppPIN** bharna zaroori hai (khaali = login nahi).
- Ab bhi **offline nahi** chalega (AppSheet me chalta hai).

---

## 🧭 Jo abhi bhi nahi hai (Phase C — bolo to karun)

1. **AppSheet native app** — 48-step guide ready hai (`AVS_Employee_Attendance_AppSheet_Setup.md`)
2. **Geofence** — office se X meter door → warning
3. **Monthly Excel/PDF report** — auto email
4. **Photo gallery** in dashboard (abhi sheet me link hai)
5. **Multiple admins** — abhi 1 admin row hai, `Admins` tab me rows badha do to kaam karega
