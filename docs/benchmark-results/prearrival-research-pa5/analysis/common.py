import sys,json,gzip,hashlib,math,statistics as st,importlib.util
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parents[1];ROOT=HERE.parents[2];P4=HERE.parent/'prearrival-research-pa4';V1=HERE.parent/'prearrival-research-v1'
spec=importlib.util.spec_from_file_location('pa2_math',HERE.parent/'prearrival-research-pa2/analysis.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
A,B=h.A,h.B;WF=h.WORKFLOWS;PROFILES=h.PROFILES;DELAYS=h.DELAYS;INTERVALS=(150,240,450,600)
PRIMARY=('losSeconds','p95LosSeconds','physicalWaitSeconds','p95PhysicalWaitSeconds','readyToServiceSeconds')
SECONDARY=('throughputPerHour','utilizationPct','makespanSeconds','p95CompletionSeconds','commitmentImbalance','physicalQueueImbalance','stepDisagreementRate','roomDisagreementRate','roomOnlyDisagreementRate','totalIdleRoomSeconds','idleWithCommitmentsRoomSeconds','maxPhysicalQueueLength','meanPhysicalQueueLength','meanPrearrivalCount','assignmentCountGap','queueLengthP95','drainSeconds')
load=h.load;close=h.close;ident=h.ident;cell=h.cell
def key(r):return (r['arrivalIntervalSeconds'],)+h.runkey(r)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(name,obj):
 p=(HERE/name).resolve();assert p.is_relative_to(HERE);p.parent.mkdir(parents=True,exist_ok=True)
 if p.suffix=='.gz':
  with p.open('wb') as f:
   with gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as z:z.write(json.dumps(obj,separators=(',',':'),allow_nan=False).encode())
 else:p.write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n',encoding='utf-8')
def read(p):return load(HERE/p)
def textfile(name,s):p=HERE/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(s,encoding='utf-8')
def seeds(stage):return read('seed-registry.json')[stage]['seeds']
def csvsave(name,rows):
 import csv
 with (HERE/name).open('w',newline='',encoding='utf-8') as f:
  w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)));w.writeheader();w.writerows(rows)
def old_module(name):
 spec=importlib.util.spec_from_file_location('pa4_'+name,P4/'analysis'/f'{name}.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
# Old pure functions resolve this module as common; their output functions are not invoked.
oldmetrics=old_module('metrics');oldverify=old_module('verify_events')
