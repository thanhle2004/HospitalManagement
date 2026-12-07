from common import *
import os
os.environ['MPLCONFIGDIR']=str(HERE/'validation/matplotlib-cache');sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.colors import ListedColormap, LinearSegmentedColormap
BLUE,TEAL,GRAY='#2563eb','#0d9488','#94a3b8'
plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'savefig.dpi':170,'svg.hashsalt':'pa4'})
summary=read('results/aggregated-metrics.json');inter=read('results/workload-interactions.json');runs=read('results/run-metrics.json')
ix={(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],):r for r in summary};cells=[(w,p,d) for w in WF for p in PROFILES for d in DELAYS];charts=[]
def label(c):return '/'.join([c[0][:3],'Hom' if c[1]=='HOMOGENEOUS' else 'Het',c[2]])
def finish(fig,name,source):
 fig.tight_layout(rect=(0,.025,1,.96))
 for ext in ('png','svg','pdf'):
  p=HERE/'charts'/f'{name}.{ext}';p.parent.mkdir(parents=True,exist_ok=True);fig.savefig(p,bbox_inches='tight')
 plt.close(fig);charts.append(dict(name=name,source=source))
def trend(metric,name,title,scale=60,unit='minutes'):
 fig,axes=plt.subplots(3,2,figsize=(13,11))
 for ax,(w,p) in zip(axes.flat,[(w,p) for w in WF for p in PROFILES]):
  for d,style,marker in zip(DELAYS,['-','--',':'],['o','s','^']):
   rs=[ix[(t,w,p,d,metric)] for t in INTERVALS];ax.plot(INTERVALS,[r['meanDelta']/scale for r in rs],color='#64748b',ls=style,label=d)
   for t,r in zip(INTERVALS,rs):
    uncertain=r['pHolm']>=.05 if 'pHolm' in r else r['ci95Low']<=0<=r['ci95High']
    col=GRAY if uncertain else BLUE if r['meanDelta']>0 else TEAL
    ax.errorbar(t,r['meanDelta']/scale,yerr=[[max(0,(r['meanDelta']-r['ci95Low'])/scale)],[max(0,(r['ci95High']-r['meanDelta'])/scale)]],fmt=marker,color=col,capsize=3)
  ax.axhline(0,color=GRAY,lw=.8);ax.set(title=w.title()+' / '+p.title(),xticks=INTERVALS,xlabel='Arrival interval (seconds)',ylabel=f'B − A ({unit})');ax.legend(title='Check-in delay',fontsize=8);ax.grid(alpha=.2)
 fig.suptitle(title+' — paired 95% CI (unadjusted)');fig.text(.5,.005,'Blue: positive Δ; teal: negative Δ; gray: primary Holm-inconclusive or secondary CI crosses zero. Delay uses line style.',ha='center',fontsize=9)
 finish(fig,name,{'table':'aggregated-metrics.json','metric':metric})
trend('losSeconds','01-mean-los','Mean patient LOS difference')
trend('p95PhysicalWaitSeconds','02-p95-physical-wait','P95 physical queue wait difference')
trend('p95LosSeconds','03-p95-patient-los','P95 patient LOS difference')
trend('readyToServiceSeconds','04-ready-to-service','Mean READY-to-service difference')
fig,axes=plt.subplots(1,2,figsize=(12,8))
for ax,p in zip(axes,PROFILES):
 cc=[(w,p,d) for w in WF for d in DELAYS];data=[[ix[(t,)+c+('losSeconds',)]['percentageDifference'] for t in INTERVALS] for c in cc]
 limit=max(abs(v) for r in summary if r['metric']=='losSeconds' for v in [r['percentageDifference']]);im=ax.imshow(data,cmap=LinearSegmentedColormap.from_list('policy-delta',[TEAL,'#ffffff',BLUE]),vmin=-limit,vmax=limit,aspect='auto')
 ax.set(title=p.title(),xticks=range(3),xticklabels=['10s','30s','60s'],yticks=range(9),yticklabels=[label(c) for c in cc])
 for i,row in enumerate(data):
  for j,v in enumerate(row):ax.text(j,i,f'{v:+.1f}%',ha='center',va='center',fontsize=9)
 fig.colorbar(im,ax=ax,label='Mean LOS (B−A)/A (%)',shrink=.7)
fig.suptitle('Workload × workflow: relative mean LOS effects (observed means)');finish(fig,'05-workload-workflow-heatmap',{'table':'aggregated-metrics.json','metric':'losSeconds','field':'percentageDifference'})
fig,axes=plt.subplots(1,5,figsize=(17,10),sharey=True)
for ax,m,title in zip(axes,PRIMARY,['Mean wait','P95 wait','Mean LOS','P95 LOS','READY→start']):
 data=[[{'A':0,'inconclusive':1,'B':2}[ix[(t,)+c+(m,)]['classification']] for t in INTERVALS] for c in cells];ax.imshow(data,cmap=ListedColormap([BLUE,GRAY,TEAL]),vmin=0,vmax=2,aspect='auto')
 ax.set(title=title,xticks=range(3),xticklabels=['10s','30s','60s'],yticks=range(18),yticklabels=[label(c) for c in cells])
 for i,row in enumerate(data):
  for j,v in enumerate(row):ax.text(j,i,['A','?','B'][v],ha='center',va='center',color='white')
fig.suptitle('Primary results: Holm correction over 54 cells separately per metric');finish(fig,'06-primary-evidence-matrix',{'table':'holm-primary.json','field':'classification'})
trend('commitmentImbalance','07-commitment-concentration','Time-weighted pre-arrival concentration difference',1,'assignments')
trend('physicalQueueImbalance','08-queue-imbalance','Time-weighted physical queue imbalance difference',1,'patients')
fig,axes=plt.subplots(3,2,figsize=(13,11))
for ax,(w,p) in zip(axes.flat,[(w,p) for w in WF for p in PROFILES]):
 for pol,col in [(A,BLUE),(B,TEAL)]:
  for d,style in zip(DELAYS,['-','--',':']):
   vals=[ix[(t,w,p,d,'utilizationPct')]['meanA' if pol==A else 'meanB'] for t in INTERVALS];ax.plot(INTERVALS,vals,color=col,ls=style,marker='o',label=('A' if pol==A else 'B')+'/'+d)
 ax.set(title=w.title()+' / '+p.title(),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel='Full-window room utilization (%)',ylim=(0,100));ax.legend(ncol=2,fontsize=8)
fig.suptitle('Observed utilization — 30-seed means; includes startup and full drain');finish(fig,'09-realized-utilization',{'table':'aggregated-metrics.json','metric':'utilizationPct','fields':['meanA','meanB']})
fig,axes=plt.subplots(2,3,figsize=(14,9));focus=[('SEQUENTIAL','HOMOGENEOUS','S3'),('PARTIAL','HOMOGENEOUS','S3'),('INDEPENDENT','HETEROGENEOUS','S3')]
for j,c in enumerate(focus):
 for i,(m,scale,unit) in enumerate([('makespanSeconds',60,'Minutes'),('throughputPerHour',1,'Completed visits/hour')]):
  ax=axes[i,j]
  for pol,col in [(A,BLUE),(B,TEAL)]:
   rs=[ix[(t,)+c+(m,)] for t in INTERVALS];ax.errorbar(INTERVALS,[r['meanA' if pol==A else 'meanB']/scale for r in rs],yerr=[2.045229642132753*r['sdA' if pol==A else 'sdB']/math.sqrt(30)/scale for r in rs],color=col,marker='o',label='A' if pol==A else 'B',capsize=3)
  ax.set(title=label(c),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel=unit,ylim=(0,None));ax.legend()
fig.suptitle('Completion window and throughput — policy mean 95% CI; same denominator');finish(fig,'10-makespan-throughput',{'table':'aggregated-metrics.json','metrics':['makespanSeconds','throughputPerHour'],'focusCells':focus})
for metric in PRIMARY:
 fig,axes=plt.subplots(1,3,figsize=(15,9),sharey=True)
 for ax,(lo,hi) in zip(axes,[(10,30),(10,60),(30,60)]):
  for y,c in enumerate(cells):
   r=next(r for r in inter if cell(r)==c and r['metric']==metric and r['fromIntervalSeconds']==lo and r['toIntervalSeconds']==hi);col=GRAY if r['pHolmExploratory']>=.05 else BLUE if r['meanDelta']>0 else TEAL
   ax.errorbar(r['meanDelta']/60,y,xerr=[[(r['meanDelta']-r['ci95Low'])/60],[(r['ci95High']-r['meanDelta'])/60]],fmt='o',color=col,capsize=3)
  ax.axvline(0,color=GRAY,lw=.8);ax.set(title=f'Δ({hi}s) − Δ({lo}s)',yticks=range(18),yticklabels=[label(c) for c in cells],xlabel='Interaction (minutes); paired 95% CI')
 axes[0].invert_yaxis();fig.suptitle(metric+' — within-seed workload interaction; exploratory Holm colors');finish(fig,'11-interaction-'+metric,{'table':'workload-interactions.json','metric':metric})
fig,axes=plt.subplots(1,3,figsize=(15,5))
for ax,c in zip(axes,focus):
 for m,style in [('losSeconds','-'),('p95LosSeconds','--')]:
  rs=[ix[(t,)+c+(m,)] for t in INTERVALS];ax.plot(INTERVALS,[r['meanDelta']/60 for r in rs],color='#64748b',ls=style,label='Mean LOS Δ' if m=='losSeconds' else 'P95 LOS Δ')
  for t,r in zip(INTERVALS,rs):ax.errorbar(t,r['meanDelta']/60,yerr=[[(r['meanDelta']-r['ci95Low'])/60],[(r['ci95High']-r['meanDelta'])/60]],color=GRAY if r['pHolm']>=.05 else BLUE if r['meanDelta']>0 else TEAL,fmt='o',capsize=3)
 ax.axhline(0,color=GRAY,lw=.8);ax.set(title=label(c),xticks=INTERVALS,xlabel='Arrival interval (s)',ylabel='B − A (minutes)');ax.legend()
fig.suptitle('Three contrasting cases — mean versus patient tail; paired 95% CI');finish(fig,'12-contrasting-scenario-trends',{'table':'aggregated-metrics.json','metrics':['losSeconds','p95LosSeconds'],'focusCells':focus})
save('charts/chart-data.json',dict(charts=charts,aggregatedMetrics=summary,interactionContrasts=inter))
print(f'Generated {len(charts)} figures in PNG/SVG/PDF',flush=True)
