# 🚀 SIRF 3 KAAM — 5 minute

> Screenshot: [`visual-guide/00_start_here.png`](visual-guide/00_start_here.png)

**Naya update: ab sirf EK file paste karni hai** (`Code.gs` + `Index.html` — dono ek me mila diye).

---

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
4. Ab is file ka **poora content** copy karo: [`apps-script/AVS_App_OneFile.gs`](apps-script/AVS_App_OneFile.gs)
   *(file kholo → right side "Raw" / copy button → sab select → Ctrl+C)*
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

---

## 🅰️ AppSheet wala raasta (baad me)

Poora 48-step guide ready hai — **abhi mat kholo**:
[`AVS_Employee_Attendance_AppSheet_Setup.md`](AVS_Employee_Attendance_AppSheet_Setup.md) · pictures: [`VISUAL_GUIDE.md`](VISUAL_GUIDE.md)

---

## Ek line me

**Sheet → Extensions → Apps Script → Ctrl+A → Delete → paste `AVS_App_OneFile.gs` → Save → Deploy → URL phone me kholo.**
