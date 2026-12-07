"""PA-6 read-only source access and output helpers; no simulator imports."""
import sys,json,gzip,hashlib,csv,math,statistics as st,importlib.util
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parents[1];ROOT=HERE.parents[2];BASE=HERE.parent
PHASES={1:BASE/'prearrival-research-v1',**{i:BASE/f'prearrival-research-pa{i}' for i in range(2,6)}}
A='SYSTEM_WITH_PREARRIVAL';B='SYSTEM_WITHOUT_PREARRIVAL'
WF=('INDEPENDENT','SEQUENTIAL','PARTIAL');PROFILES=('HOMOGENEOUS','HETEROGENEOUS');DELAYS=('S1','S2','S3');INTERVALS=(10,30,60,150,240,450,600)
PRIMARY=('losSeconds','p95LosSeconds','physicalWaitSeconds','p95PhysicalWaitSeconds','readyToServiceSeconds')
LABELS=dict(zip(PRIMARY,['Mean patient LOS','P95 patient LOS','Mean physical wait','P95 physical wait','Mean READY-to-service']))
def load(p):
 p=Path(p)
 if p.suffix=='.gz':
  with gzip.open(p,'rt',encoding='utf-8') as f:return json.load(f)
 return json.loads(p.read_text(encoding='utf-8-sig'))
def read(p):return load(HERE/p)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(name,value):
 p=(HERE/name).resolve();assert p.is_relative_to(HERE);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(value,indent=2,allow_nan=False)+'\n',encoding='utf-8')
def textfile(name,value):
 p=(HERE/name).resolve();assert p.is_relative_to(HERE);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(value,encoding='utf-8')
def csvsave(name,rows):
 with (HERE/name).open('w',newline='',encoding='utf-8') as f:
  w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)));w.writeheader();w.writerows(rows)
def cell(r):return tuple(r[k] for k in ('workflow','processingProfile','delay'))
def key(r):return (r.get('arrivalIntervalSeconds',10),)+cell(r)+(r['seed'],r['policy'])
def close(a,b):assert math.isclose(a,b,rel_tol=1e-9,abs_tol=1e-7),(a,b)
def relative(p):return Path(p).relative_to(ROOT).as_posix()
def regime(r):
 rho=(300 if r['processingProfile']=='HOMOGENEOUS' else 900)/(2*r['arrivalIntervalSeconds'])
 return 'above nominal capacity' if rho>1 else 'nominal boundary' if rho==1 else 'below nominal capacity'
def math_reference():
 spec=importlib.util.spec_from_file_location('pa2_math_readonly',PHASES[2]/'analysis.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
