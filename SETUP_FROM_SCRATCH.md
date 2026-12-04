# 🚀 SHURU SE SETUP — 7 steps, ~15 minute

> Ek-ek step karo. Har step ke baad **"check"** likha hai — wo pass ho jaye tabhi aage badho.
> Kuch bhi atke to bas **step number** bata dena.

**Aapko chahiye:** laptop/PC, Gmail, ek phone (test ke liye).

---

## STEP 0 — Purana code hata do (safai)

1. Sheet kholo: https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit
2. Menu: **Extensions → Apps Script**
3. Box me click → **Ctrl + A** → **Delete** → box **bilkul khaali** dikhe
4. **Ctrl + S** (Save)

✅ **Check:** box khaali hai, upar koi laal error nahi.

> Purani deployment se ghabrao mat — wo baad me naye code se update ho jayegi.

---

## STEP 1 — Nayi file paste karo (v1.4)

1. Ye link kholo: **https://drive.google.com/file/d/1U78tJ7wE9l2avwpQeXjlK98eFQd_TWEi/view**
2. File me **Ctrl + A** → **Ctrl + C**
   *(file `AVS_App_v1.4_FINAL.txt` hai — 556 line)*
3. Apps Script ke khaali box me click → **Ctrl + V**
4. **Ctrl + S**

✅ **Check:** file ke **sabse neeche** scroll karo — ye line dikhni chahiye:

```
 *  END OF FILE - agar aapko ye line dikh rahi hai to poora code paste hua hai.
```

- Dikhi → aage badho
- Nahi dikhi → paste adhoora hai → **Ctrl+A → Delete → dobara paste**

---

## STEP 2 — Deploy karo

1. Upar **right**: **Deploy** → **New deployment**
2. **gear ⚙️** icon → **Web app**
3. **Description**: `v1.4`
4. **Execute as**: `Me`
5. **Who has access**: `Anyone`
6. **Deploy** dabao
7. Permission screen aa sakti hai:
   **Authorize access** → apna Gmail → *"Google hasn't verified this app"* → **Advanced**
   → **Go to project (unsafe)** → **Allow**
8. **Web app URL** dikhega — **Copy** button dabao

✅ **Check:** URL kuch aisa dikhta hai —
`https://script.google.com/macros/s/AKfycb.....` ke end me **`/exec`**

❌ Agar end me `/dev` hai → wo galat hai, phone par nahi chalega.

---

## STEP 3 — Laptop par kholo (pehla test)

1. Copy kiya hua `/exec` URL **laptop ke Chrome** me paste karo
2. Pehli baar **location ki permission** maange → **Allow**
3. Page par dikhna chahiye: **3 tab** — `Attendance` · `Bike Log` · `Aaj ka Report`
   aur neeche chhota text: `Logged in: aapka-email@gmail.com`

✅ **Check:** teen tab dikh rahe hain aur `sub` line me aaj ki date hai.

❌ Blank page → Step 2 me **access = Anyone** nahi kiya → dobara deploy.
❌ `Script function not found: doGet` → code poora paste nahi hua → Step 1 dobara.

---

## STEP 4 — Phone par app icon banao

1. Wahi `/exec` URL **phone ke Chrome** me kholo
2. Login maange to wahi Gmail se login karo
3. Location **Allow** karo
4. Chrome menu **⋮** → **Add to Home screen** → naam `AVS Attendance` → **Add**

✅ **Check:** home screen par icon ban gaya, dabane par seedha app khulti hai.

---

## STEP 5 — Pehli attendance (selfie + GPS test)

Phone par icon kholo → **Attendance** tab:

1. **Employee** me `AVS_JH_001 - Ramesh Kumar Mahto` chuno
   *(uske neeche likha aayega: 🏍️ Company bike: JH01AB1234)*
2. **Status**: `Present`
3. **Selfie** → 📷 par tap → front camera → photo lo
4. **📍 Location**:
   - apne aap aa jaye to ✅
   - warna **📍 MERI LOCATION LO** dabao (5–10 sec)
   - dikhna chahiye: `✅ 23.34xxx, 85.30xxx (±12 m)`
5. **Note**: `test entry`
6. **SAVE ATTENDANCE**

✅ **Check:** green message — *"Save ho gaya. Selfie + location dono sheet me aa gaye"* + address

❌ *"Selfie zaroori hai"* → photo nahi utri, dobara lo
❌ *"Location zaroori hai"* → location button dabao; permission block hai to 🔒 icon → Allow
❌ *"Aaj ki attendance pehle se lagi hai"* → `AVS_JH_001` ki aaj ki entry already hai (sahi kaam kar raha hai) — kisi doosre employee se test karo

---

## STEP 6 — Sheet me verify karo

Sheet → **Attendance** tab → sabse neeche nayi row:

| Column | Kya hona chahiye |
|---|---|
| A `AttendanceID` | `ATT_XXXXXXXXXXXX` |
| B `AttendanceDate` | aaj ki date |
| C `EmployeeID` | `AVS_JH_001` |
| D `AttendanceStatus` | `Present` |
| F `MarkedByEmail` | aapka Gmail |
| G `EntryTimestamp` | date + time |
| I `PhotoProof` | Drive ka link / chhoti photo |
| **O `GPSLat`** | `23.34xxx` |
| **P `GPSLong`** | `85.30xxx` |
| **Q `GPSAccuracy`** | `12` (meter) |
| **R `GPSAddress`** | `Ranchi, Jharkhand, India` jaisa |

✅ **Check:** O, P, Q, R charon bhare hue hain.
❌ O–R khaali → app purana chal raha hai → Step 2 me **New version** se deploy karo.

**Photo check:** I column ka link kholo → photo khulegi → usme **location** save hui hogi. Drive me folder **`AVS Attendance Photos`** ban gaya hoga, usme `attendance_...` aur `thumb_...` files.

---

## STEP 7 — Duplicate + Bike log test

**A. Duplicate guard**
`AVS_JH_001` se aaj dobara Save karo → ❌ *"Aaj ki attendance pehle se lagi hai"* aana chahiye. Yahi sahi hai.

**B. Bike log (subah)**
**Bike Log** tab → Rider me sirf **bike wale** dikhne chahiye (`AVS_JH_001`, `AVS_JH_003`) — `Sunita` (No) aur `Om` (No) nahi.
→ Morning meter `120.50` → meter photo → **📍 location** → **SAVE MORNING**

**C. Night closing (shaam)**
Wahi tab, neeche *Shaam - Night Closing* → rider chuno → Evening meter `150.25` → photo → **SAVE NIGHT CLOSING**
→ ✅ *"Close ho gaya. Total distance: 29.75 KM"*

**D. Report**
**Aaj ka Report** tab → attendance list + bike table + **SHARE ON WHATSAPP**

---

## 🎉 Ho gaya — ab sirf data bharo

| Kaam | Kahan |
|---|---|
| 40 employees daalo | Sheet → **Employees** tab (format `AVS_JH_005`, `006`…) |
| Sample rows hatao | `AVS_JH_002`, `003` (aur `004` me apni detail theek karo) |
| Naye district | Sheet → **Districts** tab (`DST_006`…) |
| Roz ka kaam | Subah: attendance + morning meter · Shaam: night closing · Kabhi bhi: report |

---

## 🆘 Error → seedha fix

| Message | Matlab | Fix |
|---|---|---|
| `SyntaxError: Unexpected identifier` | paste adhoora | Ctrl+A → Delete → poora paste → Ctrl+S; file ke end me `END OF FILE` check karo |
| `Script function not found: doGet` | purana code save hai | same as above |
| `Tab nahi mila: Employees` | sheet ke bahar se script khula | sheet ke **andar** se Extensions → Apps Script |
| `Authorization required` | permission nahi di | Deploy → Authorize → Advanced → *Go to project (unsafe)* → Allow |
| Blank page | access galat | Manage deployments → ✏️ → Access = **Anyone** → Deploy |
| Location nahi aa rahi | permission block | Chrome 🔒 icon → Location → Allow → refresh |
| `Aaj ki attendance pehle se lagi hai` | duplicate guard | ye **error nahi**, feature hai |
| Photo nahi chad rahi | 2 MB se badi | app khud shrink karta hai; net check karo |

---

## Aage kya (batao to bana dunga)

1. **Geofence** — office se X meter door ho to warning
2. **Monthly report** — kitne din present, total KM, district-wise
3. **Admin login** — sirf aap dekh sako, baaki sirf apna data
4. **AppSheet version** — native app (needs paid plan)

📘 Detail docs: [`CURRENT_STEP.md`](CURRENT_STEP.md) · [`AVS_Employee_Attendance_AppSheet_Setup.md`](AVS_Employee_Attendance_AppSheet_Setup.md) · [`VISUAL_GUIDE.md`](VISUAL_GUIDE.md)
