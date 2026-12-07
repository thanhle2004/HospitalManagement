import sys,json,gzip,hashlib,importlib.util,math,statistics as st
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parents[1];ROOT=HERE.parents[2];V1=HERE.parent/'prearrival-research-v1';P2=HERE.parent/'prearrival-research-pa2';P3=HERE.parent/'prearrival-research-pa3'
spec=importlib.util.spec_from_file_location('pa2_math',P2/'analysis.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
A,B=h.A,h.B;WF=h.WORKFLOWS;PROFILES=h.PROFILES;DELAYS=h.DELAYS;SEEDS=h.SEEDS;INTERVALS=(10,30,60)
PRIMARY=('physicalWaitSeconds','p95PhysicalWaitSeconds','losSeconds','p95LosSeconds','readyToServiceSeconds')
SECONDARY=('throughputPerHour','utilizationPct','makespanSeconds','p95CompletionSeconds','commitmentImbalance','physicalQueueImbalance','stepDisagreementRate','roomDisagreementRate','roomOnlyDisagreementRate','totalIdleRoomSeconds','idleWithCommitmentsRoomSeconds','maxPhysicalQueueLength','meanPhysicalQueueLength','meanPrearrivalCount','assignmentCountGap','slowServiceFirstStartSeconds','terminalFirstStartSeconds','terminalPhysicalWaitSeconds')
load=h.load;close=h.close;ident=h.ident;cell=h.cell
def key(r):return (r['arrivalIntervalSeconds'],)+h.runkey(r)
def save(name,obj):
 p=(HERE/name).resolve();assert p.is_relative_to(HERE);p.parent.mkdir(parents=True,exist_ok=True)
 if p.suffix=='.gz':
  with p.open('wb') as f:
   with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0) as z:z.write(json.dumps(obj,separators=(',',':'),allow_nan=False).encode())
 else:p.write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n',encoding='utf-8')
def textfile(name,s):p=HERE/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(s,encoding='utf-8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def read(name):return load(HERE/name)
def csvsave(name,rows):
 import csv
 with (HERE/name).open('w',newline='',encoding='utf-8') as f:
  fields=list(dict.fromkeys(k for r in rows for k in r));w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
