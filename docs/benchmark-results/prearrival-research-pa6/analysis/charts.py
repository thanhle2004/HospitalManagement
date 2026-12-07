from common import *
import os
os.environ['MPLCONFIGDIR']=str(HERE/'analysis/matplotlib-cache');sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch,FancyArrowPatch
from matplotlib.lines import Line2D
from matplotlib.colors import TwoSlopeNorm
BLUE,TEAL,GRAY='#2563eb','#0d9488','#94a3b8';DARK='#334155'
plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'savefig.dpi':180,'svg.hashsalt':'pa6'})
data=read('analysis/unified-results.json');claims=read('analysis/claims.json');factors=read('analysis/factor-summary.json');practical=read('analysis/practical-significance.json');summaries=read('analysis/primary-metrics-summary.json')
idx={(r['cohort'],r['arrivalIntervalSeconds'])+cell(r)+(r['metric'],):r for r in data};cells=[(w,p,d) for w in WF for p in PROFILES for d in DELAYS];manifest=[]
def celllabel(c):return f'{c[0][:3]}/{"Hom" if c[1]=="HOMOGENEOUS" else "Het"}/{c[2]}'
def finish(fig,name,caption,source):
 fig.suptitle(caption,fontsize=14);fig.tight_layout(rect=(0,.06,1,.94));(HERE/'charts').mkdir(exist_ok=True)
 for ext in ('png','svg','pdf'):fig.savefig(HERE/'charts'/f'{name}.{ext}',bbox_inches='tight')
 plt.close(fig);manifest.append(dict(number=len(manifest)+1,name=name,caption=caption,source=source))
def box(ax,x,y,w,h,title,body,color=BLUE):
 ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle='round,pad=.015',facecolor='#f8fafc',edgecolor=color,lw=1.5));ax.text(x+w/2,y+h-.07,title,ha='center',va='top',weight='bold',color=color);ax.text(x+w/2,y+h/2-.025,body,ha='center',va='center',fontsize=10,linespacing=1.5)
fig,ax=plt.subplots(figsize=(16,5));ax.set(xlim=(0,1),ylim=(0,1));ax.axis('off')
timeline=[('PA-1','Initial A/B benchmark\n1,800 original runs\nS0–S4; 10s','Historical discovery'),('PA-2','Statistical reanalysis\n1,080 reused runs\nS1–S3; 10s','No new simulations'),('PA-3','Mechanism analysis\n1,080 reused runs\nRecorded trajectories','No new simulations'),('PA-4','Arrival sensitivity\n2,160 added runs\n30s and 60s','1,080 historical reused'),('PA-5','Capacity + holdout\n1,440 fresh discovery\n4,320 locked holdout','150/240/450/600s')]
for j,(title,body,note) in enumerate(timeline):
 x=.015+j*.2;box(ax,x,.27,.17,.57,title,body,BLUE if j==4 else DARK);ax.text(x+.085,.17,note,ha='center',fontsize=9)
 if j<4:ax.annotate('',xy=(x+.195,.55),xytext=(x+.175,.55),arrowprops=dict(arrowstyle='->',color=GRAY))
fig.text(.5,.01,'9,720 unique experimental identities; 4,860 pairs. Reanalysis and deterministic validation replays do not add independent runs. PA-5 fixtures excluded.',ha='center',fontsize=10)
finish(fig,'01-research-timeline','Research provenance: PA-1 through PA-5',{'claims':['uniqueExperimentalRuns','uniquePairs'],'phaseDefinitions':'evidence-inventory.md'})
fig,ax=plt.subplots(figsize=(13,7));ax.set(xlim=(0,1),ylim=(0,1));ax.axis('off')
box(ax,.03,.61,.94,.28,'Shared routing and lifecycle','READY eligibility → joint step/room selector → WAITING + QR → check-in → physical FIFO → service → completion',DARK)
box(ax,.03,.14,.44,.36,'Policy A: include pre-arrival work','ETA = (P + Q + I) × expected service time\nP: outstanding pre-arrival assignments',BLUE)
box(ax,.53,.14,.44,.36,'Policy B: exclude P from ETA','ETA = (Q + I) × expected service time\nPre-arrival assignment and QR remain',TEAL)
fig.text(.5,.01,'Q = checked-in physical waiting; I = in-progress service. Same selector and tie-break. Step/room changes are consequences of accounting.',ha='center',fontsize=10)
finish(fig,'02-policy-accounting','One workload-accounting intervention; two existing policies',{'source':'Backend/src/modules/simulation/prearrival-research/simulator.ts:choose'})
fig,ax=plt.subplots(figsize=(13,5));ax.axis('off');table=[['Historical S1–S3','10 / 30 / 60','3 × 2 × 3','30 reused','54','3,240'],['PA-5 exploratory','150 / 240 / 450 / 600','3 × 2 × 3','10 fresh','72','1,440'],['PA-5 holdout','150 / 240 / 450 / 600','3 × 2 × 3','30 reserved','72','4,320'],['PA-1 extra controls','10','3 × 2 × 2 (S0/S4)','30 historical','12','720']]
tab=ax.table(cellText=table,colLabels=['Evidence cohort','Arrival spacing (s)','Workflow × profile × delay','Paired seeds/cell','Cells','A+B runs'],loc='center',cellLoc='center',colWidths=[.2,.24,.23,.16,.07,.1]);tab.auto_set_font_size(False);tab.set_fontsize(10);tab.scale(1,2.8)
fig.text(.5,.01,'Every run: 100 visits × 5 services; 10 rooms; exactly A and B. PA-5 exploratory and holdout share factors, not seeds.',ha='center')
finish(fig,'03-factor-matrix','Experimental matrix and provenance',{'source':'analysis/unique-run-inventory.csv'})
def trend(metric,name):
 fig,axes=plt.subplots(3,2,figsize=(15,12))
 for ax,(w,p) in zip(axes.flat,[(w,p) for w in WF for p in PROFILES]):
  for d,mark,offset in zip(DELAYS,['o','s','^'],[.97,1,1.03]):
   for t in INTERVALS:
    cohort='historical exploratory' if t<=60 else 'PA-5 holdout';r=idx[(cohort,t,w,p,d,metric)];color=GRAY if t<=60 or r['classification']=='inconclusive' else BLUE if r['meanDelta']>0 else TEAL
    ax.errorbar(t*offset,r['meanDelta']/60,yerr=[[(r['meanDelta']-r['ci95Low'])/60],[(r['ci95High']-r['meanDelta'])/60]],fmt=mark,color=color,capsize=2,markersize=4)
  ax.axhline(0,color=GRAY,lw=.8);ax.axvspan(8,75,color='#f1f5f9',zorder=-1);ax.set_xscale('log');ax.set(xticks=INTERVALS,xticklabels=['10H','30H','60H','150','240','450','600'],title=w.title()+' / '+p.title(),xlabel='Arrival interval (s; log scale)',ylabel='B − A (minutes)');ax.tick_params(axis='x',rotation=30)
 fig.legend(handles=[Line2D([],[],color=DARK,marker=m,ls='',label=d) for d,m in zip(DELAYS,['o','s','^'])],loc='lower center',bbox_to_anchor=(.5,.028),ncol=3,fontsize=9)
 fig.text(.5,.012,'H: historical exploratory (54-cell Holm families). Other points: PA-5 holdout (72-cell families). Ordinary paired 95% CIs; no cross-cohort pairing.',ha='center',fontsize=9)
 finish(fig,name,LABELS[metric]+' — saved historical and confirmatory effects',{'metric':metric,'cohorts':['historical exploratory','PA-5 holdout'],'source':'analysis/unified-results.json'})
for metric,name in [('losSeconds','04-mean-los'),('p95LosSeconds','05-p95-patient-los'),('physicalWaitSeconds','06-mean-physical-wait'),('readyToServiceSeconds','07-ready-to-service')]:trend(metric,name)
fig,axes=plt.subplots(1,2,figsize=(13,5))
for ax,p in zip(axes,PROFILES):
 for s,mark in zip('ABCDE',['o','s','^','D','v']):
  if p=='HOMOGENEOUS' and s!='A':continue
  e=300 if p=='HOMOGENEOUS' else dict(A=300,B=600,C=420,D=900,E=240)[s]
  ax.scatter(INTERVALS,[e/(2*t) for t in INTERVALS],marker=mark,label='A = B = C = D = E' if p=='HOMOGENEOUS' else s,color='#d97706' if s=='D' else DARK)
 ax.axhline(1,color='black',ls='--',label='Nominal boundary');ax.set_xscale('log');ax.set_yscale('log');ax.set(title=p.title(),xticks=INTERVALS,xticklabels=INTERVALS,xlabel='Arrival interval (s)',ylabel='Expected demand / service capacity');ax.tick_params(axis='x',rotation=35);ax.legend(fontsize=8,ncol=2)
fig.text(.5,.01,'Load = expected service seconds / (2 rooms × arrival interval). This is not observed utilization. Only tested intervals are plotted.',ha='center',fontsize=10)
finish(fig,'08-nominal-capacity','Service-specific nominal capacity across the tested intervals',{'formula':'expectedSeconds/(2*interval)','durations':{'homogeneous':[300]*5,'heterogeneous':[300,600,420,900,240]}})
fig,ax=plt.subplots(figsize=(12,10));matrix=[[idx[('historical exploratory' if t<=60 else 'PA-5 holdout',t)+c+('losSeconds',)]['meanDelta']/60 for t in INTERVALS] for c in cells];limit=max(abs(v) for row in matrix for v in row)
im=ax.imshow(matrix,cmap=matplotlib.colors.LinearSegmentedColormap.from_list('policy',[TEAL,'#f8fafc',BLUE]),norm=TwoSlopeNorm(vmin=-limit,vcenter=0,vmax=limit),aspect='auto')
for i,row in enumerate(matrix):
 for j,v in enumerate(row):ax.text(j,i,f'{v:+.1f}',ha='center',va='center',fontsize=9,color='white' if abs(v)>limit*.55 else DARK)
ax.axvline(2.5,color='black',lw=2);ax.set(xticks=range(7),xticklabels=['10H','30H','60H','150C','240C','450C','600C'],yticks=range(18),yticklabels=[celllabel(c) for c in cells],xlabel='Arrival interval (s); H historical, C holdout');fig.colorbar(im,ax=ax,label='Mean LOS B−A (minutes)')
fig.text(.5,.01,'Point estimates only; uncertainty and Holm decisions are in the unified tables. No clinical threshold is encoded by color.',ha='center',fontsize=10)
finish(fig,'09-effect-size-heatmap','Mean LOS effect sizes across all tested conditions',{'metric':'losSeconds','source':'analysis/unified-results.json'})
for factor,name,title in [('workflow','10-workflow-effects','Workflow-specific mean LOS effects'),('delay','11-delay-effects','Delay-specific mean LOS effects')]:
 levels=WF if factor=='workflow' else DELAYS;fig,axes=plt.subplots(1,len(levels),figsize=(15,5),sharey=True)
 for ax,level in zip(axes,levels):
  for r in factors:
   if r['factor']==factor and r['level']==level:
    t=r['arrivalIntervalSeconds'];ax.scatter(t,r['descriptiveMeanDeltaSeconds']/60,color=GRAY if t<=60 else BLUE,s=55,marker='x' if t<=60 else 'o');ax.vlines(t,r['minDeltaSeconds']/60,r['maxDeltaSeconds']/60,color=GRAY,lw=1)
  ax.axhline(0,color=GRAY,lw=.8);ax.set_xscale('log');ax.set(title=level.title(),xticks=INTERVALS,xticklabels=['10H','30H','60H','150','240','450','600'],xlabel='Arrival interval (s)',ylabel='B−A mean LOS (minutes)');ax.tick_params(axis='x',rotation=40)
 fig.text(.5,.01,'Dots: equal-weight cell means; vertical lines: range of cell point estimates, NOT confidence intervals. H: historical; other points: holdout.',ha='center',fontsize=9)
 finish(fig,name,title,{'factor':factor,'source':'analysis/factor-summary.json','uncertainty':'Ranges of heterogeneous cell means, not confidence intervals'})
fig,axes=plt.subplots(1,2,figsize=(15,10),sharey=True)
for i,c in enumerate(cells):
 r=idx[('PA-5 holdout',600)+c+('losSeconds',)];den=r['meanA']/100;color=BLUE if r['classification']=='A' else GRAY
 for ax,scale in zip(axes,[den,1]):ax.errorbar(r['meanDelta']/scale,i,xerr=[[(r['meanDelta']-r['ci95Low'])/scale],[(r['ci95High']-r['meanDelta'])/scale]],fmt='o',color=color,capsize=3)
axes[0].axvspan(-5,5,color='#e2e8f0');axes[0].axvline(0,color=GRAY);axes[1].axvline(0,color=GRAY)
for ax in axes:ax.set(yticks=range(18),yticklabels=[celllabel(c) for c in cells])
axes[0].invert_yaxis();axes[0].set_xlabel('(B−A) / A mean (%)');axes[1].set_xlabel('B−A mean LOS (seconds)')
fig.text(.5,.01,'Ordinary paired 95% intervals. Shading: illustrative ±5%-of-A screen; 16/18 contained. Not a formal equivalence or clinical margin.',ha='center',fontsize=10)
finish(fig,'12-practical-600s','Statistical and practical effect size at 600-second arrivals',{'source':'analysis/unified-results.json','screen':'5% of estimated A cell mean'})
fig,axes=plt.subplots(2,3,figsize=(14,9))
for ax,m in zip(axes.flat,PRIMARY):
 pairs=[(idx[('PA-5 exploratory',t)+c+(m,)],idx[('PA-5 holdout',t)+c+(m,)]) for t in (150,240,450,600) for c in cells]
 xx=[a['meanDelta']/60 for a,b in pairs];yy=[b['meanDelta']/60 for a,b in pairs];colors=[BLUE if a['classification']==b['classification']=='A' else GRAY for a,b in pairs];ax.scatter(xx,yy,c=colors,s=22);low=min(xx+yy+[0]);high=max(xx+yy+[0]);ax.plot([low,high],[low,high],ls='--',color=GRAY);ax.set(title=LABELS[m],xlabel='Exploratory B−A (minutes), n=10',ylabel='Holdout B−A (minutes), n=30')
axes.flat[-1].axis('off');fig.text(.5,.01,'Different seeds, no cross-stage paired test. Blue: both stage-specific Holm decisions favor A. Gray: at least one is inconclusive.',ha='center',fontsize=10)
finish(fig,'13-exploratory-holdout','Exploratory versus holdout consistency',{'source':'analysis/unified-results.json','cohorts':['PA-5 exploratory','PA-5 holdout']})
fig,ax=plt.subplots(figsize=(13,6));aa=[claims['holdoutPrimaryCounts'][m]['A'] for m in PRIMARY];bb=[claims['holdoutPrimaryCounts'][m]['B'] for m in PRIMARY];uu=[claims['holdoutPrimaryCounts'][m]['inconclusive'] for m in PRIMARY];ys=range(5)
ax.barh(ys,aa,color=BLUE,label='A benefit');ax.barh(ys,bb,left=aa,color=TEAL,label='B benefit');ax.barh(ys,uu,left=[a+b for a,b in zip(aa,bb)],color=GRAY,label='Inconclusive')
for y,a,b,u in zip(ys,aa,bb,uu):ax.text(a/2,y,str(a),ha='center',va='center',color='white');ax.text(a+b+u/2,y,str(u),ha='center',va='center',color='white')
ax.set(yticks=list(ys),yticklabels=[LABELS[m] for m in PRIMARY],xlabel='Scenario cells (72 per metric)',xlim=(0,72));ax.invert_yaxis();ax.legend(ncol=3,loc='lower center',bbox_to_anchor=(.5,-.23));fig.text(.5,.005,'Five separate 72-cell Holm families; no B-supported cell. Dependent metrics are not independent replications. Inconclusive does not mean equivalent.',ha='center',fontsize=9)
finish(fig,'14-evidence-summary','Independent holdout evidence and uncertainty',{'source':'analysis/claims.json','field':'holdoutPrimaryCounts'})
save('charts/chart-data.json',dict(figures=manifest,unified=data,factors=factors,primarySummary=summaries,claims=claims,practical=practical))
print('Fourteen synthesis figures saved as PNG, SVG and PDF; no simulated or interpolated observations',flush=True)
