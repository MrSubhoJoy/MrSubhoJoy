#!/usr/bin/env python3
"""Code.gs + Index.html  ->  AVS_App_OneFile.gs (single file to paste in Apps Script)"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
code = open(os.path.join(HERE, 'Code.gs')).read()
html = open(os.path.join(HERE, 'Index.html')).read()

header = '''/**
 * ============================================================================
 *  AVS EMPLOYEE ATTENDANCE - ONE FILE APP (Google Apps Script)
 * ============================================================================
 *  KAISE LAGAYEIN:
 *   1. Sheet kholo  ->  menu: Extensions  ->  Apps Script
 *   2. Purana code (function myFunction...) SAB select karke DELETE karo
 *   3. Is poori file ka content paste karo  ->  Ctrl+S (Save)
 *   4. Deploy -> New deployment -> gear -> Web app
 *      Execute as = Me   |   Who has access = Anyone  -> Deploy -> Allow
 *   5. Web app URL phone me kholo -> Add to Home Screen
 *
 *  NOTE: HTML file alag banane ki zarurat NAHI - UI isi file ke neeche hai.
 * ============================================================================
 */

'''
# HTML ko chhote tukdon me todo taaki ek bahut lambi line na bane
# (lambi line copy-paste me tut jati hai -> "Unexpected identifier" error)
CHUNK = 1000
parts = [html[i:i + CHUNK] for i in range(0, len(html), CHUNK)]
chunk_lines = []
for i, part in enumerate(parts):
    tail = ' +' if i < len(parts) - 1 else ';'
    chunk_lines.append('  ' + json.dumps(part) + tail)
chunk_block = '\n'.join(chunk_lines)

out = header + code + '''

/* ============================================================================
 *  UI (HTML) - chhote tukdon me (lambi line nahi, isliye copy safe)
 *  Yahan se neeche kuch badalne ki zarurat nahi.
 * ==========================================================================*/
var INDEX_HTML =
''' + chunk_block + '''

/* ============================================================================
 *  END OF FILE - agar aapko ye line dikh rahi hai to poora code paste hua hai.
 *  Agar nahi dikh rahi -> Ctrl+A karke Delete, phir poora code dobara paste karo.
 * ==========================================================================*/
'''


open(os.path.join(HERE, 'AVS_App_OneFile.gs'), 'w').write(out)
print('AVS_App_OneFile.gs written:', len(out), 'bytes')
print('  lines:', out.count(chr(10)) + 1, '| longest line:', max(len(l) for l in out.split(chr(10))))
