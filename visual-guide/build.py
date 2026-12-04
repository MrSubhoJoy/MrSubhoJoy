#!/usr/bin/env python3
"""Build the annotated visual guide for the AVS Employee Attendance AppSheet setup."""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "image-search")
OUT = HERE

F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

INK = (26, 26, 46)
GREY = (110, 118, 135)
LIGHT = (246, 247, 250)
LINE = (222, 226, 234)
RED = (214, 40, 40)
GREEN = (22, 128, 76)
BLUE = (23, 103, 210)
AMBER = (198, 122, 0)


def font(size, bold=False):
    return ImageFont.truetype(FB if bold else F, size)


def text_len(d, s, f):
    return d.textlength(s, font=f)


def wrap(d, s, f, maxw):
    words, lines, cur = s.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if text_len(d, t, f) <= maxw:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def header(canvas, title, sub):
    d = ImageDraw.Draw(canvas)
    W = canvas.width
    d.rectangle([0, 0, W, 92], fill=INK)
    d.text((36, 20), title, font=font(30, True), fill=(255, 255, 255))
    d.text((36, 60), sub, font=font(17), fill=(190, 198, 214))
    return d


def callout(d, n, cx, cy, label, lx, ly, maxw=330, color=RED):
    """Numbered red pin at (cx, cy) with a leader line to a label box."""
    r = 17
    d.line([(cx, cy), (lx + (14 if lx > cx else maxw + 14), ly + 14)], fill=color, width=2)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color, outline=(255, 255, 255), width=2)
    t = str(n)
    f = font(19, True)
    tw = text_len(d, t, f)
    d.text((cx - tw / 2, cy - 12), t, font=f, fill=(255, 255, 255))
    lines = wrap(d, label, font(15, True), maxw)
    bh = len(lines) * 20 + 16
    d.rectangle([lx, ly, lx + maxw + 28, ly + bh], fill=(255, 255, 255), outline=color, width=2)
    for i, ln in enumerate(lines):
        d.text((lx + 14, ly + 8 + i * 20), ln, font=font(15, True), fill=INK)
    return ly + bh + 12


def pin(d, n, cx, cy, color=RED):
    r = 16
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color, outline=(255, 255, 255), width=2)
    t = str(n)
    f = font(18, True)
    d.text((cx - text_len(d, t, f) / 2, cy - 11), t, font=f, fill=(255, 255, 255))


def legend(d, x, y, w, items, title="Kahan click karna hai"):
    """Numbered legend card, no crossing leader lines."""
    f_t = font(15, True)
    f_b = font(13)
    d.rounded_rectangle([x, y, x + w, y + 46], radius=10, fill=INK)
    d.text((x + 16, y + 13), title, font=f_t, fill=(255, 255, 255))
    cy = y + 58
    for n, txt in items:
        lines = wrap(d, txt, f_b, w - 62)
        h = len(lines) * 18 + 16
        d.rounded_rectangle([x, cy, x + w, cy + h], radius=8, fill=(255, 255, 255), outline=LINE, width=2)
        d.ellipse([x + 12, cy + 10, x + 38, cy + 36], fill=RED)
        d.text((x + 25 - text_len(d, str(n), font(14, True)) / 2, cy + 14), str(n),
               font=font(14, True), fill=(255, 255, 255))
        for i, ln in enumerate(lines):
            d.text((x + 48, cy + 10 + i * 18), ln, font=f_b, fill=INK)
        cy += h + 8
    return cy


def paste_scaled(canvas, path, x, y, w):
    if not os.path.exists(path):
        d = ImageDraw.Draw(canvas)
        d.rectangle([x, y, x + w, y + int(w * 0.6)], fill=(248, 249, 252), outline=LINE, width=2)
        d.text((x + 16, y + 16), "screenshot source missing - text/annotations only",
               font=font(13), fill=GREY)
        return int(w * 0.6)
    im = Image.open(path).convert("RGB")
    h = int(im.height * (w / im.width))
    im = im.resize((w, h), Image.LANCZOS)
    canvas.paste(im, (x, y))
    d = ImageDraw.Draw(canvas)
    d.rectangle([x - 1, y - 1, x + w, y + h], outline=LINE, width=2)
    return h


def card(d, x, y, w, h, title=None, fill=(255, 255, 255), border=LINE, radius=10):
    d.rounded_rectangle([x, y, x + w, y + h], radius=radius, fill=fill, outline=border, width=2)
    if title:
        d.text((x + 16, y + 12), title, font=font(16, True), fill=GREY)


# ---------------------------------------------------------------- image 1
def build_create_app():
    W, H = 1160, 900
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "STEP 1 - AppSheet app banao", "appsheet.com  >  + Create  >  App  >  Start with existing data")

    h = paste_scaled(c, os.path.join(SRC, "appsheet-my-apps-create-app-existing-dat-3.png"), 40, 130, 520)
    d.text((40, 130 + h + 14), "Ye aapki 'My Apps' screen hai (sign-in ke baad).", font=font(15), fill=GREY)

    y = 130
    y = callout(d, 1, 78, 250, "Sabse pehle ye '+ Create' button dabao (upar left me).", 590, y)
    y = callout(d, 2, 300, 232, "Apps / Databases tabs - 'Apps' par hi rehna hai.", 590, y)

    # drawn dialog mock
    dx, dy, dw, dh = 590, 300, 530, 470
    d.rounded_rectangle([dx, dy, dx + dw, dy + dh], radius=12, fill=(250, 251, 253), outline=(200, 206, 220), width=2)
    d.text((dx + 24, dy + 18), "Create a new app", font=font(21, True), fill=INK)
    d.line([(dx + 24, dy + 52), (dx + dw - 24, dy + 52)], fill=(210, 216, 228), width=2)

    def field(lbl, val, yy, hint=None, hot=False):
        d.text((dx + 24, yy), lbl, font=font(14, True), fill=GREY)
        box = [dx + 24, yy + 22, dx + dw - 24, yy + 62]
        d.rounded_rectangle(box, radius=8, fill=(255, 255, 255), outline=(170, 178, 195), width=2)
        d.text((dx + 38, yy + 34), val, font=font(16, True), fill=INK)
        if hot:
            d.rounded_rectangle(box, radius=8, outline=GREEN, width=3)
        if hint:
            d.text((dx + 24, yy + 66), hint, font=font(13), fill=GREEN)

    field("App name", "AVS Employee Attendance", dy + 74, "exactly ye naam likho")
    field("Category", "Custom  (ya  Other)", dy + 168, "koi bhi chalega - sirf label hai")
    d.text((dx + 24, dy + 262), "Choose your data source", font=font(14, True), fill=GREY)
    for i, (nm, note) in enumerate([("Google Sheets", "<-- ye choose karo"), ("Excel / CSV / Database", "in ki zarurat nahi")]):
        yy = dy + 286 + i * 50
        box = [dx + 24, yy, dx + dw - 24, yy + 42]
        d.rounded_rectangle(box, radius=8, fill=(255, 255, 255), outline=(170, 178, 195), width=2)
        if i == 0:
            d.rounded_rectangle(box, radius=8, outline=GREEN, width=3)
        d.text((dx + 40, yy + 12), nm, font=font(15, True), fill=INK)
        d.text((dx + 250, yy + 12), note, font=font(14), fill=GREEN if i == 0 else GREY)

    btn = [dx + 24, dy + dh - 62, dx + dw - 24, dy + dh - 22]
    d.rounded_rectangle(btn, radius=8, fill=BLUE)
    t = "Choose your data  >  pick 'AVS Employee Attendance'"
    d.text((dx + (dw - text_len(d, t, font(15, True))) / 2, dy + dh - 52), t, font=font(15, True), fill=(255, 255, 255))

    d.text((40, H - 96), "Uske baad: spreadsheet list me se 'AVS Employee Attendance' select karo (permission maange to Allow).",
           font=font(16, True), fill=INK)
    d.text((40, H - 66), "AppSheet 9 tables khud padh lega. 'Create app' dabao - 20-30 second me app ban jayega.",
           font=font(16, True), fill=INK)
    d.text((40, H - 36), "Ab aage: STEP 2 - editor ke andar kahan click karna hai (agli image).",
           font=font(16, True), fill=RED)
    c.save(os.path.join(OUT, "01_create_app.png"))
    print("01_create_app.png")


# ---------------------------------------------------------------- image 2
def build_editor_map():
    W, H = 1180, 1080
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "STEP 2 - Editor ke andar: Data  >  Tables",
               "Left rail ka database icon = Data. Yahan 9 tables dikhengi.")

    ph = paste_scaled(c, os.path.join(SRC, "appsheet-editor-data-tables-panel-regene-1.png"), 40, 126, 740)

    pin(d, 1, 60, 262)
    pin(d, 2, 292, 232)
    pin(d, 3, 786, 128)
    pin(d, 4, 470, 176)
    pin(d, 5, 690, 236)
    legend(d, 810, 126, 330, [
        (1, "Left rail ka database icon = DATA tab. Table, column, formula - sab yahan."),
        (2, "Table list - aapki 9 tables (Employees, Attendance, BikeReading...)."),
        (3, "Refresh icon = REGENERATE STRUCTURE. Har table par ek baar."),
        (4, "KEY checkbox - har table me sirf ek column (EmployeeID/AttendanceID)."),
        (5, "TYPE dropdown - Text / Date / Ref / Enum / Image / LatLong."),
    ])

    # legend of our 9 tables
    ly = 126 + ph + 30
    d.text((40, ly), "Aapki 9 tables - har ek ka setup:", font=font(19, True), fill=INK)
    ly += 34
    rows = [
        ("Employees", "native table", "Key = EmployeeID, Label = EmployeeName"),
        ("Attendance", "native table", "Key = AttendanceID, + DistrictName virtual column"),
        ("BikeReading", "native table", "Key = ReadingID, rider-only ref"),
        ("LeaveRequests", "native table", "Key = LeaveRequestID"),
        ("Holidays", "native table", "Key = HolidayID"),
        ("Districts", "native table", "Key = DistrictID, Label = DistrictName"),
        ("Admins", "READ_ONLY", "koi edit nahi - sirf padhne ke liye"),
        ("Settings", "READ_ONLY", "koi edit nahi - sirf padhne ke liye"),
        ("AppSheet_Setup", "READ_ONLY + hide", "documentation tab - app me dikhana hi nahi hai"),
    ]
    colx = [56, 250, 470]
    d.rectangle([40, ly, W - 40, ly + 30], fill=LIGHT)
    for i, htxt in enumerate(["Table", "Updates allowed", "Note"]):
        d.text((colx[i], ly + 7), htxt, font=font(14, True), fill=GREY)
    ly += 30
    for i, r in enumerate(rows):
        if i % 2 == 0:
            d.rectangle([40, ly, W - 40, ly + 30], fill=(252, 253, 255))
        for j, val in enumerate(r):
            col = RED if (j == 1 and "READ" in val) else INK
            d.text((colx[j], ly + 7), val, font=font(14, j == 0), fill=col)
        ly += 30
    d.rectangle([40, ly - 270, W - 40, ly], outline=LINE, width=2)
    d.text((40, ly + 22), "READ_ONLY set karna: table select karo  >  Table settings (gear)  >  'Are updates allowed?'  >  READ_ONLY",
           font=font(15, True), fill=BLUE)
    d.text((40, ly + 50), "AppSheet_Setup tab ko app me dikhane ki zarurat nahi - usko READ_ONLY rakho aur Views se hata do.",
           font=font(15), fill=GREY)
    c.save(os.path.join(OUT, "02_editor_data_tables.png"))
    print("02_editor_data_tables.png")


# ---------------------------------------------------------------- image 3
def build_column_panel():
    W, H = 1180, 1000
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "STEP 2b - Ek column ki setting kaise karein",
               "Data  >  Tables  >  Attendance  >  column par click")

    ph = paste_scaled(c, os.path.join(SRC, "appsheet-app-editor-left-panel-data-view-5.png"), 40, 130, 740)

    pin(d, 1, 166, 278)
    pin(d, 2, 266, 226)
    pin(d, 3, 330, 282)
    pin(d, 4, 372, 228)
    legend(d, 800, 130, 340, [
        (1, "TYPE dropdown - Decimal / Date / Image / Enum / LatLong yahan set hote hain."),
        (2, "KEY checkbox - har table me sirf ek column."),
        (3, "FORMULA box (=) - App formula aur Initial value yahan likhte hain."),
        (4, "SHOW? / EDITABLE? / REQUIRE? - tick se field chhupao, lock karo, ya zaroori banao."),
    ], title="Column row ka matlab")

    # our column settings card
    y2 = 130 + ph + 26
    d.text((40, y2), "Hamare system ki exact settings (Attendance table):", font=font(19, True), fill=INK)
    y2 += 32
    rows = [
        ("AttendanceID", "Text", "Initial value = UNIQUEID()", "Editable OFF, Show OFF"),
        ("AttendanceDate", "Date", "Initial value = TODAY()", "Editable ON"),
        ("EmployeeID", "Ref -> Employees", "Valid If = duplicate guard", "Required"),
        ("AttendanceStatus", "Enum", "Present / Absent / Half Day / ...", "Required"),
        ("MarkedByEmail", "Email", "Initial value = USEREMAIL()", "Editable OFF, Show OFF"),
        ("EntryTimestamp", "DateTime", "Initial value = NOW()", "Editable OFF, Show OFF"),
        ("MorningMeterPhoto", "Image", "GPS Map Camera photo", "Editable ON"),
        ("TotalDistance", "Decimal (2 dp)", "App formula = ROUND(evening - morning, 2)", "Editable OFF"),
        ("DistrictName", "Text (VIRTUAL)", "[EmployeeID].[District].[DistrictName]", "naya column add karo"),
    ]
    cols = [52, 250, 470, 830]
    d.rectangle([40, y2, W - 40, y2 + 28], fill=LIGHT)
    for i, htxt in enumerate(["Column", "Type", "Formula / value", "Kya karna hai"]):
        d.text((cols[i], y2 + 6), htxt, font=font(13, True), fill=GREY)
    y2 += 28
    for i, r in enumerate(rows):
        if i % 2 == 0:
            d.rectangle([40, y2, W - 40, y2 + 30], fill=(252, 253, 255))
        for j, val in enumerate(r):
            d.text((cols[j], y2 + 7), val, font=font(13, j == 0), fill=INK)
        y2 += 30
    d.rectangle([40, y2 - 270, W - 40, y2], outline=LINE, width=2)
    d.text((40, y2 + 26),
           "Virtual column add: table header ke '+' (Add virtual column)  >  name = DistrictName",
           font=font(15, True), fill=BLUE)
    d.text((40, y2 + 52),
           ">  App formula = [EmployeeID].[District].[DistrictName]  >  Save",
           font=font(15, True), fill=BLUE)
    c.save(os.path.join(OUT, "03_column_settings.png"))
    print("03_column_settings.png")


# ---------------------------------------------------------------- mockups
def phone(d, x, y, w, h, title, sub=None, accent=BLUE):
    d.rounded_rectangle([x, y, x + w, y + h], radius=26, fill=(255, 255, 255), outline=(190, 196, 210), width=3)
    d.rounded_rectangle([x, y, x + w, y + 74], radius=26, fill=accent)
    d.rectangle([x, y + 48, x + w, y + 74], fill=accent)
    d.text((x + 20, y + 20), title, font=font(19, True), fill=(255, 255, 255))
    if sub:
        d.text((x + 20, y + 46), sub, font=font(12), fill=(232, 236, 246))
    return x + 20, y + 96


def field_row(d, x, y, w, label, value, required=False, hint=None, value_color=INK):
    d.text((x, y), label + (" *" if required else ""), font=font(12, True), fill=GREY)
    d.rounded_rectangle([x, y + 18, x + w, y + 58], radius=7, fill=(250, 251, 253), outline=(196, 202, 214), width=2)
    d.text((x + 12, y + 30), value, font=font(14), fill=value_color)
    return y + 58 + (26 if hint else 10)


def button(d, x, y, w, label, fill=BLUE, tc=(255, 255, 255), h=44):
    d.rounded_rectangle([x, y, x + w, y + h], radius=8, fill=fill)
    tw = text_len(d, label, font(15, True))
    d.text((x + (w - tw) / 2, y + 12), label, font=font(15, True), fill=tc)
    return y + h + 12


def build_mockups():
    W, H = 1300, 830
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "Aisa dikhega - App ke 3 main screen",
               "AppSheet default UI (theme baad me badal sakte hain)")

    # --- screen 1: Mark Attendance
    x, y, w, h = 40, 120, 380, 660
    cx, cy = phone(d, x, y, w, h, "Mark Attendance", "Form  |  Attendance table")
    cy = field_row(d, cx, cy, w - 40, "Attendance Date", "04/12/2026  (auto: TODAY())", True)
    cy = field_row(d, cx, cy, w - 40, "Employee", "AVS_JH_001 - Ramesh Kumar Mahto", True)
    cy = field_row(d, cx, cy, w - 40, "Attendance Status", "Present", True, value_color=GREEN)
    cy = field_row(d, cx, cy, w - 40, "Entry Mode", "App Entry", True)
    cy = field_row(d, cx, cy, w - 40, "Morning Meter Reading", "4520.50")
    d.rounded_rectangle([cx, cy, cx + w - 40, cy + 74], radius=7, fill=(238, 243, 252), outline=(150, 170, 210), width=2)
    d.text((cx + 12, cy + 16), "Morning Meter Photo", font=font(12, True), fill=GREY)
    d.text((cx + 12, cy + 38), "GPS Map Camera photo  [ + ]", font=font(13), fill=BLUE)
    cy += 84
    cy = field_row(d, cx, cy, w - 40, "Reason / Note", "Bike se field visit")
    button(d, cx, h + y - 76, w - 40, "SAVE")
    d.text((cx, h + y - 22), "Save par MarkedByEmail + time auto", font=font(11), fill=GREY)

    # --- screen 2: Bike log morning + night closing
    x2 = x + w + 40
    cx, cy = phone(d, x2, y, w, h, "Bike Log", "Form  |  BikeReading table", accent=(15, 110, 90))
    cy = field_row(d, cx, cy, w - 40, "Reading Date", "04/12/2026", True)
    cy = field_row(d, cx, cy, w - 40, "Employee (bike riders only)", "AVS_JH_001 - Ramesh", True)
    cy = field_row(d, cx, cy, w - 40, "Bike Number", "JH01AB1234", True)
    cy = field_row(d, cx, cy, w - 40, "Morning Meter Reading", "4520.50", True)
    d.rounded_rectangle([cx, cy, cx + w - 40, cy + 62], radius=7, fill=(236, 247, 242), outline=(120, 180, 155), width=2)
    d.text((cx + 12, cy + 12), "Morning Meter Photo *", font=font(12, True), fill=GREY)
    d.text((cx + 12, cy + 34), "GPS Map Camera  [ + ]", font=font(13), fill=(15, 110, 90))
    cy += 74
    cy = field_row(d, cx, cy, w - 40, "Purpose / Route", "Ranchi - Patratu - Ranchi")
    d.rectangle([cx, cy, cx + w - 40, cy + 44], fill=(255, 247, 230))
    d.text((cx + 10, cy + 8), "Evening fields chhod do - shaam me bharenge", font=font(12, True), fill=AMBER)
    button(d, cx, h + y - 76, w - 40, "SAVE MORNING", fill=(15, 110, 90))

    # --- screen 3: night closing
    x3 = x2 + w + 40
    cx, cy = phone(d, x3, y, w, h, "Night Closing", "Ride Not Closed slice", accent=(90, 60, 150))
    cy = field_row(d, cx, cy, w - 40, "Employee", "AVS_JH_001 - Ramesh Kumar Mahto")
    cy = field_row(d, cx, cy, w - 40, "Morning Meter", "4520.50  (read only)")
    cy = field_row(d, cx, cy, w - 40, "Evening Meter Reading", "4538.20", True)
    d.rounded_rectangle([cx, cy, cx + w - 40, cy + 62], radius=7, fill=(243, 240, 252), outline=(150, 130, 200), width=2)
    d.text((cx + 12, cy + 12), "Evening Meter Photo *", font=font(12, True), fill=GREY)
    d.text((cx + 12, cy + 34), "GPS Map Camera  [ + ]", font=font(13), fill=(90, 60, 150))
    cy += 74
    d.rounded_rectangle([cx, cy, cx + w - 40, cy + 70], radius=8, fill=(238, 250, 243), outline=(120, 190, 150), width=2)
    d.text((cx + 12, cy + 10), "Total Distance (auto)", font=font(12, True), fill=GREY)
    d.text((cx + 12, cy + 32), "17.70 KM", font=font(24, True), fill=GREEN)
    cy += 84
    button(d, cx, cy, (w - 48) / 2, "Stamp GPS", fill=(90, 60, 150), h=38)
    button(d, cx + (w - 40) / 2 + 6, cy, (w - 48) / 2, "Save", fill=(90, 60, 150), h=38)
    cy += 50
    button(d, cx, cy, w - 40, "Share on WhatsApp", fill=(37, 211, 102), tc=(10, 40, 20), h=42)

    d.text((40, H - 40),
           "Teen screen = teen kaam: subah form  >  shaam closing  >  report WhatsApp. Bas.",
           font=font(17, True), fill=INK)
    c.save(os.path.join(OUT, "04_app_screens.png"))
    print("04_app_screens.png")


# ---------------------------------------------------------------- image 5: dashboard + whatsapp
def build_dashboard():
    W, H = 1240, 780
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "Admin Dashboard + WhatsApp report",
               "Dashboard view  |  4 panels  |  District chart")

    # dashboard panel
    x, y, w, h = 40, 120, 700, 600
    d.rounded_rectangle([x, y, x + w, y + h], radius=14, fill=(248, 249, 252), outline=(190, 196, 210), width=3)
    d.rectangle([x, y, x + w, y + 54], fill=INK)
    d.text((x + 20, y + 16), "Admin Dashboard", font=font(18, True), fill=(255, 255, 255))
    d.text((x + 20, y + 62), "Present Today", font=font(14, True), fill=GREY)

    for i, (nm, st, col) in enumerate([("Ramesh Kumar Mahto", "Present", GREEN),
                                      ("Sunita Devi", "Leave", AMBER),
                                      ("Md. Imran Ansari", "Present", GREEN),
                                      ("Pooja Kumari", "Absent", RED)]):
        yy = y + 84 + i * 34
        d.rounded_rectangle([x + 16, yy, x + w / 2 - 12, yy + 30], radius=6, fill=(255, 255, 255), outline=(220, 224, 232), width=1)
        d.text((x + 26, yy + 7), nm, font=font(12), fill=INK)
        sw = text_len(d, st, font(11, True))
        d.text((x + w / 2 - 24 - sw, yy + 7), st, font=font(11, True), fill=col)

    # chart
    comp_x, comp_y, comp_w, comp_h = x + w / 2 + 4, y + 62, w / 2 - 20, 250
    d.rounded_rectangle([comp_x, comp_y, comp_x + comp_w, comp_y + comp_h], radius=8, fill=(255, 255, 255), outline=(220, 224, 232), width=2)
    d.text((comp_x + 12, comp_y + 10), "District Attendance (chart)", font=font(13, True), fill=INK)
    districts = ["Ranchi", "Dhanbad", "Bokaro", "Pakur", "Giridih"]
    vals = [(9, 1, 1), (7, 2, 1), (6, 1, 0), (4, 1, 1), (5, 2, 0)]
    base_y = comp_y + comp_h - 42
    bw = 20
    for i, dname in enumerate(districts):
        gx = comp_x + 26 + i * 62
        p, a, l = vals[i]
        for j, (v, col) in enumerate([(p, GREEN), (a, RED), (l, AMBER)]):
            bh = v * 12
            bx = gx + j * (bw + 3)
            d.rectangle([bx, base_y - bh, bx + bw, base_y], fill=col)
        d.text((gx - 4, base_y + 8), dname[:7], font=font(10), fill=GREY)
    d.line([(comp_x + 14, base_y), (comp_x + comp_w - 12, base_y)], fill=(200, 204, 212), width=2)
    for j, (lbl, col) in enumerate([("Present", GREEN), ("Absent", RED), ("Leave", AMBER)]):
        lx = comp_x + 14 + j * 82
        d.rectangle([lx, comp_y + comp_h - 22, lx + 10, comp_y + comp_h - 12], fill=col)
        d.text((lx + 14, comp_y + comp_h - 24), lbl, font=font(10), fill=GREY)

    # absent + summary strip
    sy = y + 340
    d.text((x + 20, sy), "Absent Today", font=font(14, True), fill=GREY)
    for i, nm in enumerate(["Pooja Kumari", "Sanjay Oraon"]):
        yy = sy + 22 + i * 30
        d.rounded_rectangle([x + 16, yy, x + w - 16, yy + 26], radius=6, fill=(255, 245, 245), outline=(240, 190, 190), width=1)
        d.text((x + 26, yy + 6), nm, font=font(12), fill=RED)
    d.text((x + 20, sy + 96), "Bike Log Today (pending closing)", font=font(14, True), fill=GREY)
    for i, (nm, km) in enumerate([("Ramesh - 17.70 KM", "Verified"), ("Imran - 12.40 KM", "Pending")]):
        yy = sy + 118 + i * 30
        d.rounded_rectangle([x + 16, yy, x + w - 16, yy + 26], radius=6, fill=(255, 255, 255), outline=(220, 224, 232), width=1)
        d.text((x + 26, yy + 6), nm, font=font(12), fill=INK)
        d.text((x + w - 110, yy + 6), km, font=font(11, True), fill=GREEN if km == "Verified" else AMBER)

    # whatsapp card
    wx, wy, ww = 790, 120, 410
    d.rounded_rectangle([wx, wy, wx + ww, wy + 470], radius=14, fill=(236, 245, 238), outline=(37, 211, 102), width=3)
    d.text((wx + 20, wy + 16), "WhatsApp report - aisa message jayega", font=font(13, True), fill=(10, 60, 30))
    bubble = [wx + 16, wy + 50, wx + ww - 16, wy + 380]
    d.rounded_rectangle(bubble, radius=12, fill=(220, 248, 198), outline=(180, 225, 160), width=1)
    lines = [
        ("*AVS Attendance & Meter Report*", True),
        ("Employee: Ramesh Kumar Mahto", False),
        ("Date: 04/12/2026", False),
        ("Status: Present", False),
        ("Morning Meter: 4520.50 KM", False),
        ("Evening Meter: 4538.20 KM", False),
        ("Total Distance: 17.70 KM", False),
        ("Note: Bike se field visit", False),
    ]
    ty = wy + 66
    for s, bold in lines:
        d.text((wx + 32, ty), s, font=font(13, bold), fill=(20, 40, 25))
        ty += 26
    d.text((wx + 300, wy + 360), "9:14 PM ✓✓", font=font(9), fill=(90, 120, 95))

    d.text((wx + 20, wy + 396), "Kaise jayega:", font=font(13, True), fill=(10, 60, 30))
    d.text((wx + 20, wy + 418), "Action: External > go to a website", font=font(12), fill=(20, 50, 30))
    d.text((wx + 20, wy + 438), "https://wa.me/?text=<ENCODEURL(message)>", font=font(11), fill=(20, 50, 30))

    # notes
    ny = wy + 490
    for i, s in enumerate([
        "Note 1: photo WhatsApp me automatic nahi jata -",
        "photo ka link alag action se bhejna padta hai.",
        "Note 2: wa.me/?text= se 'share picker' khulta hai,",
        "user group choose karta hai. Automatic group post",
        "kisi bhi official API se possible nahi hai.",
    ]):
        d.text((wx, ny + i * 22), s, font=font(12), fill=GREY if i < 2 else AMBER)

    c.save(os.path.join(OUT, "05_dashboard_whatsapp.png"))
    print("05_dashboard_whatsapp.png")



# ---------------------------------------------------------------- image 0: start here
def build_start_here():
    W, H = 1200, 760
    c = Image.new("RGB", (W, H), (255, 255, 255))
    d = header(c, "SIRF 3 KAAM - bas itna hi", "baaki sab baad me. pehle ye teen.")

    cards = [
        ("1", "SHEET KHOLO", "neeche wala link phone/laptop me kholo\n9 tabs dikhne chahiye", BLUE),
        ("2", "APPSHEET ME APP BANAO", "appsheet.com > + Create > App\n> Start with existing data", (15, 110, 90)),
        ("3", "PHONE PAR CHALAO", "Manage > Deploy > Install link\n> phone me kholo > Add to Home Screen", (90, 60, 150)),
    ]
    cw, gap = 350, 40
    x0 = (W - (cw * 3 + gap * 2)) / 2
    for i, (num, title, body, col) in enumerate(cards):
        x = x0 + i * (cw + gap)
        y = 150
        d.rounded_rectangle([x, y, x + cw, y + 430], radius=18, fill=(255, 255, 255), outline=LINE, width=3)
        d.rounded_rectangle([x, y, x + cw, y + 96], radius=18, fill=col)
        d.rectangle([x, y + 70, x + cw, y + 96], fill=col)
        d.ellipse([x + cw / 2 - 34, y + 14, x + cw / 2 + 34, y + 82], fill=(255, 255, 255))
        f = font(40, True)
        d.text((x + cw / 2 - text_len(d, num, f) / 2, y + 22), num, font=f, fill=col)
        d.text((x + 24, y + 112), title, font=font(20, True), fill=INK)
        for j, ln in enumerate(body.split("\n")):
            d.text((x + 24, y + 150 + j * 26), ln, font=font(15), fill=GREY)

        # mini illustration
        if i == 0:
            for k, nm in enumerate(["Employees", "Attendance", "BikeReading", "Districts"]):
                d.rounded_rectangle([x + 24, y + 230 + k * 42, x + cw - 24, y + 264 + k * 42],
                                    radius=6, fill=(240, 247, 255), outline=(160, 190, 230), width=1)
                d.text((x + 36, y + 238 + k * 42), nm, font=font(14, True), fill=BLUE)
        elif i == 1:
            d.rounded_rectangle([x + 24, y + 230, x + cw - 24, y + 268], radius=8, fill=col)
            d.text((x + 46, y + 240), "+ Create", font=font(16, True), fill=(255, 255, 255))
            for k, nm in enumerate(["Start with existing data", "Google Sheets", "AVS Employee Attendance"]):
                d.rounded_rectangle([x + 24, y + 286 + k * 46, x + cw - 24, y + 322 + k * 46],
                                    radius=8, fill=(255, 255, 255), outline=(190, 200, 215), width=2)
                d.text((x + 36, y + 294 + k * 46), nm, font=font(13), fill=INK)
        else:
            px, py, pw, ph = x + cw / 2 - 78, y + 224, 156, 190
            d.rounded_rectangle([px, py, px + pw, py + ph], radius=18, fill=(250, 251, 254), outline=(170, 180, 200), width=3)
            d.rectangle([px, py, px + pw, py + 42], fill=col)
            d.text((px + 14, py + 10), "AVS Attendance", font=font(11, True), fill=(255, 255, 255))
            for k in range(3):
                d.rounded_rectangle([px + 12, py + 56 + k * 40, px + pw - 12, py + 88 + k * 40],
                                    radius=6, fill=(255, 255, 255), outline=(210, 216, 228), width=1)
                d.text((px + 20, py + 63 + k * 40), ["Mark", "Bike", "Report"][k], font=font(11), fill=GREY)

    d.text((60, H - 122), "BAS. Isse aage kuch karne ki zarurat nahi - app ban jayega aur chalne lagega.",
           font=font(21, True), fill=INK)
    d.text((60, H - 84), "AppSheet kholna bhi mushkil lage to neeche wala (free web app) use karein - usme sheet ke alawa kuch nahi chahiye.",
           font=font(15), fill=GREY)
    d.text((60, H - 50), "free web app: Extensions > Apps Script > paste Code.gs + Index.html > Deploy > 3 clicks",
           font=font(15, True), fill=GREEN)
    c.save(os.path.join(OUT, "00_start_here.png"))
    print("00_start_here.png")


if __name__ == "__main__":
    build_start_here()
    if os.path.isdir(SRC):          # annotated Google screenshots need image-search/
        build_create_app()
        build_editor_map()
        build_column_panel()
    build_mockups()                  # pure drawings - always
    build_dashboard()
