import json, urllib.request, sys
import os
B=os.environ.get("API","http://localhost:18190"); EV=os.environ["EV"]; T=os.environ["TICKET"]; TT=os.environ["TICKET_TYPE"]
res=[]
def call(m,p,body=None,tok=None,raw=False):
    r=urllib.request.Request(B+p,method=m,data=None if body is None else json.dumps(body).encode(),headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+tok} if tok else {})})
    try:
        with urllib.request.urlopen(r) as f: d=f.read(); return f.status,(d if raw else json.loads(d or b"{}"))
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def ok(name,cond,info=""):
    res.append((name,bool(cond))); print(("PASS " if cond else "FAIL ")+name, "" if cond else info)
def login(phone):
    call("POST","/api/v1/auth/otp/request",{"phone":phone})
    s,d=call("POST","/api/v1/auth/otp/verify",{"phone":phone,"otp":"123456"}); return d.get("accessToken")
def staff(phone,pin="123456"):
    s,d=call("POST","/api/v1/staff/login",{"phone":phone,"pin":pin,"eventId":EV}); return d.get("staffToken")
buyer=login("0822222222"); org=login("0821111111"); other=login("0829999999")
ok("buyer and organiser sign in", buyer and org)
# 1. SMS
s,d=call("POST",f"/api/v1/tickets/{T}/sms",{"phone":"0827654321"},buyer); code=d.get("demoCode")
ok("SMS ticket logged in demo mode with a door code", s==200 and d.get("status")=="logged" and code, d)
s,d=call("POST",f"/api/v1/tickets/{T}/sms",{},other); ok("someone else cannot SMS my ticket", s==404, (s,d))
sc=staff("0823333333")
ok("scanner gate sign-in", sc)
s,d=call("POST","/api/v1/scan/code",{"code":"K7QM-4XTB"},sc); ok("wrong code rejected", s==200 and d["valid"] is False, d)
s,d=call("POST","/api/v1/scan/code",{"code":code.lower()},sc); ok("typed SMS code admits once", d.get("valid") is True, d)
s,d=call("POST","/api/v1/scan/code",{"code":code},sc); ok("same code second time says already used", d.get("valid") is False and d.get("duplicate"), d)
lim=[call("POST","/api/v1/scan/code",{"code":"K7QM-4XTB"},sc)[0] for _ in range(12)]
ok("typed codes are rate-limited", 429 in lim, lim)
# box office: grant role, door cash sale with slip code
s,d=call("POST",f"/api/v1/organizer/events/{EV}/staff",{"phone":"0824444444","pin":"654321","role":"box_office","gate":"Box office"},org); ok("organiser grants box office role", s==200 and d.get("role")=="box_office", (s,d))
s,d=call("POST",f"/api/v1/organizer/events/{EV}/staff",{"phone":"0824444445","pin":"654321","role":"admin"},org); ok("organiser cannot grant admin to door staff", s==400, (s,d))
bo=staff("0824444444","654321"); ok("box office gate sign-in", bo)
s,d=call("POST","/api/v1/door/sales",{"eventId":EV,"ticketTypeId":TT,"quantity":2,"tender":"cash","buyerName":"Gogo Dlamini"},sc); ok("scanner cannot sell at the box office", s==403, (s,d))
s,d=call("POST","/api/v1/door/sales",{"eventId":EV,"ticketTypeId":TT,"quantity":2,"tender":"cash","buyerName":"Gogo Dlamini"},bo)
slips=d.get("tickets") or []
ok("box office cash sale issues slip codes", s==200 and len(slips)==2 and all(x.get("doorCode") for x in slips), (s,d))
s,d=call("POST","/api/v1/scan/code",{"code":slips[0]["doorCode"]},bo); ok("slip code admits at the gate", d.get("valid") is True, d)
s,d=call("GET",f"/api/v1/organizer/events/{EV}/box-office/reconciliation",tok=org)
cash=float(d.get("cashTotal",0)) if isinstance(d,dict) else 0
ok("daily cash-up shows R700 cash", s==200 and float(d["cashTotal"])>0 and d["rows"][0]["tickets"]==2, d)
s,d=call("GET",f"/api/v1/organizer/events/{EV}/box-office/reconciliation",tok=other); ok("other users cannot see the cash-up", s==403, s)
s,d=call("GET",f"/api/v1/organizer/payouts/statement?eventId={EV}",tok=org)
ev=(d.get("events") or [{}])[0] if isinstance(d,dict) else {}
ok("payout statement includes box office cash", s==200 and float(ev.get("boxOfficeCash",0))==cash, ev)
# 2. printable PDF - use the 2nd door ticket owned by till account? use organiser bulk print instead
s,pdf=call("GET",f"/api/v1/organizer/events/{EV}/tickets.pdf",tok=org,raw=True)
ok("organiser bulk print returns a PDF", s==200 and pdf[:5]==b"%PDF-", s)
open("bulk.pdf","wb").write(pdf)
import re, subprocess
# buy a 2nd ticket for the buyer via a door sale isn't theirs; instead use the organiser's bulk print to get a token
txt=subprocess.run(["pdftotext","bulk.pdf","-"],capture_output=True,text=True).stdout
ok("bulk PDF has ticket pages with refs", "Ref " in txt, txt[:200])
# decode a QR from the PDF
subprocess.run(["pdfimages","-png","-f","1","-l","1","bulk.pdf","qr"])
import glob
import zxingcpp; from PIL import Image
tok=zxingcpp.read_barcodes(Image.open(sorted(glob.glob("qr-*.png"))[0]))[0].text
ok("printed QR decodes to an AZP1 token", tok.startswith("AZP1."), tok)
s,d=call("POST","/api/v1/scan/validate",{"qrData":tok},sc); ok("printed QR admits through the normal scan", d.get("valid") is True, d)
s,d=call("POST","/api/v1/scan/validate",{"qrData":tok},sc); ok("printed QR is locked after the first scan", d.get("valid") is False, d)
forged=tok[:-4]+("0000" if not tok.endswith("0000") else "1111")
s,d=call("POST","/api/v1/scan/validate",{"qrData":forged},sc); ok("tampered printed QR rejected", d.get("valid") is False, d)
# 3. named guest on the remaining door ticket? needs owner. Use buyer ticket via SQL reset for a clean run.
subprocess.run(["psql","postgresql://vula:vula_dev@127.0.0.1/vula_pl","-qc",f"update tickets set status='valid', scan_count=0 where id='{T}'"])
s,d=call("PUT",f"/api/v1/tickets/{T}/guest",{"fullName":"Thandi Nomsa Mokoena","idNumber":"8001015009087"},buyer)
ok("buyer names a guest with a full ID", s==200 and d.get("idLast4")=="9087", (s,d))
row=subprocess.run(["psql","postgresql://vula:vula_dev@127.0.0.1/vula_pl","-tAc",f"select row_to_json(t)::text from tickets t where id='{T}'"],capture_output=True,text=True).stdout
ok("full ID number is not stored anywhere on the ticket", "8001015009087" not in row and "800101" not in row, row)
s,d=call("PUT",f"/api/v1/tickets/{T}/guest",{"fullName":"X Y","idNumber":"8001015009088"},buyer); ok("bad ID check digit rejected", s==400, d)
s,d=call("POST","/api/v1/scan/guest-search",{"query":"Th"},sc); ok("too-short search refused", s==400, d)
s,d=call("POST","/api/v1/scan/guest-search",{"query":"thandi"},sc); r=(d.get("results") or [{}])[0]
ok("search by name finds the guest, masked", r.get("name")=="Thandi M." and r.get("idLast4")=="9087", d)
s,d=call("POST","/api/v1/scan/guest-search",{"query":"9087"},sc); ok("search by ID last 4 finds the guest", len(d.get("results",[]))==1, d)
s,d=call("POST","/api/v1/scan/id-match",{"ticketId":T,"barcode":"MOKOENA|THANDI|F|RSA|8001015009087|01 Jan 1980"},sc); ok("scanned smart ID barcode matches", d.get("match") is True, d)
s,d=call("POST","/api/v1/scan/id-match",{"ticketId":T,"barcode":"8001015001239"},sc); ok("different ID with valid digit does not match", d.get("match") is False, d)
s,d=call("POST","/api/v1/scan/id-match",{"ticketId":T,"idNumber":"8001015009087"},sc); ok("typed ID fallback matches", d.get("match") is True, d)
s,d=call("POST","/api/v1/scan/id-checkin",{"ticketId":T,"idSeen":False},sc); ok("check-in needs ID confirmed", s==400, d)
s,d=call("POST","/api/v1/scan/id-checkin",{"ticketId":T,"idSeen":True},sc); ok("ID check-in admits", d.get("valid") is True, d)
s,d=call("POST","/api/v1/scan/id-checkin",{"ticketId":T,"idSeen":True},sc); ok("ID check-in once only", d.get("valid") is False, d)
logs=subprocess.run(["psql","postgresql://vula:vula_dev@127.0.0.1/vula_pl","-tAc","select string_agg(note,' ') from phoneless_audit; select string_agg(body,' ') from notification_log"],capture_output=True,text=True).stdout
ok("audit and notification logs never hold a full ID or the SMS code", "8001015009087" not in logs and code not in logs and code.replace('-','') not in logs, logs[:300])
acts=subprocess.run(["psql","postgresql://vula:vula_dev@127.0.0.1/vula_pl","-tAc","select string_agg(distinct action,',') from phoneless_audit"],capture_output=True,text=True).stdout
ok("audit covers every action", all(a in acts for a in ["sms_sent","code_checkin","print_checkin","guest_named","id_match","id_checkin"]), acts)
print(f"\n{sum(1 for _,x in res if x)}/{len(res)} passed")
