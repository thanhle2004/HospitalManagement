"""Read-only audit of completed raw data before resuming interrupted PA-5 work."""
from common import *
from datetime import datetime,timezone
from verify import integrity

lock=read('lock-manifest.json')
assert lock['status']=='LOCKED'
for r in lock['files']:assert sha(ROOT/r['path'])==r['sha256'],r['path']
assert read('exploratory/validation/events.json')['status']=='PASS'
assert read('exploratory/validation/statistics.json')['status']=='PASS'
expected={(t,w,p,d,s,pol) for t in INTERVALS for w in WF for p in PROFILES for d in DELAYS for s in seeds('confirmatory') for pol in (A,B)}
seen=set();config=sha(HERE/'experiment-config.json');inputs={};verified=0
paths=sorted((HERE/'confirmatory/raw/traces').glob('*.json.gz'))
for path in paths:
 tr=load(path);k=key(tr);assert k in expected and k not in seen;seen.add(k)
 assert tr['stage']=='confirmatory' and tr['configurationHash']==config and tr['researchVersion']=='pa5-v1'
 assert len(tr['events'])==4700 and len(tr['records'])==len(tr['decisions'])==500
 ip=HERE/'confirmatory/raw/inputs'/(path.name.split('-SYSTEM_')[0]+'.json.gz')
 if ip not in inputs:
  inp=load(ip);material={x:inp[x] for x in ('scenario','delay','delaysMs')}
  fingerprint=hashlib.sha256(json.dumps(material,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
  assert fingerprint==inp['fingerprint'];inputs[ip]=fingerprint
 assert inputs[ip]==tr['fingerprint']
 cache=HERE/'confirmatory/validation/verified-runs'/path.name
 if cache.exists():
  row=load(cache);assert key(row)==k and row['traceSha256']==sha(path);verified+=1
 if len(seen)%720==0:print(f'Resumption audit: {len(seen)}/4320 existing trace identities and hashes valid',flush=True)
assert not list((HERE/'confirmatory/raw').rglob('*.tmp')),'Incomplete atomic file requires inspection'
shards=[r for i in range(4) for r in read(f'confirmatory/raw/shard-{i}.json')]
assert len(shards)==len(seen) and {key(r) for r in shards}==seen and len({key(r) for r in shards})==len(shards)
integrity()
save('validation/resumption-audit.json',dict(status='PASS',auditedAtUtc=datetime.now(timezone.utc).isoformat(),lockedFiles=len(lock['files']),existingHoldoutRuns=len(seen),expectedHoldoutRuns=len(expected),missingRuns=len(expected-seen),duplicates=0,verifiedTraceHashes=verified,validInputs=len(inputs),partialAtomicFiles=0,simulationReruns=0,action='No simulation needed; workers and event verifier finished during interruption' if seen==expected else 'Resume only missing identities'))
print('Resumption integrity PASS; missing runs:',len(expected-seen),flush=True)
