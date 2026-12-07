"""Small supervised Candidate Value Model for Phase AI-4C."""
from __future__ import annotations
import csv, hashlib, json, math, random, time
from collections import defaultdict
from pathlib import Path
import numpy as np
import torch
from torch import nn
from hospital_routing_env import HospitalRoutingEnv

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'research_rl/artifacts/counterfactual-learning-v1'; CONFIG=json.loads((ROOT/'research_rl/counterfactual-learning-config.v1.json').read_text())

def load(split): return [json.loads(line) for line in (OUT/f'{split}.jsonl').read_text().splitlines() if line]
def vector(row):
    x=row['modelInputs']; return np.asarray(x['globalFeatures']+x['alternativeFeatures']+x['systemFeatures']+x['validCandidateMeanFeatures'],dtype=np.float32)
def arrays(rows): return np.stack([vector(r) for r in rows]),np.asarray([r['labels']['deltaMeanWaitingTimeMs']/1000 for r in rows],dtype=np.float32)
def ranks(v):
    order=np.argsort(v,kind='stable'); result=np.empty(len(v)); i=0
    while i<len(v):
        j=i+1
        while j<len(v) and v[order[j]]==v[order[i]]:j+=1
        result[order[i:j]]=(i+j-1)/2+1;i=j
    return result
def metrics(rows,y,p):
    error=p-y; actual=y<0; predicted=p<0; scenarios=defaultdict(list)
    for row,e in zip(rows,error):scenarios[row['scenario']['seed']].append(float(e))
    scenario_bias=np.asarray([np.mean(v) for v in scenarios.values()]); rx,ry=ranks(y),ranks(p); rho=float(np.corrcoef(rx,ry)[0,1]) if np.std(rx) and np.std(ry) else None
    tp=int(np.sum(actual&predicted));fp=int(np.sum(~actual&predicted));fn=int(np.sum(actual&~predicted))
    return {'records':len(rows),'scenarioSeeds':len(scenarios),'maeSeconds':float(np.mean(np.abs(error))),'rmseSeconds':float(np.sqrt(np.mean(error**2))),'biasSeconds':float(np.mean(error)),
      'scenarioClusterBiasMeanSeconds':float(scenario_bias.mean()),'scenarioClusterBias95PctCI':[float(scenario_bias.mean()-1.96*scenario_bias.std(ddof=1)/math.sqrt(len(scenario_bias))),float(scenario_bias.mean()+1.96*scenario_bias.std(ddof=1)/math.sqrt(len(scenario_bias)))],
      'spearman':rho,'improvementPrecision':tp/max(1,tp+fp),'improvementRecall':tp/max(1,tp+fn),'pairwiseRankingAccuracy':pairwise(rows,y,p)}
def pairwise(rows,y,p):
    groups=defaultdict(list)
    for i,row in enumerate(rows):groups[row['snapshot']['hash']].append(i)
    ok=total=0
    for ids in groups.values():
      for a in range(len(ids)):
       for b in range(a+1,len(ids)):
        i,j=ids[a],ids[b]
        if y[i]!=y[j]:total+=1;ok+=int((y[i]<y[j])==(p[i]<p[j]))
    return ok/max(1,total)

class CandidateValueModel(nn.Module):
    def __init__(self):
        super().__init__(); self.global_encoder=nn.Sequential(nn.Linear(8,16),nn.Tanh()); self.candidate_encoder=nn.Sequential(nn.Linear(12,16),nn.Tanh()); self.scorer=nn.Sequential(nn.Linear(64,32),nn.Tanh(),nn.Linear(32,1))
    def forward(self,x):
        g=x[:,:8];a=x[:,8:20];s=x[:,20:32];m=x[:,32:44]
        return self.scorer(torch.cat((self.global_encoder(g),self.candidate_encoder(a),self.candidate_encoder(s),self.candidate_encoder(m)),1)).squeeze(1)

def train_model(train,val):
    hp=CONFIG['model'];random.seed(hp['initializationSeed']);np.random.seed(hp['initializationSeed']);torch.manual_seed(hp['initializationSeed']);torch.use_deterministic_algorithms(True)
    tx,ty=arrays(train);vx,vy=arrays(val);model=CandidateValueModel();opt=torch.optim.AdamW(model.parameters(),lr=hp['learningRate'],weight_decay=hp['weightDecay']);loss_fn=nn.HuberLoss();gen=torch.Generator().manual_seed(hp['shuffleSeed']);best=math.inf;best_state=None;patience=0;curve=[]
    for epoch in range(hp['maximumEpochs']):
        model.train();order=torch.randperm(len(tx),generator=gen)
        for start in range(0,len(tx),hp['batchSize']):
            ids=order[start:start+hp['batchSize']];pred=model(torch.from_numpy(tx[ids]));loss=loss_fn(pred,torch.from_numpy(ty[ids]));opt.zero_grad();loss.backward();opt.step()
        model.eval()
        with torch.no_grad():tr=float(loss_fn(model(torch.from_numpy(tx)),torch.from_numpy(ty)));vl=float(loss_fn(model(torch.from_numpy(vx)),torch.from_numpy(vy)))
        curve.append({'epoch':epoch+1,'trainingHuberLoss':tr,'validationHuberLoss':vl})
        if vl<best-1e-6:best=vl;best_state={k:v.detach().clone() for k,v in model.state_dict().items()};patience=0
        else:patience+=1
        if patience>=hp['earlyStoppingPatience']:break
    model.load_state_dict(best_state);return model,curve

def baselines(train,rows):
    x,y=arrays(rows);immediate=np.asarray([(r['diagnostics']['alternativeEstimatedWaitingMs']-r['diagnostics']['systemEstimatedWaitingMs'])/1000 for r in rows]);tx,ty=arrays(train);lam=1e-3;design=np.c_[np.ones(len(tx)),tx];coef=np.linalg.solve(design.T@design+lam*np.eye(design.shape[1]),design.T@ty);ridge=np.c_[np.ones(len(x)),x]@coef
    return {'ZERO_DELTA':metrics(rows,y,np.zeros_like(y)),'IMMEDIATE_WAIT_DIFFERENCE':metrics(rows,y,immediate),'RIDGE_REGRESSION':metrics(rows,y,ridge),'SYSTEM_POLICY':{'routingMeaning':'Always selects the zero-delta SYSTEM action; not a candidate-delta predictor.'}}
def predict(model,rows):
    x,y=arrays(rows);model.eval()
    with torch.no_grad():p=model(torch.from_numpy(x)).numpy()
    return y,p
def select_threshold(model,val):
    y,p=predict(model,val);groups=defaultdict(list)
    for i,row in enumerate(val):groups[row['snapshot']['hash']].append(i)
    options=[]
    for threshold_ms in CONFIG['thresholdCandidatesMs']:
        realized=[];selected=0
        for ids in groups.values():
            alternatives=[i for i in ids if val[i]['candidates']['alternativeIndex']!=val[i]['candidates']['systemIndex']]
            if alternatives:
                i=min(alternatives,key=lambda z:p[z])
                if p[i]*1000<-threshold_ms:realized.append(float(y[i]));selected+=1;continue
            realized.append(0.)
        options.append({'thresholdMs':threshold_ms,'snapshots':len(groups),'selected':selected,'meanRealizedDeltaSeconds':float(np.mean(realized)),'degradationRate':sum(v>0 for v in realized)/len(realized)})
    eligible=[o for o in options if o['degradationRate']<=.25] or options;chosen=min(eligible,key=lambda o:o['meanRealizedDeltaSeconds']);return chosen,options

def model_input(obs,valid,alt,sys):
    mean=obs['candidates'][valid].mean(axis=0);return np.concatenate((obs['global'],obs['candidates'][alt],obs['candidates'][sys],mean)).astype(np.float32)
def closed_loop(model,threshold_ms,seeds,evaluation):
    rows=[]
    for index,seed in enumerate(seeds):
        workflow=CONFIG['workflows'][index%3];profile=CONFIG['processingProfiles'][index%2];allocation=CONFIG['roomAllocations'][index%2];variant={'id':'CF_LEARNING_UNEVEN_V1','serviceRoomCounts':CONFIG['unevenServiceRoomCounts']} if allocation=='UNEVEN' else None
        cfg={'patientCount':CONFIG['patientCount'],'workflow':workflow,'processingProfile':profile};
        if variant:cfg['researchVariant']=variant
        env=HospitalRoutingEnv(cfg,timeout_seconds=30,observation_schema=2);selected=decisions=0;predicted=[]
        try:
            obs,info=env.reset(seed=seed);done=False
            while not done:
                mask=env.action_masks();valid=np.flatnonzero(mask);catalog=info['actionCatalog'];decision=env.score_system()['action'];sys=next(i for i,a in enumerate(catalog) if a==decision);alternatives=[i for i in valid if i!=sys];choice=sys
                if alternatives:
                    batch=np.stack([model_input(obs,valid,i,sys) for i in alternatives]);
                    with torch.no_grad():pred=model(torch.from_numpy(batch)).numpy();best=int(np.argmin(pred));predicted.append(float(pred[best]*1000))
                    if pred[best]*1000<-threshold_ms:choice=int(alternatives[best]);selected+=1
                decisions+=1;obs,_,done,_,info=env.step(choice)
            m=info['episodeResult']['metrics'];rows.append({'evaluation':evaluation,'seed':seed,'workflow':workflow,'processingProfile':profile,'roomAllocation':allocation,'policy':'CANDIDATE_VALUE','metrics':m,'invalidActions':0,'decisions':decisions,'alternativeSelections':selected,'fallbacks':decisions-selected,'alternativeSelectionRate':selected/decisions,'meanPredictedSelectedDeltaMs':float(np.mean(predicted)) if predicted else None})
        finally:env.close()
    return rows

def main():
    train,val,hold=load('train'),load('validation'),load('holdout');start=time.perf_counter();model,curve=train_model(train,val);duration=time.perf_counter()-start;chosen,thresholds=select_threshold(model,val)
    vy,vp=predict(model,val);hy,hp=predict(model,hold);torch.save({'stateDict':model.state_dict(),'architecture':'CandidateValueModelV1','inputSchema':'8 global + 12 alternative + 12 SYSTEM + 12 valid-set mean','selectedThresholdMs':chosen['thresholdMs']},OUT/'candidate-value-model.pt')
    with (OUT/'training-curve.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=curve[0]);w.writeheader();w.writerows(curve)
    predrows=[]
    for split,rows,y,p in [('validation',val,vy,vp),('holdout',hold,hy,hp)]:
      for row,a,b in zip(rows,y,p):predrows.append({'split':split,'scenarioSeed':row['scenario']['seed'],'snapshotId':row['snapshot']['id'],'actualDeltaSeconds':float(a),'predictedDeltaSeconds':float(b),'actualImproved':bool(a<0),'predictedImproved':bool(b<0)})
    (OUT/'validation-holdout-predictions.json').write_text(json.dumps(predrows,indent=2));(OUT/'prediction-baselines.json').write_text(json.dumps({'validation':baselines(train,val),'holdout':baselines(train,hold)},indent=2))
    evaluation={'validation':metrics(val,vy,vp),'holdout':metrics(hold,hy,hp),'thresholdSelectionValidationOnly':{'selected':chosen,'candidates':thresholds}}
    (OUT/'prediction-evaluation.json').write_text(json.dumps(evaluation,indent=2));(OUT/'model-training-summary.json').write_text(json.dumps({'status':'COMPLETED','wallClockSeconds':duration,'epochs':len(curve),'selectedEpoch':int(np.argmin([x['validationHuberLoss'] for x in curve]))+1,'hyperparameters':CONFIG['model'],'holdoutUsedForSelection':False},indent=2))
    closed=closed_loop(model,chosen['thresholdMs'],CONFIG['closedLoopValidationSeeds'],'CLOSED_LOOP_VALIDATION');closed+=closed_loop(model,chosen['thresholdMs'],CONFIG['splits']['holdout']['seeds'],'RESEARCH_HOLDOUT');(OUT/'candidate-value-closed-loop.json').write_text(json.dumps(closed,indent=2));print(json.dumps({'evaluation':evaluation,'closedLoopRows':len(closed)},indent=2))
if __name__=='__main__':main()
