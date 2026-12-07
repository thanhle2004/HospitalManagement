from common import *
import os
os.environ['MPLCONFIGDIR']=str(HERE/'validation/matplotlib-cache');sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.lines import Line2D
BLUE,TEAL,GRAY='#2563eb','#0d9488','#94a3b8';plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'savefig.dpi':170,'svg.hashsalt':'pa5'})
LABELS=dict(zip(PRIMARY,['Mean LOS','P95 patient LOS','Mean physical wait','P95 physical wait','Mean READY-to-service']))
ex=read('exploratory/results/aggregated-metrics.json');co=read('confirmatory/results/aggregated-metrics.json');hist=load(P4/'results/aggregated-metrics.json');runs=read('confirmatory/results/run-metrics.json');service=read('results/service-specific-metrics.json')
def index(rows):return {(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],):r for r in rows}
ei,ci,hi=index(ex),index(co),index(hist);cells=[(w,p,d) for w in WF for p in PROFILES for d in DELAYS];records=[]
def label(c):return '/'.join([c[0][:3],'Hom' if c[1]=='HOMOGENEOUS' else 'Het',c[2]])
def finish(fig,name,source):
 records.append(dict(name=name,source=source))
 if len(sys.argv)>1 and name not in sys.argv[1:]:plt.close(fig);return
 fig.tight_layout(rect=(0,.05,1,.96));(HERE/'charts').mkdir(exist_ok=True)
 for ext in ('png','svg','pdf'):fig.savefig(HERE/'charts'/f'{name}.{ext}',bbox_inches='tight')
 plt.close(fig)
def trend(metric,name,title,scale=60,unit='minutes'):
 fig,axes=plt.subplots(3,2,figsize=(15,12))
 for ax,(w,p) in zip(axes.flat,[(w,p) for w in WF for p in PROFILES]):
  for d,style in zip(DELAYS,['-','--',':']):
   rs=[ci[(t,w,p,d,metric)] for t in INTERVALS];ax.plot(INTERVALS,[r['meanDelta']/scale for r in rs],ls=style,color='#64748b',label=d)
   for t,r in zip(INTERVALS,rs):
    uncertain=r['pHolm']>=.05 if 'pHolm' in r else r['ci95Low']<=0<=r['ci95High'];color=GRAY if uncertain else BLUE if r['meanDelta']>0 else TEAL
    ax.errorbar(t,r['meanDelta']/scale,yerr=[[(r['meanDelta']-r['ci95Low'])/scale],[(r['ci95High']-r['meanDelta'])/scale]],fmt='o',color=color,capsize=3)
    e=ei[(t,w,p,d,metric)];ax.scatter(t,e['meanDelta']/scale,marker='s',s=32,facecolors='none',edgecolors=GRAY)
   for t in (10,30,60):ax.scatter(t,hi[(t,w,p,d,metric)]['meanDelta']/scale,marker='x',color=GRAY,s=30)
  ax.axhline(0,color=GRAY,lw=.8);ax.axvspan(8,75,color='#f1f5f9',zorder=-1);ax.set_xscale('log');ax.set(xticks=[10,30,60,150,240,450,600],xticklabels=['10H','30H','60H','150','240','450','600'],title=w.title()+' / '+p.title(),xlabel='Arrival interval (s; log spacing)',ylabel=f'B − A ({unit})');ax.tick_params(axis='x',labelrotation=30);ax.legend(title='Delay',fontsize=8)
 fig.suptitle(title+' — holdout paired 95% CI (ordinary, not simultaneous)')
 significance='Holm 72-cell decisions' if metric in PRIMARY else 'Exploratory unadjusted CI decisions'
 fig.text(.5,.005,f'● Holdout n=30; □ exploration n=10; × historical context (H), unpaired to PA-5. {significance}. Blue positive Δ; teal negative; gray uncertain.',ha='center',fontsize=8)
 finish(fig,name,dict(metric=metric,cohorts=['historical','exploratory','confirmatory'],historicalConnection='No line joins historical and fresh cohorts'))
for i,(m,title) in enumerate(zip(PRIMARY,['Mean patient LOS','P95 patient LOS','Mean physical wait','P95 physical wait','Mean READY-to-service']),1):trend(m,f'{i:02d}-{m}',title)
fig,axes=plt.subplots(1,2,figsize=(12,5))
for ax,p in zip(axes,PROFILES):
 for s,style in zip('ABCDE',['-','--',':','-.',(0,(5,2,1,2))]):
  if p=='HOMOGENEOUS' and s!='A':continue
  e=300 if p=='HOMOGENEOUS' else dict(A=300,B=600,C=420,D=900,E=240)[s]
  ax.plot(INTERVALS,[e/(2*t) for t in INTERVALS],ls=style,marker='o',label='A = B = C = D = E' if p=='HOMOGENEOUS' else s,color='#f59e0b' if s=='D' else '#64748b')
 ax.axhline(1,color='black',lw=1,label='Nominal boundary');ax.set(title=p.title(),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel='Expected service demand / compatible capacity',ylim=(0,None));ax.legend(ncol=3)
fig.suptitle('Service-specific nominal load — not measured utilization');finish(fig,'06-service-offered-load',{'table':'results/nominal-capacity.json'})
fig,axes=plt.subplots(2,5,figsize=(17,7),sharey=True)
for i,p in enumerate(PROFILES):
 for j,s in enumerate('ABCDE'):
  ax=axes[i,j]
  for pol,col in [(A,BLUE),(B,TEAL)]:
   vals=[100*st.mean(next(v['busyFraction'] for v in r['services'] if v['service']=='SERVICE_'+s) for r in runs if r['arrivalIntervalSeconds']==t and r['processingProfile']==p and r['policy']==pol) for t in INTERVALS];ax.plot(INTERVALS,vals,color=col,marker='o',label='A' if pol==A else 'B')
  ax.set(title=p[:3]+' / '+s,xticks=INTERVALS,xlabel='Interval (s)',ylabel='Service utilization (%)',ylim=(0,100));ax.tick_params(axis='x',labelrotation=35);ax.legend()
fig.suptitle('Holdout service utilization — descriptive means across workflows/delays/seeds');finish(fig,'07-service-realized-utilization',{'source':'confirmatory/results/run-metrics.json','aggregation':'equal-weight descriptive mean, no patient-level CI'})
fig,axes=plt.subplots(3,2,figsize=(13,11))
for ax,(w,p) in zip(axes.flat,[(w,p) for w in WF for p in PROFILES]):
 for pol,col in [(A,BLUE),(B,TEAL)]:
  for d,style in zip(DELAYS,['-','--',':']):ax.plot(INTERVALS,[ci[(t,w,p,d,'meanPhysicalQueueLength')]['meanA' if pol==A else 'meanB'] for t in INTERVALS],color=col,ls=style,marker='o',label=('A' if pol==A else 'B')+'/'+d)
 ax.set(title=w.title()+' / '+p.title(),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel='Time-weighted mean global physical queue',ylim=(0,None));ax.legend(ncol=2,fontsize=8)
fig.suptitle('Observed queue congestion — holdout run means');finish(fig,'08-physical-queue-length',{'metric':'meanPhysicalQueueLength','cohort':'confirmatory'})
trend('commitmentImbalance','09-commitment-imbalance','Pre-arrival compatible-room imbalance',1,'assignments')
fig,axes=plt.subplots(1,5,figsize=(18,10),sharey=True)
for ax,m in zip(axes,PRIMARY):
 data=[[{'A':0,'inconclusive':1,'B':2}[ci[(t,)+c+(m,)]['classification']] for t in INTERVALS] for c in cells];ax.imshow(data,cmap=ListedColormap([BLUE,GRAY,TEAL]),vmin=0,vmax=2,aspect='auto');ax.set(title=LABELS[m],xticks=range(4),xticklabels=INTERVALS,yticks=range(18),yticklabels=[label(c) for c in cells]);ax.tick_params(axis='x',labelrotation=35)
 for i,row in enumerate(data):
  for j,v in enumerate(row):ax.text(j,i,['A','?','B'][v],ha='center',va='center',color='white')
for ax in axes:ax.set_xlabel('Arrival interval (s)')
fig.text(.5,.005,'A / blue: A benefits; B / teal: B benefits (none); ? / gray: inconclusive. IND / SEQ / PAR: workflows; Hom / Het: duration profiles; S1–S3: delays.',ha='center',fontsize=9)
fig.suptitle('Confirmatory holdout: Holm across 72 cells separately per primary metric');finish(fig,'10-confirmatory-policy-heatmap',{'cohort':'confirmatory','field':'classification'})
fig,axes=plt.subplots(1,4,figsize=(17,10),sharey=True)
for ax,t in zip(axes,INTERVALS):
 for y,c in enumerate(cells):
  r=ci[(t,)+c+('losSeconds',)];color=GRAY if r['pHolm']>=.05 else BLUE if r['meanDelta']>0 else TEAL;ax.errorbar(r['meanDelta'],y,xerr=[[r['meanDelta']-r['ci95Low']],[r['ci95High']-r['meanDelta']]],fmt='o',color=color,capsize=3)
 ax.axvline(0,color=GRAY);ax.set(title=f'{t}s arrivals',yticks=range(18),yticklabels=[label(c) for c in cells],xlabel='Mean LOS B−A (seconds); 95% CI')
axes[0].invert_yaxis();fig.text(.5,.005,'Positive B−A favors A. Blue: Holm-supported A benefit; gray: inconclusive. Horizontal scales differ by panel. IND / SEQ / PAR: workflows; Hom / Het: profiles.',ha='center',fontsize=9);fig.suptitle('Confirmatory paired LOS effects — ordinary intervals, Holm decision colors');finish(fig,'11-confirmatory-effect-forest',{'metric':'losSeconds','cohort':'confirmatory'})
fig,ax=plt.subplots(figsize=(9,7))
for t,marker in zip(INTERVALS,['o','s','^','D']):
 xx=[ci[(t,)+c+('losSeconds',)]['meanDelta']/60 for c in cells];yy=[ci[(t,)+c+('p95LosSeconds',)]['meanDelta']/60 for c in cells]
 ax.scatter(xx,yy,marker=marker,label=f'{t}s',color=[BLUE if x>0 and y>0 else TEAL if x<0 and y<0 else GRAY for x,y in zip(xx,yy)],s=45,alpha=.8)
ax.axvline(0,color=GRAY);ax.axhline(0,color=GRAY);ax.set(xlabel='Mean patient LOS B−A (minutes)',ylabel='P95 patient LOS B−A (minutes)',title='Holdout mean-versus-tail point estimates; each point one cell');ax.legend(handles=[Line2D([],[],marker=m,color='#475569',ls='',label=f'{t}s') for t,m in zip(INTERVALS,['o','s','^','D'])]);fig.text(.5,.01,'Colors describe point-estimate directions only: blue both favor A; teal both favor B; gray mixed or zero. See tables for uncertainty.',ha='center',fontsize=8);finish(fig,'12-mean-tail-tradeoff',{'metrics':['losSeconds','p95LosSeconds'],'cohort':'confirmatory','note':'Point estimates; intervals available in tables and forests'})
fig,axes=plt.subplots(2,2,figsize=(12,8))
for i,p in enumerate(PROFILES):
 for j,m in enumerate(['drainSeconds','makespanSeconds']):
  ax=axes[i,j]
  for pol,col in [(A,BLUE),(B,TEAL)]:ax.plot(INTERVALS,[st.mean(r['metrics'][m] for r in runs if r['arrivalIntervalSeconds']==t and r['processingProfile']==p and r['policy']==pol)/60 for t in INTERVALS],marker='o',color=col,label='A' if pol==A else 'B')
  ax.set(title=p.title()+' / '+m.replace('Seconds',''),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel='Minutes',ylim=(0,None));ax.legend()
fig.suptitle('Holdout full-drain window — descriptive means across workflows/delays/seeds');finish(fig,'13-drain-makespan',{'metrics':['drainSeconds','makespanSeconds'],'cohort':'confirmatory'})
fig,axes=plt.subplots(2,3,figsize=(14,9))
for ax,m in zip(axes.flat,PRIMARY):
 xx=[];yy=[]
 for t in INTERVALS:
  for c in cells:
   e,r=ei[(t,)+c+(m,)],ci[(t,)+c+(m,)];xx.append(e['meanDelta']/60);yy.append(r['meanDelta']/60);color=GRAY if e['classification']=='inconclusive' or r['classification']=='inconclusive' else BLUE if r['meanDelta']>0 else TEAL
   ax.scatter(xx[-1],yy[-1],color=color,s=20,alpha=.75)
 lo=min(xx+yy+[0]);high=max(xx+yy+[0]);ax.plot([lo,high],[lo,high],color=GRAY,ls='--');ax.axhline(0,color=GRAY,lw=.6);ax.axvline(0,color=GRAY,lw=.6);ax.set(title=LABELS[m],xlabel='Exploratory Δ (minutes), n=10',ylabel='Holdout Δ (minutes), n=30')
axes.flat[-1].axis('off');fig.text(.5,.005,'Blue: both cohorts support A after their separate Holm corrections. Gray: at least one cohort is inconclusive. Dashed line denotes equal point estimates.',ha='center',fontsize=9);fig.suptitle('Cross-cohort consistency — independent seed sets, not paired cross-stage contrasts');finish(fig,'14-exploratory-holdout-consistency',{'source':'results/exploratory-holdout-consistency.json'})
save('charts/chart-data.json',dict(charts=records,exploratory=ex,confirmatory=co,historical=hist,serviceMetrics=service))
print('14 publication figures generated in PNG/SVG/PDF',flush=True)
