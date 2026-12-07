"""Publication figures and reports from PA-2 derived data; never executes a simulation."""
import os
import sys
import statistics as st
from pathlib import Path
import analysis as a

os.environ['MPLCONFIGDIR']=str(a.HERE/'plot-cache')
sys.path.insert(0,str(a.ROOT/'artifacts/prearrival-python'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Patch

BLUE,TEAL,GRAY='#2563eb','#0d9488','#9ca3af'
plt.rcParams.update({'font.size':10,'svg.hashsalt':'prearrival-pa2','axes.spines.top':False,'axes.spines.right':False,'pdf.fonttype':42})
CELLS=[(w,p,d) for w in a.WORKFLOWS for p in a.PROFILES for d in a.DELAYS]
SHORT={'INDEPENDENT':'Independent','SEQUENTIAL':'Sequential','PARTIAL':'Partial','HOMOGENEOUS':'Hom','HETEROGENEOUS':'Het'}
LABELS={'physicalWaitSeconds':'Average physical wait','p95PhysicalWaitSeconds':'P95 physical wait','losSeconds':'Average LOS','readyToServiceSeconds':'Average READY-to-service'}

def label(c): return f'{SHORT[c[0]]} / {SHORT[c[1]]} / {c[2]}'
def figure_save(fig,name):
    folder=a.HERE/'charts';folder.mkdir(exist_ok=True)
    fig.savefig(folder/f'{name}.png',dpi=180,bbox_inches='tight')
    fig.savefig(folder/f'{name}.svg',metadata={'Date':None},bbox_inches='tight')
    fig.savefig(folder/f'{name}.pdf',metadata={'CreationDate':None,'ModDate':None},bbox_inches='tight')
    plt.close(fig)

def figures(stats,behavior,trajectories,distributions,cases):
    a.save('chart-data.json',dict(statisticalComparisons=stats,behaviorComparisons=behavior,trajectoryComparisons=trajectories,distributions=distributions,
        timelineSources={name:f'{name}-timeline.json' for name in cases},cellOrder=[list(c) for c in CELLS],
        notes='All patient/service ECDFs are descriptive pooled distributions; no independent patient replication is assumed. CIs are unadjusted; forest colors use Holm support.'))
    for metric,filename in [('losSeconds','paired-los-difference'),('p95PhysicalWaitSeconds','paired-p95-wait-difference'),('readyToServiceSeconds','paired-ready-to-service-difference'),('physicalWaitSeconds','paired-physical-wait-difference')]:
        fig,ax=plt.subplots(figsize=(10,9),layout='constrained')
        for y,c in enumerate(CELLS):
            r=next(x for x in stats if a.cell(x)==c and x['metric']==metric)
            color=GRAY if r['pHolm']>=.05 else BLUE if r['meanDelta']>0 else TEAL
            ax.errorbar(r['meanDelta']/60,y,xerr=[[(r['meanDelta']-r['ci95Low'])/60],[(r['ci95High']-r['meanDelta'])/60]],fmt='o',color=color,capsize=3)
        ax.set_yticks(range(18),[label(c) for c in CELLS]);ax.invert_yaxis();ax.axvline(0,color=GRAY,linestyle='--')
        ax.set_xlabel('Paired difference B − A (minutes); negative favors B, positive favors A')
        ax.set_title(f'{LABELS[metric]}: 30 paired seeds per cell\nUnadjusted 95% Student-t intervals; color indicates Holm-adjusted support')
        ax.grid(axis='x',alpha=.2)
        ax.legend(handles=[Patch(color=BLUE,label='A favored after Holm'),Patch(color=TEAL,label='B favored after Holm'),Patch(color=GRAY,label='Inconclusive after Holm')],loc='lower right',fontsize=8)
        figure_save(fig,filename)
    fig,axes=plt.subplots(1,2,figsize=(10,4.5),layout='constrained'); limit=max(abs(r['percentageDifference']) for r in stats if r['metric']=='losSeconds')
    cmap=LinearSegmentedColormap.from_list('policy',[TEAL,'#f3f4f6',BLUE])
    for ax,p in zip(axes,a.PROFILES):
        rows=[[next(x for x in stats if a.cell(x)==(w,p,d) and x['metric']=='losSeconds') for d in a.DELAYS] for w in a.WORKFLOWS]
        im=ax.imshow([[r['percentageDifference'] for r in row] for row in rows],cmap=cmap,vmin=-limit,vmax=limit,aspect='auto')
        for i,row in enumerate(rows):
            for j,r in enumerate(row): ax.text(j,i,f'{r["percentageDifference"]:+.2f}%'+ (' *' if r['pHolm']<.05 else ''),ha='center',va='center',color='white' if abs(r['percentageDifference'])>limit*.6 else '#111827')
        ax.set_xticks(range(3),a.DELAYS);ax.set_yticks(range(3),[SHORT[w] for w in a.WORKFLOWS]);ax.set_title(p.title())
    fig.colorbar(im,ax=axes,label='100 × (mean B − mean A) / mean A (%)',shrink=.8)
    fig.suptitle('LOS relative difference by workflow and delay\n* Holm p < 0.05 within the 18-cell LOS family');figure_save(fig,'los-percentage-heatmap')
    fig,axes=plt.subplots(2,2,figsize=(15,11),layout='constrained')
    for ax,metric,title in zip(axes.flat,('sameStateStepDisagreementRate','sameStateRoomOnlyDisagreementRate','matchedPatientStepRoomDisagreementRate','matchedPatientOrdinalStepDisagreementRate'),('Same-state: different step','Same-state: same step, different room','Separate trajectories: matched patient/service room','Separate trajectories: matched patient/ordinal step')):
        for y,c in enumerate(CELLS):
            if metric.startswith('sameState'):
                r=next(x for x in behavior if a.cell(x)==c and x['metric']==metric)
                ax.barh(y-.18,r['meanA']*100,height=.34,color=BLUE);ax.barh(y+.18,r['meanB']*100,height=.34,color=TEAL)
            else: ax.barh(y,st.mean(x[metric] for x in trajectories if a.cell(x)==c)*100,color=GRAY,height=.65)
        ax.set_yticks(range(18),[label(c) for c in CELLS],fontsize=8);ax.invert_yaxis();ax.set_xlim(0,100);ax.set_xlabel('Decisions / matched observations (%)');ax.set_title(title,fontsize=11);ax.grid(axis='x',alpha=.2)
    fig.legend(handles=[Patch(color=BLUE,label='A trajectory'),Patch(color=TEAL,label='B trajectory'),Patch(color=GRAY,label='Across trajectories')],loc='outside lower center',ncol=3)
    figure_save(fig,'policy-disagreement')
    fig,axes=plt.subplots(1,3,figsize=(17,9),layout='constrained')
    for ax,metric,title,units in zip(axes,('workloadImbalanceSeconds','prearrivalGapTimeMean','assignmentGap'),('Actual workload imbalance','Outstanding commitment imbalance','Final assignment imbalance'),('Time-weighted room workload SD (s)','Time-weighted within-service pre-arrival gap','Mean absolute assignment count gap')):
        source=stats if metric=='workloadImbalanceSeconds' else behavior
        for y,c in enumerate(CELLS):
            r=next(x for x in source if a.cell(x)==c and x['metric']==metric)
            ax.barh(y-.18,r['meanA'],height=.34,color=BLUE);ax.barh(y+.18,r['meanB'],height=.34,color=TEAL)
        ax.set_yticks(range(18),[label(c) for c in CELLS],fontsize=8);ax.invert_yaxis();ax.set_xlim(left=0);ax.set_xlabel(units);ax.set_title(title);ax.grid(axis='x',alpha=.2)
    fig.legend(handles=[Patch(color=BLUE,label='Policy A'),Patch(color=TEAL,label='Policy B')],loc='outside lower center',ncol=2);figure_save(fig,'workload-and-assignment-imbalance')
    for metric,filename,title in [('losSeconds','patient-los-distributions','Patient LOS'),('waitSeconds','physical-wait-distributions','Physical step waiting'),('completionSeconds','visit-completion-distributions','Visit completion time')]:
        fig,axes=plt.subplots(1,3,figsize=(15,4.5),layout='constrained')
        for ax,(name,data) in zip(axes,distributions.items()):
            for policy,color in ((a.A,BLUE),(a.B,TEAL)):
                xs=sorted(x/60 for x in data[policy][metric]);ax.step(xs,[(i+1)/len(xs) for i in range(len(xs))],where='post',color=color,label='A' if policy==a.A else 'B')
            ax.set_xlim(left=0);ax.set_ylim(0,1);ax.set_xlabel(f'{title} (minutes)');ax.set_ylabel('Empirical cumulative proportion');ax.set_title(label(a.CASES[name]));ax.legend();ax.grid(alpha=.2)
        fig.suptitle(f'{title}: descriptive distributions across 30 saved runs per policy\nPatients/steps are clustered within runs; no patient-level inference');figure_save(fig,filename)
    for name,data in cases.items():
        fig,axes=plt.subplots(2,1,figsize=(13,6.5),layout='constrained',sharex=True)
        for ax,policy,color in zip(axes,(a.A,a.B),(BLUE,TEAL)):
            for r in data[policy]['focusPatientRecords']:
                y=ord(r['step'][-1])-ord('A')
                for left,right,alpha,hatch in [(r['assigned'],r['checked'],.15,'///'),(r['checked'],r['start'],.35,None),(r['start'],r['end'],1,None)]:
                    ax.barh(y,(right-left)/60000,left=left/60000,height=.55,color=color,alpha=alpha,hatch=hatch,edgecolor=color)
                ax.scatter(r['ready']/60000,y,marker='D',s=18,color=GRAY,zorder=4)
            ax.set_yticks(range(5),[f'Service {s}' for s in 'ABCDE']);ax.invert_yaxis();ax.set_title(f'Policy {"A" if policy==a.A else "B"}');ax.grid(axis='x',alpha=.2)
        axes[-1].set_xlabel('Recorded simulation time (minutes since first arrival)');axes[-1].set_xlim(left=0)
        fig.suptitle(f'{label(a.CASES[name])} — seed {data[a.A]["run"]["seed"]}, patient {data["focusPatient"]}\nHatched: assignment→check-in; pale: physical queue; solid: service; diamond: READY')
        figure_save(fig,f'{name}-patient-timeline')
        fig,axes=plt.subplots(3,1,figsize=(13,9),layout='constrained',sharex=True)
        for policy,color in ((a.A,BLUE),(a.B,TEAL)):
            intervals=data[policy]['hospitalIntervals']; ts=[x['startMs']/60000 for x in intervals]+[intervals[-1]['endMs']/60000]
            for ax,metric in zip(axes[:2],('prearrival','physicalQueue')):
                ax.step(ts,[x[metric] for x in intervals]+[0],where='post',color=color,label='A' if policy==a.A else 'B',alpha=.9)
            ends=sorted(t/60000 for t in data[policy]['completions'].values());axes[2].step([0]+ends,[0]+list(range(1,101)),where='post',color=color)
        for ax,labeltext in zip(axes,('Outstanding pre-arrivals (patients)','Physical queue (patients)','Completed visits')):
            ax.set_ylabel(labeltext);ax.set_ylim(bottom=0);ax.grid(alpha=.2)
        axes[0].legend();axes[-1].set_xlim(left=0);axes[-1].set_xlabel('Recorded simulation time (minutes)');fig.suptitle(f'{label(a.CASES[name])} — representative hospital timeline')
        figure_save(fig,f'{name}-hospital-timeline')
        fig,ax=plt.subplots(figsize=(13,4),layout='constrained')
        for y,(policy,room) in enumerate((policy,room) for policy in (a.A,a.B) for room in ('ROOM_A_1','ROOM_A_2')):
            color=BLUE if policy==a.A else TEAL
            for seg in data[policy]['roomIntervals']:
                if seg['room']!=room: continue
                if seg['inProgress'] or seg['prearrival']:
                    ax.broken_barh([(seg['startMs']/60000,(seg['endMs']-seg['startMs'])/60000)],(y-.3,.6),facecolors=color if seg['inProgress'] else '#e5e7eb',hatch=None if seg['inProgress'] else '///',linewidth=0)
        ax.set_yticks(range(4),['A / Room A1','A / Room A2','B / Room A1','B / Room A2']);ax.invert_yaxis();ax.set_xlim(left=0)
        ax.set_xlabel('Recorded simulation time (minutes)');ax.set_title(f'{label(a.CASES[name])}: compatible Service A rooms\nSolid = busy; gray hatch = idle with outstanding pre-arrivals; white = other idle time')
        figure_save(fig,f'{name}-room-idle-timeline')

def markdown_table(headers,rows):
    return '\n'.join(['| '+' | '.join(headers)+' |','| '+' | '.join('---' for _ in headers)+' |']+['| '+' | '.join(map(str,r))+' |' for r in rows])

def reports(stats,behavior,trajectories,cases):
    audit=a.load(a.HERE/'data-audit.json'); selection=a.load(a.HERE/'representative-seeds.json')
    findings=[]
    for metric in a.PRIMARY:
        rr=[r for r in stats if r['metric']==metric]
        findings.append(dict(metric=metric,unadjustedAFavored=sum(r['pUnadjusted']<.05 and r['meanDelta']>0 for r in rr),unadjustedBFavored=sum(r['pUnadjusted']<.05 and r['meanDelta']<0 for r in rr),
            holmAFavored=sum(r['pHolm']<.05 and r['meanDelta']>0 for r in rr),holmBFavored=sum(r['pHolm']<.05 and r['meanDelta']<0 for r in rr),holmInconclusive=sum(r['pHolm']>=.05 for r in rr)))
    a.save('statistical-findings.json',findings)
    lines=['# PA-2 — Deep comparative analysis of pre-arrival workload accounting','',
      '## 1. Introduction','', 'This phase analyzes saved PA-Research observations only. Policy A counts pre-arrival assignments in ETA; Policy B excludes them from ETA but still assigns immediately and retains the identical QR, assignment, queue and dependency lifecycle. No simulator or benchmark was executed. No new policy was introduced.','',
      '## 2. Research questions','', 'When does commitment accounting help, when does it impede observed scheduling, and why can LOS, READY-to-service and completion-window throughput disagree? The central distinction is between the total effect of the policy in these paired synthetic runs and evidence about individual mechanisms: the former is identified by the controlled comparison; the latter is generally descriptive because no mechanism was independently intervened upon.','',
      '## 3. Data and methodology','',
      f'The audit selected **1,080 existing runs and 540 complete pairs**, covering 18 workflow/profile/delay cells with seeds 20261001–20261030. Only S1 (30–60 s), S2 (120–300 s), and S3 (300–900 s) enter statistical analyses. S0 is referenced only as the archived equality control; S4 is excluded. The original {audit["originalManifestFilesVerified"]:,}-file delivery manifest matched at audit. Source inventory and original verification are preserved in data-audit.json.','',
      'Each run contains 100 visits and 500 mandatory services. Inference uses 30 paired seeds per cell, never individual patients/steps as independent replications. Delta = B−A; positive time differences favor A. Means, sample SDs, two-sided Student-t intervals (df=29), raw p-values and per-seed win/tie/loss are recomputed from raw runs. Existing saved aggregate means, SDs, intervals and pair differences must match. Four Holm families are defined separately, each containing the 18 comparisons for one primary metric. Secondary mechanism comparisons are exploratory and unadjusted. Intervals shown remain the original unadjusted 95% intervals; Holm-adjusted p-values govern adjusted support. These families do not control all possible cross-metric or exploratory claims together.','',
      'All selected event logs are independently read in their stored order. At each ASSIGNED event, the pre-assignment READY set and per-room WAITING/CHECKED_IN/IN_PROGRESS counts are reconstructed. Candidate ETA is then derived with the audited formula and tie-breaking; both choices must match the recorded selected and alternate decision. This evaluates the archived state without advancing or generating events. Candidate ETA was **not originally recorded**; candidate fields are explicitly derived, not directly measured. Subsequent check-in and service timestamps are recorded evidence.','',
      'Physical wait = start−queue entry. READY-to-service = start−READY, including time spent doing other steps. LOS = visit completion−visit arrival. The full observation window ends at the last completed visit. Exact per-pair checks confirm **Delta mean LOS = 5 × Delta mean physical wait**: five steps per visit, identical paired travel and service totals, and no unassigned idle gaps imply LOS=sum(travel+queue wait+service). These endpoints are algebraically dependent.','',
      'Throughput = 100×3600/windowSeconds; utilizationPct = 100×totalServiceSeconds/(10×windowSeconds). Therefore utilization/throughput = totalServiceSeconds/36000, fixed within each pair. Their direction is the makespan direction, not an independent indication of patient experience. Mean pre-arrival occupancy also shares the fixed total travel-time numerator and changing window denominator.','',
      'Definitions for new diagnostics: idle-with-pre-arrivals is room-seconds with no service and at least one WAITING assignment; pre-arrival gap is the time-weighted absolute count difference between the two compatible rooms, averaged over five services; assignment gap is the final absolute count difference similarly averaged. Decision-time concentration records choosing a room with more pre-arrivals than its compatible sibling. An avoided-idle-committed alternative means the chosen room has physical workload while an eligible physically empty room has outstanding commitments. This is an observed selection pattern, not a counterfactual lost-service estimate.','',
      '## 4. Statistical comparison','']
    lines += [markdown_table(['Outcome','Raw A / B favored','Holm A / B favored','Holm inconclusive'],[[LABELS[f['metric']],f'{f["unadjustedAFavored"]} / {f["unadjustedBFavored"]}',f'{f["holmAFavored"]} / {f["holmBFavored"]}',f['holmInconclusive']] for f in findings]),'']
    for metric in a.PRIMARY:
        lines += [f'### {LABELS[metric]}','',markdown_table(['Cell','Mean A (s)','Mean B (s)','Delta (s)','Delta %','Paired SD (s)','95% CI (s)','p raw','p Holm','B/tie/A'],[
            [label(a.cell(r)),f'{r["meanA"]:.2f}',f'{r["meanB"]:.2f}',f'{r["meanDelta"]:+.2f}',f'{r["percentageDifference"]:+.2f}',f'{r["sdDelta"]:.2f}',f'[{r["ci95Low"]:.2f}, {r["ci95High"]:.2f}]',f'{r["pUnadjusted"]:.4g}',f'{r["pHolm"]:.4g}',f'{r["bWins"]}/{r["ties"]}/{r["aWins"]}'] for r in stats if r['metric']==metric]),'']
    lines += ['![Paired LOS differences](charts/paired-los-difference.png)','', '![Paired P95 differences](charts/paired-p95-wait-difference.png)','', '![Paired READY-to-service differences](charts/paired-ready-to-service-difference.png)','', '![LOS heatmap](charts/los-percentage-heatmap.png)','']
    for number,(name,c) in enumerate(a.CASES.items(),5):
        data=cases[name]; seed=next(s for s in selection if s['case']==name); rows=[]
        for metric in ('losSeconds','p95PhysicalWaitSeconds','readyToServiceSeconds','throughputPerHour','utilizationPct'):
            r=next(r for r in stats if a.cell(r)==c and r['metric']==metric)
            rows.append([metric,f'{r["meanA"]:.3f}',f'{r["meanB"]:.3f}',f'{r["meanDelta"]:+.3f}',f'[{r["ci95Low"]:.3f}, {r["ci95High"]:.3f}]',f'{r.get("pHolm",r["pUnadjusted"]):.4g}'])
        lines += [f'## {number}. {label(c)} case study','',(a.HERE/f'{name}-interpretation.md').read_text(encoding='utf-8'),'',markdown_table(['Metric (seconds unless rate/%)','A','B','B−A','95% CI','Holm p (primary) / raw p (secondary)'],rows),'',
          f'Representative seed **{seed["seed"]}** minimizes distance to the median of 30 paired LOS differences, breaking ties by smallest seed. Median Delta={seed["medianDeltaLosSeconds"]:.3f} s; selected Delta={seed["selectedDeltaLosSeconds"]:.3f} s; distance={seed["distanceFromMedianSeconds"]:.3f} s. This represents the central LOS effect, not necessarily every secondary metric. Focus patient {data["focusPatient"]}: {data["patientSelectionRule"]}','']
        metricnames=['sameStateStepDisagreementRate','sameStateRoomOnlyDisagreementRate','selectedMorePreThanSiblingRate','selectedPhysicallyEmptyCommittedRate','avoidedIdleCommittedAlternativeRate','assignmentGap','prearrivalGapTimeMean','maxPrearrivalSingleRoom','maxPhysicalQueueSingleRoom','idleWithPrearrivalRoomSeconds','makespanSeconds','completionP50Seconds','completionP95Seconds','tailAfter95Seconds','readyMeanAfterArrivalSeconds','startMeanAfterArrivalSeconds','readyToAssignmentSeconds']
        lines += [markdown_table(['Diagnostic (run mean over 30 seeds)','A','B','B−A'],[[m]+[f'{next(x for x in behavior if a.cell(x)==c and x["metric"]==m)[k]:.3f}' for k in ('meanA','meanB','meanDelta')] for m in metricnames]),'']
        summary=a.load(a.HERE/'case-mechanism-summaries.json')[name]['policySummaries']
        lines += ['Room-level means across the 30 saved runs:','',markdown_table(['Room','Assignments A/B','Busy seconds A/B','Idle seconds A/B','Physical wait seconds A/B'],[
            [summary[a.A]['roomSummaries'][i]['room']]+[f'{summary[a.A]["roomSummaries"][i][m]:.2f} / {summary[a.B]["roomSummaries"][i][m]:.2f}' for m in ('assignments','busySeconds','idleSeconds','meanPhysicalWaitSeconds')] for i in range(10)]),'',
            'Service-level timing means (seconds after visit arrival for READY/start; physical wait is a duration):','',markdown_table(['Service','READY A/B','Start A/B','Physical wait A/B'],[[s]+[f'{summary[a.A]["serviceSummaries"][s][m]:.2f} / {summary[a.B]["serviceSummaries"][s][m]:.2f}' for m in ('readyAfterArrivalSeconds','startAfterArrivalSeconds','physicalWaitSeconds')] for s in summary[a.A]['serviceSummaries']]),'']
        lines += [f'![Patient timeline](charts/{name}-patient-timeline.png)','',f'![Hospital timeline](charts/{name}-hospital-timeline.png)','',f'![Room idle timeline](charts/{name}-room-idle-timeline.png)','',
          'Recorded focus-patient timestamps (minutes from simulation origin; READY/assignment/check-in/queue/start/end are recorded, durations between them are derived):','']
        lines += [markdown_table(['Policy','Step','READY','Assigned','Check-in','Queue','Start','End'],[['A' if policy==a.A else 'B',r['step']]+[f'{r[k]/60000:.2f}' for k in ('ready','assigned','checked','queue','start','end')] for policy in (a.A,a.B) for r in data[policy]['focusPatientRecords']]),'']
        common=data['firstVerifiedCommonStateDivergence']
        if common:
            lines += [f'The first divergence with verified identical preceding history and reconstructed state occurs at {common["A"]["tMs"]/1000:.1f} s for {common["A"]["patient"]}. A selects {common["A"]["selectedStep"]}/{common["A"]["selectedRoom"]}; B selects {common["B"]["selectedStep"]}/{common["B"]["selectedRoom"]}. Its reconstructed candidates are:','',markdown_table(['Step','Room','Pre-arrival','Checked-in','In-progress','ETA A (s)','ETA B (s)'],[[x[k] for k in ('step','room','prearrival','checkedIn','inProgress','etaA','etaB')] for x in common['A']['candidates']]),'']
        lines += [f'Detailed candidates, all room-state intervals, the complete representative patient records and later service timestamps are in `{name}-timeline.json`. The CSV timeline and compressed per-run decision reconstructions retain provenance.','']
    lines += ['## 8. Routing decision analysis','',
      'There are 500 decisions per run and 540,000 selected decisions in scope. The selected and alternate choices yield 1,080,000 exact reconstruction checks. Same-state step differences and same-step room-only differences are counted separately on each trajectory. Matched patient/service room comparison always aligns the same clinical service, while matched patient/ordinal step comparison asks whether the first, second, etc. chosen services differ. Ordinal observations usually occur at different times and states; neither matched-trajectory measure is a same-state causal comparison.','',
      '![Policy disagreement](charts/policy-disagreement.png)','', '![Workload and assignment imbalance](charts/workload-and-assignment-imbalance.png)','',
      '## 9. Event timeline analysis','',
      'Representative seed and patient rules are deterministic and documented above. Gray hatched room intervals directly identify idle capacity while pre-arrivals are outstanding. A long idle-with-commitments interval does not itself establish that another policy could have filled it: the relevant patient may still be travelling, and no alternative future arrivals are invented. Hospital queue and completion curves cover the entire archived observation window. Uncompressed case timelines distinguish recorded timestamps from reconstructed intervals and candidates.','',
      '![Patient LOS distributions](charts/patient-los-distributions.png)','', '![Physical wait distributions](charts/physical-wait-distributions.png)','', '![Completion distributions](charts/visit-completion-distributions.png)','',
      '## 10. Mechanism evaluation','', 'See mechanism-analysis.json and the interpretation supplement below. Mechanism attribution is descriptive unless it refers to an exact identity or directly recorded choice/state.','',
      '## 11. Statistical limitations','',
      'Thirty seeds per cell support paired analysis within the fixed workload; the same seeds across cells imply cross-cell correlations. Holm is valid without independence but its families are metric-specific, not all conceivable analyses. LOS and mean physical wait are algebraically linked; throughput and utilization are linked by fixed service work. Secondary comparisons are exploratory. Failure to reject is not equivalence. Representative seeds are chosen by median LOS effect and cannot represent all queue tails. ECDFs pool patient/step observations descriptively, with no independent-patient confidence intervals.','',
      'The synthetic batch is highly loaded (100 arrivals every 10 s), with five mandatory services, ten always-available rooms, keyed independent service durations, successful QR check-in, no no-shows, no staffing interruptions or manual priorities, and room-independent travel. Candidate reconstruction tests selector equivalence on observed states; it does not establish unseen counterfactual future outcomes or applicability to live hospital traffic.','',
      '## 12. Practical implications','',
      'The current SYSTEM policy should not be changed on this evidence alone. The paired experiment establishes conditional effects in this synthetic model, not a universally better production policy or the value of a new mixed policy. It shows why pre-arrival accounting is a meaningful design choice, and why evaluation must include DAG scheduling, patient tails and service capacity rather than a single average.','',
      '## 13. Conclusion','', 'The interpretation supplement gives the scenario-specific answers and mechanism classifications. No production recommendation to switch is made.','',
      '## 14. Future work','',
      'Before considering a change: calibrate arrivals, travel/check-in delays and service variability against real operational data; include staffing, no-shows, token expiry, queue priorities and room geography; predefine clinical/practical effect thresholds and outcome priorities; validate over independent workload/seed sets; measure intermediate commitment concentrations and idle opportunity; and use an appropriately governed prospective shadow or staged evaluation. Mechanism-isolating interventions and alternative load levels would be needed to distinguish room commitment effects from DAG order effects. None of those experiments is run in PA-2.','']
    supplement=a.HERE/'interpretation.md'
    if supplement.exists(): lines += ['## Interpretation supplement','',supplement.read_text(encoding='utf-8')]
    if (a.HERE/'validation-results.json').exists():
        v=a.load(a.HERE/'validation-results.json'); tests=a.load(a.HERE/'analysis-tests.json'); integrity=a.load(a.HERE/'integrity-after.json')
        lines += ['## Validation and reproducibility','',
            f'Final independent verification passed for {v["selectedRuns"]:,} existing runs, {v["pairedComparisons"]} pairs, {v["archivedEventsCounted"]:,} recorded events and {v["recordedDecisionRowsRechecked"]:,} decisions. All {v["independentlyCheckedStatisticalRows"]} statistical rows, 72 adjusted primary p-values, representative choices, timeline ordering and chart-source tables were checked. All {tests["testsRun"]} analysis tests passed, with no failures, errors or skips. All {integrity["protectedFiles"]:,} protected files remain byte-identical. New simulation runs and benchmark executions: zero.','',
            'Detailed evidence: [validation-results.json](validation-results.json), [analysis-tests.json](analysis-tests.json), [integrity-after.json](integrity-after.json), [reproducibility.json](reproducibility.json). Exact commands and source artifact paths: [README.md](README.md). Figure source datasets: [chart-data.json](chart-data.json). All figures are available in PNG, SVG and PDF in [charts/](charts/).','']
    (a.HERE/'detailed-report.md').write_text('\n'.join(lines),encoding='utf-8')
    executive=['# PA-2 Executive summary','','PA-2 analyzes the existing S1–S3 subset: 1,080 runs, 540 paired comparisons, 18 scenario cells and 30 seeds per cell. No simulation was rerun. A counts pre-arrival commitments in ETA; B still assigns immediately but omits those commitments from ETA.','',
        markdown_table(['Primary metric','Holm favors A','Holm favors B','Inconclusive'],[[LABELS[x['metric']],x['holmAFavored'],x['holmBFavored'],x['holmInconclusive']] for x in findings]),'',
        'Adjustment is Holm within each metric’s 18-cell family. Original unadjusted intervals are preserved. LOS and mean physical waiting are dependent, as are throughput and utilization; these counts must not be treated as independent evidence.','']
    if (a.HERE/'executive-conclusions.md').exists(): executive += [(a.HERE/'executive-conclusions.md').read_text(encoding='utf-8')]
    executive += ['','Full methods, 18-cell tables, representative timelines and plots: [detailed-report.md](detailed-report.md). Reproduction instructions: [README.md](README.md).']
    (a.HERE/'executive-summary.md').write_text('\n'.join(executive),encoding='utf-8')

if __name__=='__main__':
    stats=a.load(a.HERE/'statistical-comparisons.json');behavior=a.load(a.HERE/'behavior-comparisons.json');trajectories=a.load(a.HERE/'trajectory-comparisons.json');distributions=a.load(a.HERE/'case-distributions.json');cases={name:a.load(a.HERE/f'{name}-timeline.json') for name in a.CASES}
    if '--report-only' not in sys.argv: figures(stats,behavior,trajectories,distributions,cases)
    reports(stats,behavior,trajectories,cases)
    print('Reports and requested figures generated from archived-data analysis')
