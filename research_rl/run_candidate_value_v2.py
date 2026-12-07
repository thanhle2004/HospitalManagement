"""Predeclared supervised comparison and conservative closed-loop evaluation for AI-4C.3."""
from __future__ import annotations
import csv,hashlib,json,math,random,time
from collections import defaultdict
from pathlib import Path
import numpy as np
import torch
from torch import nn
from hospital_routing_env import HospitalRoutingEnv

ROOT=Path(__file__).resolve().parents[1];CFG=json.loads((ROOT/'research_rl/candidate-value-v2-config.json').read_text());DATA=ROOT/CFG['dataset']['directory'];OUT=ROOT/'research_rl/artifacts/candidate-value-v2';OUT.mkdir(parents=True,exist_ok=True)
def dump(name,x):(OUT/name).write_text(json.dumps(x,indent=2)+'\n')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(s):return [json.loads(x) for x in (DATA/f'{s}.jsonl').read_text().splitlines() if x]
def vec(r,f):
 x=r['modelInputs'];v=x['F0']['globalFeatures']+x['F0']['alternativeFeatures']+x['F0']['systemFeatures']+x['F0']['validCandidateMeanFeatures']
 if f in ('F1','F2'):v+=x['F1']
 if f=='F2':v+=x['F2']
 return np.asarray(v,np.float32)
def arrays(rows,f):return np.stack([vec(r,f) for r in rows]),np.asarray([r['labels']['deltaMeanWaitingTimeMs']/1000 for r in rows],np.float32)
def ranks(v):
 order=np.argsort(v,kind='stable');out=np.empty(len(v));i=0
 while i<len(v):
  j=i+1
  while j<len(v) and v[order[j]]==v[order[i]]:j+=1
  out[order[i:j]]=(i+j-1)/2;i=j
 return out
def groups(rows):
 g=defaultdict(list)
 for i,r in enumerate(rows):g[r['snapshot']['hash']].append(i)
 return g
def pairacc(rows,y,p,tie=1.):
 vals=[]
 for ids in groups(rows).values():
  q=[]
  for a in range(len(ids)):
   for b in range(a+1,len(ids)):
    i,j=ids[a],ids[b]
    if abs(float(y[i]-y[j]))>tie:q.append(float((y[i]<y[j])==(p[i]<p[j])))
  if q:vals.append(np.mean(q))
 return float(np.mean(vals)) if vals else 0.
def metrics(rows,y,p):
 e=p-y;tp=int(np.sum((p<0)&(y<0)));fp=int(np.sum((p<0)&(y>=0)));fn=int(np.sum((p>=0)&(y<0)));top=[]
 for ids in groups(rows).values():top.append(int(ids[int(np.argmin(p[ids]))] in [i for i in ids if y[i]==min(y[ids])]))
 rho=float(np.corrcoef(ranks(y),ranks(p))[0,1]) if np.std(p)>0 and np.std(y)>0 else 0.
 return {'maeSeconds':float(np.mean(abs(e))),'rmseSeconds':float(np.sqrt(np.mean(e*e))),'spearman':rho,'pairwiseRankingAccuracy':pairacc(rows,y,p),'topActionSelectionAccuracy':float(np.mean(top)),'improvementPrecision':tp/max(1,tp+fp),'improvementRecall':tp/max(1,tp+fn),'predictedImproved':tp+fp,'falsePositiveCount':fp}
class Standardizer:
 def fit(self,x):self.mean=x.mean(0);self.scale=x.std(0);self.scale[self.scale<1e-6]=1;return self
 def transform(self,x):return (x-self.mean)/self.scale
class ValueNet(nn.Module):
 def __init__(self,width,extra):
  super().__init__();h=CFG['training']['hiddenWidth'];self.ge=nn.Sequential(nn.Linear(8,h),nn.Tanh());self.ce=nn.Sequential(nn.Linear(12,h),nn.Tanh());self.sc=nn.Sequential(nn.Linear(h*4+extra,h),nn.Tanh(),nn.Linear(h,1))
 def forward(self,x):return self.sc(torch.cat((self.ge(x[:,:8]),self.ce(x[:,8:20]),self.ce(x[:,20:32]),self.ce(x[:,32:44]),x[:,44:]),1)).squeeze(1)
def seedall(s):random.seed(s);np.random.seed(s);torch.manual_seed(s);torch.use_deterministic_algorithms(True)
def fit_ridge(tx,ty,penalty):
 d=np.c_[np.ones(len(tx)),tx];reg=np.eye(d.shape[1])*penalty;reg[0,0]=0;return np.linalg.solve(d.T@d+reg,d.T@ty)
def pred_ridge(coef,x):return np.c_[np.ones(len(x)),x]@coef
def fit_net(tx,ty,vx,vy,seed,pairwise,train_rows):
 seedall(seed);model=ValueNet(tx.shape[1],tx.shape[1]-44);assert sum(p.numel() for p in model.parameters())<=CFG['training']['maximumParameters'];opt=torch.optim.AdamW(model.parameters(),lr=CFG['training']['learningRate'],weight_decay=CFG['training']['weightDecay']);xt=torch.from_numpy(tx);yt=torch.from_numpy(ty);xv=torch.from_numpy(vx);yv=torch.from_numpy(vy);hist=[];best=None;bestloss=math.inf;stale=0
 pair_i=[];pair_j=[];pair_sign=[];pair_weight=[]
 if pairwise:
  for ids in groups(train_rows).values():
   pairs=[]
   for a in range(len(ids)):
    for b in range(a+1,len(ids)):
     i,j=ids[a],ids[b];d=float(ty[i]-ty[j])
     if abs(d)>CFG['training']['pairwiseNearTieSeconds']:pairs.append((i,j,1. if d>0 else -1.))
   for i,j,s in pairs:pair_i.append(i);pair_j.append(j);pair_sign.append(s);pair_weight.append(1/max(1,len(pairs)))
  pi=torch.tensor(pair_i);pj=torch.tensor(pair_j);ps=torch.tensor(pair_sign);pw=torch.tensor(pair_weight);pw=pw/pw.mean()
 for epoch in range(CFG['training']['maximumEpochs']):
  model.train();opt.zero_grad();scores=model(xt)
  loss=(torch.nn.functional.softplus(-(scores[pi]-scores[pj])*ps)*pw).mean() if pairwise else torch.nn.functional.huber_loss(scores,yt,delta=CFG['training']['huberDeltaSeconds'])
  loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),CFG['training']['gradientClipNorm']);opt.step();model.eval()
  with torch.no_grad():vp=model(xv);vl=float((torch.nn.functional.softplus(-(vp[torch.tensor([i for ids in groups([]).values() for i in ids])]))).mean()) if False else (1-metrics([],np.array([]),np.array([]))['spearman'] if False else float(torch.nn.functional.huber_loss(vp,yv,delta=CFG['training']['huberDeltaSeconds'])))
  hist.append({'epoch':epoch+1,'trainingLoss':float(loss.detach()),'validationHuberLoss':vl})
  if vl<bestloss-1e-5:bestloss=vl;best={k:v.detach().clone() for k,v in model.state_dict().items()};stale=0
  else:stale+=1
  if stale>=CFG['training']['earlyStoppingPatience']:break
 model.load_state_dict(best);return model,hist
def predict_net(m,x):
 m.eval()
 with torch.no_grad():return m(torch.from_numpy(x)).numpy()
def calibrate(raw,y):
 d=np.c_[np.ones(len(raw)),raw];return np.linalg.solve(d.T@d+np.diag([0,1e-4]),d.T@y)
def applycal(c,p):return c[0]+c[1]*p
def bootstrap(rows,y,p):
 scenario=defaultdict(list)
 for i,r in enumerate(rows):scenario[r['scenario']['seed']].append(i)
 seeds=list(scenario);actual=np.asarray([np.mean(y[scenario[s]]) for s in seeds]);predicted=np.asarray([np.mean(p[scenario[s]]) for s in seeds]);rng=np.random.default_rng(CFG['statistics']['bootstrapSeed']);vals=[]
 for _ in range(CFG['statistics']['scenarioClusterBootstrapResamples']):
  ids=rng.integers(0,len(seeds),len(seeds));a=actual[ids];b=predicted[ids];vals.append(float(np.corrcoef(ranks(a),ranks(b))[0,1]) if np.std(a)>0 and np.std(b)>0 else 0.)
 return [float(np.quantile(vals,.025)),float(np.quantile(vals,.975))]
def threshold_table(rows,y,p):
 out=[]
 for t in CFG['selection']['thresholdCandidatesSeconds']:
  chosen=[];selected=[]
  for ids in groups(rows).values():
   sys=next(i for i in ids if rows[i]['candidates']['alternativeIndex']==rows[i]['candidates']['systemIndex']);best=min(ids,key=lambda i:p[i]);take=best!=sys and p[best]<=-t;chosen.append(best if take else sys);selected.append(take)
  a=y[chosen];sel=np.asarray(selected,dtype=bool);out.append({'thresholdSeconds':t,'selectedAlternatives':int(sel.sum()),'improvementPrecision':float(np.mean(a[sel]<0)) if sel.any() else 0.,'degradationRate':float(np.mean(a[sel]>0)) if sel.any() else 0.,'tieRate':float(np.mean(a[sel]==0)) if sel.any() else 0.,'meanRealizedDeltaSeconds':float(np.mean(a)),'p95DeltaSeconds':float(np.quantile(a,.95))})
 return out
def supervised():
 train,val=load('train'),load('validation');expected=json.loads((DATA/'artifact-checksums.json').read_text());verified={n:{'expected':h,'actual':sha(DATA/n)} for n,h in expected.items() if n in ('train.jsonl','validation.jsonl')};assert all(x['expected']==x['actual'] for x in verified.values());dump('dataset-hash-verification.json',{'status':'PASS','files':verified,'sourceIntegrityHash':sha(DATA/'dataset-integrity-report.json')})
 attempts=[];predrows=[];histories={};saved={}
 for f in CFG['featureVariants']:
  tx,ty=arrays(train,f);vx,vy=arrays(val,f);std=Standardizer().fit(tx);txs=std.transform(tx).astype(np.float32);vxs=std.transform(vx).astype(np.float32)
  for family in CFG['modelFamilies']:
   for seed in CFG['trainingSeeds']:
    started=time.perf_counter()
    if family=='M0_RIDGE':model=fit_ridge(txs,ty,CFG['training']['ridgePenalty']);p=pred_ridge(model,vxs);hist=[];state={'coef':model.tolist()}
    else:
     model,hist=fit_net(txs,ty,vxs,vy,seed,family=='M2_PAIRWISE_RANKING',train);raw_train=predict_net(model,txs);raw=predict_net(model,vxs);cal=calibrate(raw_train,ty);p=applycal(cal,raw);state={'stateDict':model.state_dict(),'calibration':cal,'width':txs.shape[1]}
    met=metrics(val,vy,p);attempt={'family':family,'featureVariant':f,'trainingSeed':seed,'durationSeconds':time.perf_counter()-started,'epochs':len(hist),**met,'spearman95PctCI':bootstrap(val,vy,p),'thresholds':threshold_table(val,vy,p)};attempts.append(attempt);histories[f'{family}-{f}-{seed}']=hist;saved[(family,f,seed)]=(state,std,p,vy)
    for r,a,b in zip(val,vy,p):predrows.append({'family':family,'featureVariant':f,'trainingSeed':seed,'scenarioSeed':r['scenario']['seed'],'snapshotId':r['snapshot']['id'],'candidateIndex':r['candidates']['alternativeIndex'],'actualDeltaSeconds':float(a),'predictedDeltaSeconds':float(b)})
 eligible=[]
 for a in attempts:
  for t in a['thresholds']:
   if t['selectedAlternatives']>=CFG['selection']['minimumAlternativeSelections'] and t['improvementPrecision']>=CFG['selection']['minimumImprovementPrecision'] and t['degradationRate']<=CFG['selection']['maximumValidationDegradationRate']:eligible.append((a,t))
 if eligible:
  chosen_a,chosen_t=max(eligible,key=lambda z:(z[1]['improvementPrecision'],z[0]['pairwiseRankingAccuracy'],z[0]['spearman'],-z[1]['meanRealizedDeltaSeconds']));gate='PASS'
 else:chosen_a=max(attempts,key=lambda a:(a['improvementPrecision'],a['pairwiseRankingAccuracy']));chosen_t=max(chosen_a['thresholds'],key=lambda t:(t['improvementPrecision'],t['selectedAlternatives']));gate='FAIL'
 key=(chosen_a['family'],chosen_a['featureVariant'],chosen_a['trainingSeed']);state,std,_,_=saved[key];checkpoint={'family':key[0],'featureVariant':key[1],'trainingSeed':key[2],'standardizerMean':std.mean,'standardizerScale':std.scale,'thresholdSeconds':chosen_t['thresholdSeconds'],**state};torch.save(checkpoint,OUT/'selected-checkpoint.pt');dump('model-comparison.json',{'attempts':attempts});dump('training-histories.json',histories);dump('supervised-validation-predictions.json',predrows);dump('selection.json',{'supervisedGate':gate,'selectedAttempt':chosen_a,'selectedThreshold':chosen_t,'checkpoint':'selected-checkpoint.pt','selectionFrozenBeforeClosedLoop':True});dump('feature-schema-manifest.json',{'F0':44,'F1':53,'F2':61,'featureSchemaHash':train[0]['provenance']['featureSchemaHash'],'trainingOnlyStandardization':True,'futureFeatures':False});return gate
def load_selected():
 c=torch.load(OUT/'selected-checkpoint.pt',weights_only=False);mean=np.asarray(c['standardizerMean']);scale=np.asarray(c['standardizerScale'])
 if c['family']=='M0_RIDGE':return c,lambda x:pred_ridge(np.asarray(c['coef']),((x-mean)/scale)[None])[0]
 m=ValueNet(c['width'],c['width']-44);m.load_state_dict(c['stateDict']);cal=np.asarray(c['calibration']);return c,lambda x:applycal(cal,predict_net(m,((x-mean)/scale)[None].astype(np.float32)))[0]
def livevec(obs,info,alt,sys,f):
 valid=np.flatnonzero(obs['valid_mask']);mean=obs['candidates'][valid].mean(0);v=np.r_[obs['global'],obs['candidates'][alt],obs['candidates'][sys],mean]
 if f in ('F1','F2'):v=np.r_[v,info['enhancedFeatures'][alt]['f1QueueWorkload']]
 if f=='F2':v=np.r_[v,info['enhancedFeatures'][alt]['f2DagProgress']]
 return v.astype(np.float32)
def one(seed,index,policy,predict,feature,threshold,evaluation):
 wf=CFG['closedLoop']['workflows'][index%3];pr=CFG['closedLoop']['processingProfiles'][(index//3)%2];al=CFG['closedLoop']['roomAllocations'][(index//6)%2];cfg={'patientCount':CFG['closedLoop']['patientCount'],'workflow':wf,'processingProfile':pr}
 if al=='UNEVEN':cfg['researchVariant']={'id':'CANDIDATE_VALUE_V2_UNEVEN','serviceRoomCounts':CFG['closedLoop']['unevenServiceRoomCounts']}
 env=HospitalRoutingEnv(cfg,timeout_seconds=30,observation_schema=2);logs=[]
 try:
  obs,info=env.reset(seed=seed);done=False;decisions=alts=0
  while not done:
   valid=np.flatnonzero(env.action_masks());catalog=info['actionCatalog'];sd=env.score_system()['action'];sys=next(i for i,a in enumerate(catalog) if a==sd);choice=sys;bestpred=0.;reason='SYSTEM_POLICY' if policy=='SYSTEM' else 'NO_SUPPORTED_IMPROVEMENT'
   if policy!='SYSTEM':
    scores=[(i,float(predict(livevec(obs,info,i,sys,feature)))) for i in valid if i!=sys]
    if scores:
     best,bestpred=min(scores,key=lambda z:z[1])
     if bestpred<=-threshold:choice=best;alts+=1;reason='PREDICTED_IMPROVEMENT'
   logs.append({'evaluation':evaluation,'seed':seed,'decision':decisions,'systemCandidate':catalog[sys],'selectedCandidate':catalog[choice],'predictedDeltaSeconds':bestpred,'thresholdSeconds':threshold,'fallbackReason':reason,'candidateMask':env.action_masks().astype(int).tolist(),'differsFromSystem':choice!=sys});decisions+=1;obs,_,done,_,info=env.step(choice)
  return {'evaluation':evaluation,'seed':seed,'workflow':wf,'processingProfile':pr,'roomAllocation':al,'policy':policy,'metrics':info['episodeResult']['metrics'],'decisions':decisions,'alternativeSelections':alts,'alternativeSelectionRate':alts/decisions,'invalidActions':0},logs
 finally:env.close()
def paired_summary(rows):
 by=defaultdict(dict)
 for r in rows:by[r['seed']][r['policy']]=r
 pairs=[]
 for seed,x in by.items():
  if len(x)<2:continue
  s,a=x['SYSTEM']['metrics'],x['CANDIDATE_VALUE']['metrics'];pairs.append({'seed':seed,'meanWaitDeltaMs':a['averageWaitingTimeMs']-s['averageWaitingTimeMs'],'p95WaitDeltaMs':a['p95WaitingTimeMs']-s['p95WaitingTimeMs'],'losDeltaMs':a['averageLengthOfStayMs']-s['averageLengthOfStayMs'],'throughputDelta':a['throughputPerSimHour']-s['throughputPerSimHour'],'utilizationDeltaPct':a['averageRoomUtilizationPct']-s['averageRoomUtilizationPct'],'relativeMeanWaitPct':100*(a['averageWaitingTimeMs']-s['averageWaitingTimeMs'])/s['averageWaitingTimeMs']})
 d=np.asarray([p['meanWaitDeltaMs'] for p in pairs]);rng=np.random.default_rng(CFG['statistics']['bootstrapSeed']);boot=[float(np.mean(rng.choice(d,len(d),replace=True))) for _ in range(CFG['statistics']['scenarioClusterBootstrapResamples'])];return {'scenarios':len(pairs),'meanPairedDeltaMs':float(d.mean()),'medianPairedDeltaMs':float(np.median(d)),'meanDelta95PctCI':[float(np.quantile(boot,.025)),float(np.quantile(boot,.975))],'meanRelativeDeltaPct':float(np.mean([p['relativeMeanWaitPct'] for p in pairs])),'improved':int(sum(x<0 for x in d)),'degraded':int(sum(x>0 for x in d)),'tied':int(sum(x==0 for x in d)),'meanP95DeltaMs':float(np.mean([p['p95WaitDeltaMs'] for p in pairs])),'meanLosDeltaMs':float(np.mean([p['losDeltaMs'] for p in pairs])),'meanThroughputDelta':float(np.mean([p['throughputDelta'] for p in pairs])),'meanUtilizationDeltaPct':float(np.mean([p['utilizationDeltaPct'] for p in pairs])),'pairs':pairs}
def closed_loop():
 c,predict=load_selected();allrows=[];alllogs=[];dev_options=[]
 for threshold in CFG['closedLoop']['thresholdGridSeconds']:
  rows=[]
  for i,seed in enumerate(CFG['closedLoop']['developmentSeeds']):
   for policy in ('SYSTEM','CANDIDATE_VALUE'):
    r,l=one(seed,i,policy,predict,c['featureVariant'],threshold,'DEVELOPMENT');rows.append(r);alllogs+=l
  summary=paired_summary(rows);dev_options.append({'thresholdSeconds':threshold,**{k:v for k,v in summary.items() if k!='pairs'}});allrows+=rows
 viable=[x for x in dev_options if x['meanRelativeDeltaPct']<=-CFG['practicalGates']['minimumMeanWaitImprovementPct'] and x['meanP95DeltaMs']<=CFG['practicalGates']['maximumMeanP95WorseningPct']/100*abs(x['meanPairedDeltaMs'] or 1)]
 if not viable:dump('closed-loop-development-results.json',{'thresholds':dev_options,'gate':'FAIL'});dump('policy-decision-logs.json',alllogs);return 'POLICY_FAILED'
 selected=min(viable,key=lambda x:x['meanPairedDeltaMs']);threshold=selected['thresholdSeconds'];confirm=[];clogs=[]
 for i,seed in enumerate(CFG['closedLoop']['confirmationSeeds']):
  for policy in ('SYSTEM','CANDIDATE_VALUE'):
   r,l=one(seed,i,policy,predict,c['featureVariant'],threshold,'CONFIRMATION');confirm.append(r);clogs+=l
 cs=paired_summary(confirm);passes=cs['meanRelativeDeltaPct']<=-CFG['practicalGates']['minimumMeanWaitImprovementPct'] and cs['meanDelta95PctCI'][1] <= CFG['practicalGates']['confirmationCiMustExcludeDegradationWorseThanPct']/100*np.mean([r['metrics']['averageWaitingTimeMs'] for r in confirm if r['policy']=='SYSTEM']) and cs['meanP95DeltaMs']<=CFG['practicalGates']['maximumMeanP95WorseningPct']/100*np.mean([r['metrics']['p95WaitingTimeMs'] for r in confirm if r['policy']=='SYSTEM'])
 dump('closed-loop-development-results.json',{'thresholds':dev_options,'gate':'PASS','selectedThresholdSeconds':threshold});dump('closed-loop-confirmation-results.json',{'gate':'PASS' if passes else 'FAIL',**cs,'rows':confirm});dump('policy-decision-logs.json',alllogs+clogs);return 'POLICY_IMPROVEMENT_VERIFIED' if passes else 'POLICY_FAILED'
def main():
 gate=supervised();result='LEARNING_FAILED' if gate!='PASS' else closed_loop();dump('final-verdict.json',{'verdict':result,'holdoutStatus':'UNTOUCHED','frozenBenchmarkUsed':False});print(json.dumps({'supervisedGate':gate,'verdict':result},indent=2))
if __name__=='__main__':main()
