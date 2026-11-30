"""
ECOSTUDY LOCAL HTTP SERVER (PYTHON 3)
Run this script to preview the EcoStudy web application:
    python server.py
"""

import http.server
import socketserver
import os
import sys
import io
import json
import re
import urllib.parse

PORT = 3000

class EcoStudyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Disable browser caching during active development
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def guess_type(self, path):
        # Ensure correct MIME type for ES modules
        if path.endswith('.js'):
            return 'application/javascript; charset=utf-8'
        elif path.endswith('.css'):
            return 'text/css; charset=utf-8'
        elif path.endswith('.html'):
            return 'text/html; charset=utf-8'
        return super().guess_type(path)

    def do_POST(self):
        parsed_url = urllib.parse.urlparse(self.path)
        if parsed_url.path == '/api/parse-excel':
            try:
                content_length = int(self.headers.get('Content-Length', 0))
                body = self.rfile.read(content_length)
                
                # Check query params for isFixed
                query = urllib.parse.parse_qs(parsed_url.query)
                is_fixed = query.get('isFixed', ['false'])[0].lower() in ['true', '1']

                import openpyxl
                wb = openpyxl.load_workbook(io.BytesIO(body), data_only=True)
                all_slots = []
                day_map = {
                    'hai': 2, 't2': 2, 'mon': 2, 'monday': 2, 'thứ 2': 2, 'thứ hai': 2,
                    'ba': 3, 't3': 3, 'tue': 3, 'tuesday': 3, 'thứ 3': 3, 'thứ ba': 3,
                    'tư': 4, 'tu': 4, 't4': 4, 'wed': 4, 'wednesday': 4, 'thứ 4': 4, 'thứ tư': 4,
                    'năm': 5, 'nam': 5, 't5': 5, 'thu': 5, 'thursday': 5, 'thứ 5': 5, 'thứ năm': 5,
                    'sáu': 6, 'sau': 6, 't6': 6, 'fri': 6, 'friday': 6, 'thứ 6': 6, 'thứ sáu': 6,
                    'bảy': 7, 'bay': 7, 't7': 7, 'sat': 7, 'saturday': 7, 'thứ 7': 7, 'thứ bảy': 7,
                    'nhật': 8, 'nhat': 8, 'cn': 8, 'sun': 8, 'sunday': 8, 'chủ nhật': 8
                }

                for name in wb.sheetnames:
                    ws = wb[name]
                    rows = list(ws.iter_rows(values_only=True))
                    if not rows: continue

                    day_cols = []
                    header_idx = -1
                    for r_idx in range(min(5, len(rows))):
                        r = rows[r_idx]
                        found = []
                        for c_idx, val in enumerate(r):
                            if not val: continue
                            vl = str(val).lower().strip()
                            for k, dn in day_map.items():
                                if k in vl:
                                    found.append((c_idx, dn, str(val).strip()))
                                    break
                        if len(found) >= 2:
                            day_cols = found
                            header_idx = r_idx
                            break

                    if len(day_cols) >= 2:
                        is_grouped = any(day_cols[i+1][0] - day_cols[i][0] > 1 for i in range(len(day_cols)-1))
                        if is_grouped:
                            for i in range(len(day_cols)):
                                sc, dn, _ = day_cols[i]
                                ec = day_cols[i+1][0] if i+1 < len(day_cols) else len(rows[header_idx])
                                for r in rows[header_idx+1:]:
                                    sub = None
                                    tm = None
                                    for c in range(sc, min(ec, len(r))):
                                        v = r[c]
                                        if not v: continue
                                        vs = str(v).strip()
                                        if re.search(r'\d{1,2}[:h]\d{2}', vs):
                                            tm = vs
                                        elif len(vs) > 1 and not sub:
                                            sub = vs
                                    if sub and tm:
                                        m = re.search(r'(\d{1,2})[:h](\d{2})', tm)
                                        if m:
                                            h, mn = int(m.group(1)), m.group(2)
                                            if 1 <= h <= 5: h += 12
                                            elif 6 <= h <= 11 and ('tối' in tm or 'bơi' in sub): h += 12
                                            st = f'{h:02d}:{mn}'
                                            et = f'{(h*60 + int(mn) + 45)//60 % 24:02d}:{(h*60 + int(mn) + 45)%60:02d}'
                                            all_slots.append({'dayOfWeek': dn, 'startTime': st, 'endTime': et, 'subject': sub, 'isFixed': is_fixed})
                        else:
                            standard_periods = {
                                1: ("07:00", "07:45"), 2: ("07:45", "08:30"), 3: ("08:45", "09:30"),
                                4: ("09:30", "10:15"), 5: ("10:15", "11:00"), 6: ("13:30", "14:15"),
                                7: ("14:20", "15:05"), 8: ("15:15", "16:00"), 9: ("16:05", "16:50"), 10: ("16:55", "17:40")
                            }
                            for r in rows[header_idx+1:]:
                                if not any(r): continue
                                time_range = None
                                for c in range(day_cols[0][0]):
                                    v = r[c]
                                    if not v: continue
                                    vs = str(v).strip()
                                    m_t = re.search(r'(\d{1,2})[:h](\d{2})\s*[-–~]\s*(\d{1,2})[:h](\d{2})', vs)
                                    if m_t:
                                        time_range = (f'{int(m_t.group(1)):02d}:{m_t.group(2)}', f'{int(m_t.group(3)):02d}:{m_t.group(4)}')
                                        break
                                    m_p = re.search(r'tiết\s*(\d{1,2})', vs, re.I)
                                    if m_p and int(m_p.group(1)) in standard_periods:
                                        time_range = standard_periods[int(m_p.group(1))]
                                        break
                                if not time_range:
                                    time_range = ("07:30" if is_fixed else "19:30", "11:30" if is_fixed else "21:00")
                                for c_idx, dn, _ in day_cols:
                                    if c_idx < len(r) and r[c_idx]:
                                        sub = str(r[c_idx]).strip()
                                        if sub and not re.search(r'^(thứ|tiết)', sub, re.I):
                                            all_slots.append({'dayOfWeek': dn, 'startTime': time_range[0], 'endTime': time_range[1], 'subject': sub, 'isFixed': is_fixed})
                    else:
                        for r in rows:
                            if not any(r): continue
                            time_str = ''
                            sub_str = ''
                            for c in r:
                                if not c: continue
                                cs = str(c).strip()
                                if re.search(r'\d{1,2}[:h]\d{2}\s*[-–~]\s*\d{1,2}[:h]\d{2}', cs):
                                    time_str = cs
                                elif len(cs) > 2 and not sub_str and not re.search(r'^(thời gian|hoạt động|thời khóa biểu|ghi chú)', cs, re.I):
                                    sub_str = cs
                            if time_str and sub_str:
                                m = re.search(r'(\d{1,2})[:h](\d{2})\s*[-–~]\s*(\d{1,2})[:h](\d{2})', time_str)
                                if m:
                                    all_slots.append({
                                        'dayOfWeek': 2,
                                        'startTime': f'{int(m.group(1)):02d}:{m.group(2)}',
                                        'endTime': f'{int(m.group(3)):02d}:{m.group(4)}',
                                        'subject': sub_str,
                                        'isFixed': is_fixed
                                    })

                resp_data = json.dumps({'success': True, 'slots': all_slots}).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(resp_data)))
                self.end_headers()
                self.wfile.write(resp_data)
                return
            except Exception as e:
                err_data = json.dumps({'success': False, 'error': str(e)}).encode('utf-8')
                self.send_response(500)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(err_data)))
                self.end_headers()
                self.wfile.write(err_data)
                return
        
        self.send_response(404)
        self.end_headers()

if __name__ == '__main__':
    web_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(web_dir)
    
    handler = EcoStudyHTTPRequestHandler
    with socketserver.TCPServer(("", PORT), handler) as httpd:
        print("=" * 60)
        print("🌱 EcoStudy Platform 2.0 is running!")
        print(f"🔗 Local URL: http://localhost:{PORT}")
        print("✨ Concept: Learn Smart. Rest Well. Grow Better.")
        print("=" * 60)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server.")
            sys.exit(0)

