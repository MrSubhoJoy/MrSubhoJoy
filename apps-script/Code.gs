/**
 * AVS Employee Attendance - free web app backend (Google Apps Script)
 * Writes into the SAME spreadsheet tabs that AppSheet uses.
 *
 * Install: Spreadsheet > Extensions > Apps Script > paste this file as Code.gs
 *          (+ create Index.html) > Deploy > New deployment > Web app.
 */

var SHEET_EMPLOYEES = 'Employees';
var SHEET_ATTENDANCE = 'Attendance';
var SHEET_BIKE = 'BikeReading';
var SHEET_ADMINS = 'Admins';
var SHEET_LEAVE = 'LeaveRequests';
var PHOTO_FOLDER = 'AVS Attendance Photos';
var APP_VERSION = '2.1';
var SHEET_HOLIDAYS = 'Holidays';
var SHEET_DISTRICTS = 'Districts';

/* ------------------------------------------------------------------ helpers */
function ss_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Script ko spreadsheet se bind karein (Extensions > Apps Script).');
  return ss;
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Tab nahi mila: ' + name);
  return sh;
}

function headers_(name) {
  return sheet_(name).getRange(1, 1, 1, sheet_(name).getLastColumn()).getValues()[0];
}

/** rows of a sheet as objects keyed by header name */
function rows_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var head = values[0];
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var o = { _row: r + 1 };
    for (var c = 0; c < head.length; c++) {
      o[String(head[c])] = values[r][c];
    }
    out.push(o);
  }
  return out;
}

function col_(name, header) {
  var h = headers_(name);
  var idx = h.indexOf(header);
  if (idx < 0) throw new Error(header + ' column "' + name + '" tab me nahi mila');
  return idx + 1; // 1-based
}

function uniqueId_(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, '').substring(0, 12).toUpperCase();
}

function todayStr_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function now_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

/** '12/4/2026' ya '2026-12-04' ya Date -> '2026-12-04' */
function normDate_(v) {
  if (!v) return '';
  if (v instanceof Date) return tzDate_(v);
  var t = String(v).trim();
  var m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(t);
  if (m) {
    var d = ('0' + m[1]).slice(-2), mo = ('0' + m[2]).slice(-2);
    return m[3] + '-' + mo + '-' + d;
  }
  return t;
}

function tzDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v).substring(0, 10);
}

/** Yes / YES / TRUE / TRUE-ish ko ek jaisa samjho (sheet me kabhi boolean aa jata hai) */
function isYes_(v) {
  var t = String(v).trim().toLowerCase();
  return t === 'yes' || t === 'y' || t === 'true' || t === 'haan' || t === '1';
}

/** who is logged in - used for MarkedByEmail + admin checks */
function userEmail_() {
  var e = '';
  try { e = Session.getActiveUser().getEmail(); } catch (err) { e = ''; }
  if (!e) e = Session.getEffectiveUser().getEmail();
  return e || 'unknown';
}

function touchAdmin_(whoEmail) {
  try {
    var sh = sheet_(SHEET_ADMINS);
    var emails = rows_(SHEET_ADMINS);
    var me = whoEmail || userEmail_();
    for (var i = 0; i < emails.length; i++) {
      if (String(emails[i].Email).toLowerCase() === me.toLowerCase()) {
        sh.getRange(emails[i]._row, col_(SHEET_ADMINS, 'LastActive')).setValue(now_());
      }
    }
  } catch (e) { /* non fatal */ }
}

/* ------------------------------------------------------------------ photo */
/**
 * JPEG me ek chhota EXIF block daal deta hai jisme GPS lat/long hota hai.
 * Isse photo phone/PC par kholne par "location" dikhti hai.
 * Kuch bhi gadbad ho to null lautata hai aur photo bina EXIF chali jati hai.
 */
function addGpsExif_(bytes, lat, lng, comment) {
  try {
    if (!(bytes[0] === 0xFF && bytes[1] === 0xD8)) return null;   // JPEG nahi hai

    // SOS (0xFFDA) dhoondo - usse pehle naya APP1 segment daalenge
    var n = bytes.length, pos = 2;
    while (pos < n - 3) {
      if (bytes[pos] !== 0xFF) { pos++; continue; }
      var m = bytes[pos + 1];
      if (m === 0xDA) break;
      pos += 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3]);
    }
    if (pos >= n - 3) return null;

    /* ---- TIFF layout (little endian) ----
       header 8 | IFD0 @8 (1 entry, 18 bytes) | GPS IFD @26 (4 entries, 54 bytes)
       | rationals @80 (6 x 8 bytes = 48) -> total 128 bytes            */
    var t = [];
    function u16(v) { t.push(v & 0xFF, (v >> 8) & 0xFF); }
    function u32(v) { t.push(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF); }

    var GPS_IFD = 26, DATA = 80;

    function dms(v) {
      var a = Math.abs(v);
      var d = Math.floor(a);
      var mf = (a - d) * 60;
      var mi = Math.floor(mf);
      var s = Math.round((mf - mi) * 60 * 100);
      return [[d, 1], [mi, 1], [s, 100]];
    }

    // header
    t.push(0x49, 0x49, 0x2A, 0x00);
    u32(8);

    // IFD0 - sirf GPS pointer
    u16(1);
    u16(0x8825); u16(4); u32(1); u32(GPS_IFD);
    u32(0);

    // GPS IFD
    u16(4);
    u16(0x0001); u16(2); u32(2); t.push((lat >= 0 ? 0x4E : 0x53), 0, 0, 0);   // N / S
    u16(0x0002); u16(5); u32(3); u32(DATA);                                   // latitude  (3 rationals)
    u16(0x0003); u16(2); u32(2); t.push((lng >= 0 ? 0x45 : 0x57), 0, 0, 0);   // E / W
    u16(0x0004); u16(5); u32(3); u32(DATA + 24);                              // longitude (3 rationals)
    u32(0);

    // rational values: lat + lng
    var vals = dms(lat).concat(dms(lng));
    for (var i = 0; i < vals.length; i++) { u32(vals[i][0]); u32(vals[i][1]); }

    // APP1 segment: "Exif\0\0" + TIFF block
    var app1 = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00].concat(t);
    var segLen = app1.length + 2;
    if (segLen > 65533) return null;

    var out = bytes.slice(0, pos);
    out.push(0xFF, 0xE1, (segLen >> 8) & 0xFF, segLen & 0xFF);
    out = out.concat(app1, bytes.slice(pos));
    return out;
  } catch (e) {
    return null;
  }
}

function savePhoto_(payload) {
  if (!payload || !payload.data) return '';
  var parts = String(payload.data).split(',');
  var meta = parts[0];
  var b64 = parts[1];
  if (!b64) return '';
  var type = /:(.*?);/.exec(meta);
  type = type ? type[1] : 'image/jpeg';

  // GPS ko photo ke andar (EXIF) bhi likhte hain - photo app me kholne par location dikhti hai
  if (payload.lat != null && payload.lng != null && type.indexOf('jpeg') >= 0) {
    var text = Utilities.base64Decode(Utilities.base64Encode(b64));
    var withExif = addGpsExif_(text, Number(payload.lat), Number(payload.lng), payload.comment || '');
    if (withExif) b64 = Utilities.base64Encode(withExif);
  }

  var bytes = Utilities.base64Decode(b64);
  var blob = Utilities.newBlob(bytes, type, payload.name || ('photo_' + Date.now() + '.jpg'));

  var latest = '';
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);

  // poori photo Drive me
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { /* domain may block link sharing - keep private */ }
  latest = file.getUrl();

  // chhoti thumbnail (sheet me embed karne ke liye) -> same folder
  try {
    var small = Utilities.newBlob(
      blob.getAs('image/jpeg').setQuality(35).getBytes(), 'image/jpeg', 'thumb_' + blob.getName());
    var thumb = folder.createFile(small);
    try {
      thumb.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {}
    latest = thumb.getUrl() + '\n' + latest;
  } catch (e3) { /* thumbnail failed - plain URL hi bhej do */ }

  return latest;
}

/* ------------------------------------------------------------------ GPS */
/**
 * lat/long -> readable address (best effort).
 * Google Maps key ki zarurat nahi - OpenStreetMap ka free reverse geocode use hota hai.
 * Fail ho jaye to bas "17.52, 85.31" jaisa text chala jata hai.
 */
function reverseGeocode_(lat, lng) {
  if (lat === '' || lng === '' || lat === null || lng === null) return '';
  var latN = Number(lat), lngN = Number(lng);
  if (isNaN(latN) || isNaN(lngN)) return '';
  try {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=json&zoom=16&lat=' +
      latN + '&lon=' + lngN;
    var res = UrlFetchApp.fetch(url, {
      headers: { 'User-Agent': 'AVS-Attendance/1.2 (employee attendance app)' },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() === 200) {
      var j = JSON.parse(res.getContentText());
      if (j && j.display_name) return String(j.display_name);
    }
  } catch (e) { /* offline ya blocked - niche fallback */ }
  return latN.toFixed(5) + ', ' + lngN.toFixed(5);
}

function lat_(gps) {
  return (gps && gps.lat !== undefined && gps.lat !== '' && gps.lat !== null) ? Number(gps.lat) : '';
}
function lng_(gps) {
  return (gps && gps.lng !== undefined && gps.lng !== '' && gps.lng !== null) ? Number(gps.lng) : '';
}
function acc_(gps) {
  return (gps && gps.acc !== undefined && gps.acc !== '') ? Number(gps.acc) : '';
}

/* ------------------------------------------------------- sessions + PIN */
/**
 * Login session 6 ghante ke liye cache me rakhte hain.
 * token = random id; cache me { emp: 'AVS_JH_001'|'', admin: true|false, name: '' }
 */
var SESSION_HOURS = 6;

function token_() {
  return 'avs_' + Utilities.getUuid().replace(/-/g, '');
}

function sessionSet_(token, sess) {
  CacheService.getScriptCache().put('S:' + token, JSON.stringify(sess), SESSION_HOURS * 3600);
}

function sessionGet_(token) {
  if (!token) return null;
  var raw = CacheService.getScriptCache().get('S:' + token);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

/** PIN check - Employees!AppPIN (L/M columns) aur Admins!AppPIN (G) */
/** admin PIN match -> session object (warna null) */
function adminByPin_(pin) {
  var admins = rows_(SHEET_ADMINS);
  for (var i = 0; i < admins.length; i++) {
    var a = admins[i];
    if (String(a.AppPIN || '').trim() === String(pin) &&
        String(a.AdminStatus || 'Active').toLowerCase() !== 'inactive') {
      return { admin: true, emp: '', name: String(a.AdminName || 'Admin'), email: String(a.Email || '') };
    }
  }
  return null;
}

/** employee + PIN match -> session object (warna null) */
function employeeByPin_(pin, empId) {
  var emps = rows_(SHEET_EMPLOYEES);
  for (var j = 0; j < emps.length; j++) {
    var e = emps[j];
    if (empId && String(e.EmployeeID) !== String(empId)) continue;
    if (!String(e.AppPIN || '').trim()) continue;
    if (String(e.AppPIN).trim() !== String(pin)) continue;
    if (String(e.EmploymentStatus || 'Active').toLowerCase() === 'inactive') {
      throw new Error('Ye employee Inactive hai. Admin se baat karein.');
    }
    return {
      admin: false,
      emp: String(e.EmployeeID),
      name: String(e.EmployeeName || e.EmployeeID),
      email: String(e.Email || '')
    };
  }
  return null;
}

function startSession_(sess) {
  var t = token_();
  sessionSet_(t, sess);
  if (sess.admin) touchAdmin_(sess.email);
  return { ok: true, token: t, session: sess };
}

/** naam + PIN (employee) ya sirf admin PIN */
function login(data) {
  var pin = String((data && data.pin) || '').trim();
  var empId = String((data && data.employeeId) || '').trim();
  if (!pin) throw new Error('PIN daalein.');

  var a = adminByPin_(pin);
  if (a && !empId) return startSession_(a);

  if (empId) {
    var e = employeeByPin_(pin, empId);
    if (e) return startSession_(e);
    throw new Error('Employee ya PIN galat hai.');
  }

  throw new Error('PIN galat hai. Pehle apna naam chuno, phir PIN daalo. (Admin sirf PIN se login karta hai.)');
}

/**
 * Sirf PIN se login - phone ke keypad se (naam chunne ki zarurat nahi).
 * Admin PIN pehle check hota hai, phir employee PIN.
 */
function loginByPin(pin) {
  pin = String(pin || '').trim();
  if (!pin) throw new Error('PIN daalein.');
  var a = adminByPin_(pin);
  if (a) return startSession_(a);
  var e = employeeByPin_(pin, '');
  if (e) return startSession_(e);
  throw new Error('PIN galat hai. Dobara try karo ya admin se naya PIN lo.');
}

/** page khulte hi purana token zinda hai ya nahi */
function resumeSession(token) {
  var s = sessionGet_(token);
  if (!s) return { ok: false };
  return { ok: true, session: s };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('S:' + token);
  return { ok: true };
}

/** admin-only kaam ke liye guard */
function mustAdmin_(token) {
  var s = sessionGet_(token);
  if (!s || !s.admin) throw new Error('Sirf admin ye kar sakta hai - admin PIN se login karo.');
  return s;
}

/* ------------------------------------------------------------------ reads */
/** Employees list + today's open rides, for the form */
function getBootstrap() {
  var employees = rows_(SHEET_EMPLOYEES)
    .filter(function (e) { return e.EmployeeID; })
    .map(function (e) {
      return {
        id: String(e.EmployeeID),
        name: String(e.EmployeeName || e.EmployeeID),
        bike: isYes_(e.HasCompanyBike),
        bikeNo: e.AssignedBikeNo ? String(e.AssignedBikeNo) : '',
        district: e.District ? String(e.District) : '',
        place: String(e.EmployeeName || '') + ' / ' + String(e.WorkLocation || ''),
        joining: normDate_(e.JoiningDate),
        active: String(e.EmploymentStatus || 'Active').toLowerCase() !== 'inactive'
      };
    });

  return {
    employees: employees,
    today: todayStr_(),
    version: APP_VERSION,
    user: userEmail_(),
    bikes: employees.filter(function (e) { return e.bike && e.active; }),
    districts: rows_('Districts')
      .filter(function (d) { return d.DistrictID && String(d.Active || 'Yes').toLowerCase() !== 'no'; })
      .map(function (d) {
        return {
          id: String(d.DistrictID),
          name: String(d.DistrictName || d.DistrictID)
        };
      })
  };
}

/** today's attendance + bike rows, for the "Aaj ka report" tab */
function getToday() {
  var today = todayStr_();
  var att = rows_(SHEET_ATTENDANCE)
    .filter(function (r) { return tzDate_(r.AttendanceDate) === today; })
    .map(function (r) {
      return {
        emp: String(r.EmployeeID),
        status: String(r.AttendanceStatus),
        note: r.ReasonOrNote ? String(r.ReasonOrNote) : '',
        photo: r.PhotoProof ? String(r.PhotoProof) : '',
        total: r.TotalDistance || '',
        lat: r.GPSLat === '' || r.GPSLat === undefined ? '' : r.GPSLat,
        lng: r.GPSLong === '' || r.GPSLong === undefined ? '' : r.GPSLong,
        address: r.GPSAddress ? String(r.GPSAddress) : '',
        accuracy: r.GPSAccuracy ? String(r.GPSAccuracy) : ''
      };
    });

  var bikes = rows_(SHEET_BIKE)
    .filter(function (r) { return tzDate_(r.ReadingDate) === today; })
    .map(function (r) {
      return {
        row: r._row,
        emp: String(r.EmployeeID),
        bikeNo: String(r.BikeNumber || ''),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        closed: r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined
      };
    });

  return { today: today, attendance: att, bikes: bikes };
}

/* ------------------------------------------------------------------ writes */
function saveAttendance(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Employee select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apni hi attendance laga sakte hain (' + sess.emp + ').');
    }
    // admin purani date par manual entry kar sakta hai, baaki aaj hi
    var today = (sess.admin && data.date) ? normDate_(data.date) : todayStr_();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error('Date galat hai (yyyy-mm-dd).');

    var emp = rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmployeeID) === String(data.employeeId);
    })[0];
    if (emp && String(emp.EmploymentStatus || 'Active').toLowerCase() === 'inactive') {
      throw new Error('Ye employee Inactive hai - attendance nahi lag sakti.');
    }

    // duplicate guard: same employee + same date
    var dup = rows_(SHEET_ATTENDANCE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) && tzDate_(r.AttendanceDate) === today;
    });
    if (dup.length) {
      throw new Error('Aaj ki attendance pehle se lagi hai (' + data.employeeId + '). Dobara nahi ho sakti.');
    }

    // GPS + readable address (selfie ke saath location bhi save hoti hai)
    var lat = lat_(data.gps), lng = lng_(data.gps), acc = acc_(data.gps);

    // employee ke liye selfie + GPS dono server par bhi zaroori (client bypass na ho)
    if (!sess.admin) {
      if (!data.photo) throw new Error('Selfie zaroori hai - photo ke bina attendance save nahi hoti.');
      if (lat === '' || lng === '') throw new Error('GPS location zaroori hai - "Meri location lo" dabao.');
    }
    var address = '';
    if (lat !== '' && lng !== '') {
      address = (data.address && String(data.address).trim()) ? String(data.address).trim()
                                                             : reverseGeocode_(lat, lng);
    }

    var photoUrl = savePhoto_({
      data: data.photo,
      name: 'attendance_' + data.employeeId + '_' + today,
      lat: lat === '' ? null : lat,
      lng: lng === '' ? null : lng,
      comment: address ? ('Selfie attendance - ' + address) : 'Selfie attendance'
    });

    var morning = data.morningMeter === '' || data.morningMeter === null ? '' : Number(data.morningMeter);
    var evening = data.eveningMeter === '' || data.eveningMeter === null ? '' : Number(data.eveningMeter);
    var total = (morning !== '' && evening !== '' && evening >= morning)
      ? Math.round((evening - morning) * 100) / 100 : 0;

    var sheet = sheet_(SHEET_ATTENDANCE);
    var head = headers_(SHEET_ATTENDANCE);
    var row = head.map(function (h) {
      switch (h) {
        case 'AttendanceID': return uniqueId_('ATT_');
        case 'AttendanceDate': return today;
        case 'EmployeeID': return data.employeeId;
        case 'AttendanceStatus': return data.status || 'Present';
        case 'EntryMode': return sess.admin ? (data.entryMode || 'Admin Manual') : 'App Entry';
        case 'MarkedByEmail': return sess.email || userEmail_();
        case 'EntryTimestamp': return now_();
        case 'ReasonOrNote': return data.note || '';
        case 'PhotoProof': return photoUrl;
        case 'MorningMeterReading': return morning;
        case 'MorningMeterPhoto': return photoUrl;
        case 'EveningMeterReading': return evening;
        case 'EveningMeterPhoto': return '';
        case 'TotalDistance': return total;
        case 'GPSLat': return lat;
        case 'GPSLong': return lng;
        case 'GPSAccuracy': return acc;
        case 'GPSAddress': return address;
        default: return '';
      }
    });
    sheet.appendRow(row);
    if (sess.admin) touchAdmin_(sess.email);
    return { ok: true, total: total, photo: photoUrl, today: today, address: address };
  } finally {
    lock.releaseLock();
  }
}

function saveBikeMorning(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apna hi bike log bhar sakte hain.');
    }
    var today = todayStr_();

    var rider = rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmployeeID) === String(data.employeeId);
    })[0];
    if (rider && !isYes_(rider.HasCompanyBike)) {
      throw new Error('Is employee ke paas company bike nahi hai (HasCompanyBike = No).');
    }

    var dup = rows_(SHEET_BIKE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) && tzDate_(r.ReadingDate) === today;
    });
    if (dup.length) throw new Error('Aaj ka bike log pehle se hai. Shaam me wahi row kholein.');

    var photoUrl = savePhoto_({ data: data.photo, name: 'bike_morning_' + data.employeeId + '_' + today });
    var gps = '';
    if (data.gps && data.gps.lat) gps = data.gps.lat + ',' + data.gps.lng;

    var sheet = sheet_(SHEET_BIKE);
    var head = headers_(SHEET_BIKE);
    var row = head.map(function (h) {
      switch (h) {
        case 'ReadingID': return uniqueId_('BR_');
        case 'ReadingDate': return today;
        case 'EmployeeID': return data.employeeId;
        case 'BikeNumber': return data.bikeNo || '';
        case 'MorningMeterReading': return data.morningMeter === '' ? '' : Number(data.morningMeter);
        case 'MorningMeterPhoto': return photoUrl;
        case 'MorningGPS': return gps;
        case 'TotalDistance': return 0;
        case 'FuelAmount': return data.fuel === '' || data.fuel === undefined ? '' : Number(data.fuel);
        case 'PurposeOrRoute': return data.route || '';
        case 'MarkedByEmail': return sess.email || userEmail_();
        case 'EntryTimestamp': return now_();
        case 'ApprovalStatus': return 'Pending';
        case 'Notes': return data.notes || '';
        default: return '';
      }
    });
    sheet.appendRow(row);
    if (sess.admin) touchAdmin_(sess.email);
    return { ok: true, photo: photoUrl, today: today };
  } finally {
    lock.releaseLock();
  }
}

/** night closing: update today's row for this rider */
function saveBikeEvening(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apna hi bike log close kar sakte hain.');
    }
    var today = todayStr_();
    var open = rows_(SHEET_BIKE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) &&
        tzDate_(r.ReadingDate) === today;
    });
    if (!open.length) throw new Error('Aaj ka morning log nahi mila. Pehle morning entry karein.');

    var rec = open[0];
    var morning = Number(rec.MorningMeterReading);
    var evening = Number(data.eveningMeter);
    if (isNaN(evening)) throw new Error('Evening reading number me daalein.');
    if (!isNaN(morning) && evening < morning) {
      throw new Error('Evening reading morning (' + morning + ') se chhoti nahi ho sakti.');
    }
    var total = Math.round((evening - morning) * 100) / 100;

    var photoUrl = data.photo ? savePhoto_({ data: data.photo, name: 'bike_evening_' + data.employeeId + '_' + today }) : '';
    var gps = data.gps && data.gps.lat ? (data.gps.lat + ',' + data.gps.lng) : '';

    var sh = sheet_(SHEET_BIKE);
    if (evening) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningMeterReading')).setValue(evening);
    if (photoUrl) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningMeterPhoto')).setValue(photoUrl);
    if (gps) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningGPS')).setValue(gps);
    sh.getRange(rec._row, col_(SHEET_BIKE, 'TotalDistance')).setValue(total);
    if (data.notes) sh.getRange(rec._row, col_(SHEET_BIKE, 'Notes')).setValue(data.notes);
    if (data.fuel !== undefined && data.fuel !== '') {
      sh.getRange(rec._row, col_(SHEET_BIKE, 'FuelAmount')).setValue(Number(data.fuel));
    }

    return { ok: true, total: total, photo: photoUrl, morning: morning, today: today };
  } finally {
    lock.releaseLock();
  }
}


/* ================================================== ADMIN: dashboard */
/** Mahine ka summary + district chart data (sirf admin) */
function getDashboard(token, month) {
  mustAdmin_(token);

  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');
  var att = rows_(SHEET_ATTENDANCE).filter(function (r) {
    return String(normDate_(r.AttendanceDate)).indexOf(ym) === 0;
  });
  var bikes = rows_(SHEET_BIKE).filter(function (r) {
    return String(normDate_(r.ReadingDate)).indexOf(ym) === 0;
  });

  // employee -> district
  var empMap = {};
  var distName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empMap[String(e.EmployeeID)] = String(e.District || ''); });
  rows_('Districts').forEach(function (d) { distName[String(d.DistrictID)] = String(d.DistrictName || d.DistrictID); });

  // status counts
  var statusCount = {};
  att.forEach(function (r) {
    var s = String(r.AttendanceStatus || '');
    statusCount[s] = (statusCount[s] || 0) + 1;
  });

  // district x status  (chart ke liye)
  var district = {};
  att.forEach(function (r) {
    var dId = empMap[String(r.EmployeeID)] || '(none)';
    var dName = distName[dId] || dId;
    if (!district[dName]) district[dName] = {};
    var st = String(r.AttendanceStatus || '');
    district[dName][st] = (district[dName][st] || 0) + 1;
  });

  // bike total km
  var totalKm = 0, pendingClose = 0, pendingVerify = 0;
  bikes.forEach(function (r) {
    totalKm += Number(r.TotalDistance || 0);
    var closed = r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined;
    if (!closed) pendingClose++;
    if (String(r.ApprovalStatus || 'Pending') === 'Pending') pendingVerify++;
  });

  var today = todayStr_();
  var todayRows = att.filter(function (r) { return normDate_(r.AttendanceDate) === today; });

  return {
    month: ym,
    totals: {
      entries: att.length,
      today: todayRows.length,
      present: statusCount['Present'] || 0,
      absent: statusCount['Absent'] || 0,
      leave: statusCount['Approved Leave'] || 0,
      halfday: statusCount['Half Day'] || 0,
      bikeRows: bikes.length,
      totalKm: Math.round(totalKm * 100) / 100,
      pendingClose: pendingClose,
      pendingVerify: pendingVerify
    },
    statusCount: statusCount,
    district: district,
    staff: rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmploymentStatus || 'Active').toLowerCase() !== 'inactive';
    }).length
  };
}

/* ================================================== A3: bike approval */
function getPendingBikes(token) {
  mustAdmin_(token);
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });
  return rows_(SHEET_BIKE)
    .filter(function (r) { return String(r.ApprovalStatus || 'Pending') === 'Pending'; })
    .map(function (r) {
      return {
        row: r._row,
        emp: String(r.EmployeeID),
        name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
        date: normDate_(r.ReadingDate),
        bikeNo: String(r.BikeNumber || ''),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        route: String(r.PurposeOrRoute || ''),
        photo: String(r.MorningMeterPhoto || '').split('\n').pop(),
        closed: r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined
      };
    })
    .reverse()
    .slice(0, 100);
}

function setBikeApproval(token, row, status, note) {
  mustAdmin_(token);
  if (['Verified', 'Rejected', 'Pending'].indexOf(status) < 0) throw new Error('Status galat hai.');
  var sh = sheet_(SHEET_BIKE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  sh.getRange(r, col_(SHEET_BIKE, 'ApprovalStatus')).setValue(status);
  if (note) {
    var cur = sh.getRange(r, col_(SHEET_BIKE, 'Notes')).getValue();
    sh.getRange(r, col_(SHEET_BIKE, 'Notes')).setValue((cur ? cur + ' | ' : '') + status + ': ' + note);
  }
  return { ok: true, status: status };
}

/* ================================================== B: leave requests */
function submitLeave(token, data) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire - dobara login karo.');
  if (!data || !data.leaveType || !data.startDate || !data.endDate) throw new Error('Leave type, start aur end date daalein.');
  if (String(data.endDate) < String(data.startDate)) throw new Error('End date start date se pehle nahi ho sakti.');
  var emp = sess.admin ? String(data.employeeId || '') : String(sess.emp || '');
  if (!emp) throw new Error('Employee chuno.');

  var sheet = sheet_(SHEET_LEAVE);
  var head = headers_(SHEET_LEAVE);
  var row = head.map(function (h) {
    switch (h) {
      case 'LeaveRequestID': return 'LV_' + Utilities.getUuid().replace(/-/g, '').substring(0, 10).toUpperCase();
      case 'EmployeeID': return emp;
      case 'LeaveType': return data.leaveType;
      case 'StartDate': return data.startDate;
      case 'EndDate': return data.endDate;
      case 'Reason': return data.reason || '';
      case 'RequestStatus': return 'Pending';
      case 'ApproverEmail': return '';
      case 'DecisionDate': return '';
      case 'AdminNote': return '';
      default: return '';
    }
  });
  sheet.appendRow(row);
  return { ok: true };
}

function getLeaves(token) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire - dobara login karo.');
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });

  var list = rows_(SHEET_LEAVE).map(function (r) {
    return {
      row: r._row,
      id: String(r.LeaveRequestID || ''),
      emp: String(r.EmployeeID),
      name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
      type: String(r.LeaveType || ''),
      start: normDate_(r.StartDate),
      end: normDate_(r.EndDate),
      reason: String(r.Reason || ''),
      status: String(r.RequestStatus || 'Pending'),
      note: String(r.AdminNote || '')
    };
  });

  if (!sess.admin) list = list.filter(function (x) { return x.emp === sess.emp; });
  return { admin: !!sess.admin, leaves: list.reverse().slice(0, 200) };
}

function decideLeave(token, row, status, note) {
  var sess = mustAdmin_(token);
  if (['Approved', 'Rejected', 'Pending'].indexOf(status) < 0) throw new Error('Status galat hai.');
  var sh = sheet_(SHEET_LEAVE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  sh.getRange(r, col_(SHEET_LEAVE, 'RequestStatus')).setValue(status);
  sh.getRange(r, col_(SHEET_LEAVE, 'ApproverEmail')).setValue(sess.email || '');
  sh.getRange(r, col_(SHEET_LEAVE, 'DecisionDate')).setValue(todayStr_());
  if (note) sh.getRange(r, col_(SHEET_LEAVE, 'AdminNote')).setValue(note);

  // Approved leave -> agar us date me attendance absent hai to approve leave kar do
  if (status === 'Approved') {
    try {
      var lv = rows_(SHEET_LEAVE).filter(function (x) { return x._row === r; })[0];
      if (lv) {
        var emp = String(lv.EmployeeID);
        var s0 = normDate_(lv.StartDate), e0 = normDate_(lv.EndDate);
        var att = sheet_(SHEET_ATTENDANCE);
        var arows = rows_(SHEET_ATTENDANCE);
        arows.forEach(function (a) {
          var d = normDate_(a.AttendanceDate);
          if (String(a.EmployeeID) === emp && d >= s0 && d <= e0 &&
              ['Absent', 'Present', 'Half Day'].indexOf(String(a.AttendanceStatus)) >= 0) {
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'AttendanceStatus')).setValue('Approved Leave');
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'EntryMode')).setValue('Correction');
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'ReasonOrNote'))
               .setValue('Leave approved (' + String(lv.LeaveType || '') + ')');
          }
        });
      }
    } catch (e) { /* leave apply ho gayi, attendance sync fail hua - report me dikhega */ }
  }
  return { ok: true, status: status };
}

/* ================================================== B: holidays */
function getHolidays() {
  var tz = Session.getScriptTimeZone();
  return rows_('Holidays')
    .filter(function (h) { return h.HolidayDate; })
    .map(function (h) {
      return {
        date: normDate_(h.HolidayDate),
        name: String(h.HolidayName || ''),
        type: String(h.HolidayType || ''),
        working: isYes_(h.IsWorkingDay),
        notes: String(h.Notes || '')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .slice(0, 60);
}

/* ================================================== B: admin corrections */
/** admin ke liye mahine ki attendance list (edit karne ke liye) */
function getMonthAttendance(token, month, employeeId) {
  mustAdmin_(token);
  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });

  return rows_(SHEET_ATTENDANCE)
    .filter(function (r) {
      var d = normDate_(r.AttendanceDate);
      return d.indexOf(ym) === 0 && (!employeeId || String(r.EmployeeID) === String(employeeId));
    })
    .map(function (r) {
      return {
        row: r._row,
        date: normDate_(r.AttendanceDate),
        emp: String(r.EmployeeID),
        name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
        status: String(r.AttendanceStatus || ''),
        mode: String(r.EntryMode || ''),
        total: r.TotalDistance,
        note: String(r.ReasonOrNote || '')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; })
    .slice(0, 300);
}

/** admin ek row ki attendance theek kare */
function correctAttendance(token, row, status, note) {
  mustAdmin_(token);
  var sh = sheet_(SHEET_ATTENDANCE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  if (status) sh.getRange(r, col_(SHEET_ATTENDANCE, 'AttendanceStatus')).setValue(status);
  sh.getRange(r, col_(SHEET_ATTENDANCE, 'EntryMode')).setValue('Correction');
  if (note !== undefined && note !== null) {
    sh.getRange(r, col_(SHEET_ATTENDANCE, 'ReasonOrNote')).setValue(note);
  }
  return { ok: true };
}

/* ================================================== self-service (employee) */
/**
 * Mahine ke special days: Holidays (HolidayDate) + Sunday.
 * { '2026-12-06': 'Sunday', '2026-01-26': 'Republic Day' }
 */
function specialDays_(ym) {
  var out = {};
  try {
    rows_(SHEET_HOLIDAYS).forEach(function (h) {
      var d = normDate_(h.HolidayDate);
      if (!d || String(d).indexOf(ym) !== 0) return;
      if (String(h.IsWorkingDay || 'No').toLowerCase() === 'yes') return; // working day = normal din
      out[d] = String(h.HolidayName || h.HolidayType || 'Holiday');
    });
  } catch (e) { /* Holidays tab na ho to chalta hai */ }

  var parts = String(ym).split('-');
  var y = Number(parts[0]), m = Number(parts[1]);
  if (y && m) {
    var days = new Date(y, m, 0).getDate();
    for (var d = 1; d <= days; d++) {
      if (new Date(y, m - 1, d).getDay() === 0) {   // 0 = Sunday
        var key = ym + '-' + ('0' + d).slice(-2);
        if (!out[key]) out[key] = 'Sunday';
      }
    }
  }
  return out;
}

/** Mera mahina: apni attendance + bike + leaves + summary (employee bhi dekh sakta hai) */
function getMyMonth(token, month, employeeId) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
  var empId = sess.admin ? String(employeeId || '') : String(sess.emp || '');
  if (!empId) throw new Error('Employee select karein.');

  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');

  var special = specialDays_(ym);
  var att = rows_(SHEET_ATTENDANCE)
    .filter(function (r) {
      return tzDate_(r.AttendanceDate).indexOf(ym) === 0 && String(r.EmployeeID) === empId;
    })
    .map(function (r) {
      return {
        date: tzDate_(r.AttendanceDate),
        status: String(r.AttendanceStatus || ''),
        mode: String(r.EntryMode || ''),
        total: r.TotalDistance,
        note: String(r.ReasonOrNote || '')
      };
    });
  var marked = {};
  att.forEach(function (a) { marked[a.date] = a; });

  // kitne din (aaj tak) nikal gaye
  var parts = String(ym).split('-');
  var y = Number(parts[0]), m = Number(parts[1]);
  var todayKey = todayStr_();
  var isThisMonth = todayKey.indexOf(ym) === 0;
  var lastDay = isThisMonth ? Number(todayKey.substring(8, 10)) : new Date(y, m, 0).getDate();

  var summary = { present: 0, absent: 0, leave: 0, halfday: 0, other: 0, km: 0, workdays: 0 };
  var days = [];
  for (var d = 1; d <= lastDay; d++) {
    var key = ym + '-' + ('0' + d).slice(-2);
    var rec = marked[key];
    var sp = special[key];
    var row = { date: key, day: d, status: '', special: sp || '', marked: !!rec, total: rec ? rec.total : '' };

    if (rec) {
      row.status = rec.status;
      if (/^present$/i.test(rec.status) || /sunday duty|holiday duty/i.test(rec.status)) summary.present++;
      else if (/absent/i.test(rec.status)) summary.absent++;
      else if (/leave/i.test(rec.status)) summary.leave++;
      else if (/half/i.test(rec.status)) summary.halfday++;
      else summary.other++;
      if (rec.total !== '' && rec.total !== null && rec.total !== undefined) summary.km += Number(rec.total || 0);
    } else if (sp && sp !== 'Sunday') {
      row.status = 'Holiday';
    } else if (sp === 'Sunday') {
      row.status = 'Sunday';
    } else {
      row.status = 'Not marked';
      summary.workdays++;
    }
    days.push(row);
  }

  var bikes = rows_(SHEET_BIKE)
    .filter(function (r) {
      return tzDate_(r.ReadingDate).indexOf(ym) === 0 && String(r.EmployeeID) === empId;
    })
    .map(function (r) {
      return {
        date: tzDate_(r.ReadingDate),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        fuel: r.FuelAmount,
        approval: String(r.ApprovalStatus || 'Pending')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });

  var bikeKm = 0;
  bikes.forEach(function (b) { bikeKm += Number(b.total || 0); });

  var leaves = rows_(SHEET_LEAVE)
    .filter(function (r) { return String(r.EmployeeID) === empId; })
    .map(function (r) {
      return {
        row: r._row,
        type: String(r.LeaveType || ''),
        start: normDate_(r.StartDate),
        end: normDate_(r.EndDate),
        status: String(r.RequestStatus || 'Pending'),
        reason: String(r.Reason || ''),
        note: String(r.AdminNote || '')
      };
    })
    .reverse();

  var emp = rows_(SHEET_EMPLOYEES).filter(function (e) { return String(e.EmployeeID) === empId; })[0] || {};

  return {
    month: ym,
    employeeId: empId,
    name: String(emp.EmployeeName || empId),
    district: String(emp.District || ''),
    bike: isYes_(emp.HasCompanyBike),
    bikeNo: String(emp.AssignedBikeNo || ''),
    days: days,
    summary: summary,
    bikeKm: Math.round(bikeKm * 100) / 100,
    bikes: bikes,
    leaves: leaves
  };
}

/** Saal bhar ka Total KM (mahina-wise) */
function getMyYear(token, employeeId) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya.');
  var empId = sess.admin ? String(employeeId || '') : String(sess.emp || '');
  if (!empId) throw new Error('Employee select karein.');
  var year = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy');
  var out = [];
  for (var m = 1; m <= 12; m++) {
    out.push({ month: year + '-' + ('0' + m).slice(-2), km: 0 });
  }
  var idx = {};
  out.forEach(function (o, i) { idx[o.month] = i; });

  rows_(SHEET_BIKE).forEach(function (r) {
    if (String(r.EmployeeID) !== empId) return;
    var d = tzDate_(r.ReadingDate);
    if (String(d).indexOf(year) !== 0) return;
    var i = idx[String(d).substring(0, 7)];
    if (i === undefined) return;
    out[i].km += Number(r.TotalDistance || 0);
  });
  out.forEach(function (o) { o.km = Math.round(o.km * 100) / 100; });

  var total = 0;
  out.forEach(function (o) { total += o.km; });
  return { year: year, months: out, total: Math.round(total * 100) / 100 };
}

/** employee khud apna PIN badal sakta hai (admin apna admin PIN nahi) */
function changeMyPin(token, oldPin, newPin) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya - dobara login karo.');
  newPin = String(newPin || '').trim();
  if (!/^\d{4,6}$/.test(newPin)) throw new Error('Naya PIN 4 se 6 ank ka number hona chahiye.');

  var sheetName, pinCol, idCol, idVal;
  if (sess.admin) {
    // admin PIN sheet me manually badalta hai (safety)
    throw new Error('Admin PIN sheet se badalta hai: Admins tab > AppPIN column.');
  }
  sheetName = SHEET_EMPLOYEES;
  idVal = String(sess.emp);
  var sh = sheet_(sheetName);
  var idColNum = col_(sheetName, 'EmployeeID');
  var pinColNum = col_(sheetName, 'AppPIN');
  var values = sh.getDataRange().getValues();
  var found = -1;
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idColNum - 1]) === idVal) { found = r + 1; break; }
  }
  if (found < 0) throw new Error('Employee row nahi mili.');
  var current = String(values[found - 1][pinColNum - 1] || '').trim();
  if (current && String(oldPin || '').trim() !== current) throw new Error('Purana PIN galat hai.');
  sh.getRange(found, pinColNum).setValue(newPin);
  return { ok: true };
}

/* ------------------------------------------------------------------ web app */
/**
 * Poora app EK hi file me hai - HTML neeche INDEX_HTML variable me hai.
 * Isliye naya HTML file banane ki zarurat nahi: sirf ye file paste karo.
 */
function doGet() {
  return HtmlService.createHtmlOutput(INDEX_HTML)
    .setTitle('AVS Employee Attendance')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
