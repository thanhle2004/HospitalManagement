"""Descriptive mechanism summaries and evidence ledger, using PA-2 analysis tables."""
import statistics as st
import analysis as a

def main():
    stats=a.load(a.HERE/'statistical-comparisons.json'); derived=a.load(a.HERE/'derived-run-metrics.json')
    behavior=a.load(a.HERE/'behavior-comparisons.json'); trajectories=a.load(a.HERE/'trajectory-comparisons.json')
    pairs=a.load(a.HERE/'paired-differences.json'); summaries={}
    for name,c in a.CASES.items():
        rr=[r for r in derived if a.cell(r)==c]
        out={'cell':list(c),'policySummaries':{},'trajectoryComparison':{}}
        for policy in (a.A,a.B):
            pp=[r for r in rr if r['policy']==policy]; values={k:st.mean(r[k] for r in pp) for k,v in pp[0].items() if isinstance(v,(int,float)) and k!='seed'}
            values['roomSummaries']=[{k:room[k] if k=='room' else st.mean(r['roomSummaries'][i][k] for r in pp) for k in room} for i,room in enumerate(pp[0]['roomSummaries'])]
            values['serviceSummaries']={s:{k:st.mean(r['serviceSummaries'][s][k] for r in pp) for k in v} for s,v in pp[0]['serviceSummaries'].items()}
            values['firstStepProportions']={s:sum(r['firstStepCounts'].get(s,0) for r in pp)/3000 for s in pp[0]['serviceSummaries']}
            values['stepOrderCounts']={}
            for r in pp:
                for order,count in r['stepOrderCounts'].items(): values['stepOrderCounts'][order]=values['stepOrderCounts'].get(order,0)+count
            out['policySummaries'][policy]=values
        tt=[r for r in trajectories if a.cell(r)==c]
        out['trajectoryComparison']={k:st.mean(r[k] for r in tt) for k,v in tt[0].items() if isinstance(v,(int,float)) and k!='seed'}
        aa,bb=[out['policySummaries'][policy] for policy in (a.A,a.B)]
        startdelta=bb['startMeanAfterArrivalSeconds']-aa['startMeanAfterArrivalSeconds']; readydelta=bb['readyMeanAfterArrivalSeconds']-aa['readyMeanAfterArrivalSeconds']
        expected=next(r['meanDelta'] for r in stats if a.cell(r)==c and r['metric']=='readyToServiceSeconds')
        a.close(startdelta-readydelta,expected)
        out['readyToServiceDecomposition']={'deltaMeanStartSeconds':startdelta,'deltaMeanReadySeconds':readydelta,'deltaReadyToServiceSeconds':expected}
        out['makespanDecomposition']={k:bb[k]-aa[k] for k in ('makespanSeconds','completionP95Seconds','tailAfter95Seconds')}
        a.close(out['makespanDecomposition']['makespanSeconds'],out['makespanDecomposition']['completionP95Seconds']+out['makespanDecomposition']['tailAfter95Seconds'])
        summaries[name]=out
    a.save('case-mechanism-summaries.json',summaries)
    tail=[]
    for name,c in a.CASES.items():
        for seed in a.SEEDS:
            traces=[a.load(a.SOURCE/'traces'/f'{c[0]}-{c[1]}-{c[2]}-{seed}-{policy}.json.gz') for policy in (a.A,a.B)]
            completion=[{e['patient']:e['t'] for e in t['events'] if e['type']=='VISIT_COMPLETE'} for t in traces]
            patients=sorted(completion[0]); deltas=[(completion[1][p]-completion[0][p])/1000 for p in patients]
            info=dict(case=name,seed=seed,patientsWithLowerLosB=sum(x<0 for x in deltas),arrivalQuartileDeltaLosSeconds=[st.mean(deltas[i:i+25]) for i in range(0,100,25)],policies={})
            for policy,t in zip((a.A,a.B),traces):
                services={}
                for s in 'ABCDE':
                    records=[r for r in t['records'] if r['step']==f'SERVICE_{s}']
                    services[s]={'meanPhysicalWaitSeconds':st.mean((r['start']-r['checked'])/1000 for r in records),
                        'firstStartSeconds':min(r['start'] for r in records)/1000,'lastEndSeconds':max(r['end'] for r in records)/1000,
                        **{f'checkinP{q}Seconds':a.percentile([r['checked']/1000 for r in records],q/100) for q in (10,50,90)},
                        'meanOrdinal':st.mean(1+sum(other['assigned']<r['assigned'] and other['patient']==r['patient'] for other in t['records']) for r in records)}
                info['policies'][policy]={'services':services,'lastCompletionRoom':max(t['records'],key=lambda r:r['end'])['room']}
            tail.append(info)
    a.save('tail-and-service-evidence.json',tail)
    interactions=[]
    for w in a.WORKFLOWS:
        for d in a.DELAYS:
            aa=[next(p for p in pairs if a.cell(p)==(w,'HOMOGENEOUS',d) and p['seed']==s)['delta']['losSeconds'] for s in a.SEEDS]
            bb=[next(p for p in pairs if a.cell(p)==(w,'HETEROGENEOUS',d) and p['seed']==s)['delta']['losSeconds'] for s in a.SEEDS]
            interactions.append(dict(workflow=w,delay=d,contrast='(B-A)_heterogeneous - (B-A)_homogeneous',**a.compare(aa,bb),
                limitation='Exploratory unadjusted profile interaction; profiles change both service heterogeneity and total expected work (1500 vs 2460 seconds/visit).'))
    a.save('exploratory-profile-interactions.json',interactions)
    mechanisms=[
        dict(id='M1',name='Outstanding commitment awareness',classification='Directly observed selection pattern; outcome contribution supported by descriptive association',
             evidence='Both reconstructed choices match archived selectors. Higher pre-arrival concentration, choosing more-committed siblings, final assignment gaps and physical queue metrics quantify the pattern separately on each trajectory.',
             notEstablished='No intervention isolates commitment concentration from subsequent scheduling; room balance is not universally equivalent to shorter LOS.',source='case-mechanism-summaries.json; behavior-comparisons.json; decision-reconstructions/'),
        dict(id='M2',name='Premature room avoidance',classification='Idle-with-commitments and avoided alternatives directly observed; avoidable capacity loss plausible but not established',
             evidence='Derived intervals measure service-idle rooms with outstanding pre-arrivals. Candidate states identify physically loaded choices with idle committed alternatives.',
             notEstablished='A travelling patient cannot instantly fill idle capacity. Post-hoc idle intervals do not establish a feasible alternative routing outcome; no counterfactual travel or service events are generated.',source='case-*-timeline.json; behavior-comparisons.json'),
        dict(id='M3',name='DAG scheduling interaction',classification='Different step orders directly observed; contribution to LOS supported by descriptive association',
             evidence='Sequential runs cannot disagree on next eligible step. Partial/independent runs have multiple READY candidates, same-state step disagreements and trajectory order differences. READY-to-service decomposition is an exact arithmetic explanation.',
             notEstablished='Room choice and step choice change together under this objective; separate causal contributions are not identified.',source='trajectory-comparisons.json; case-mechanism-summaries.json'),
        dict(id='M4',name='Service duration heterogeneity',classification='ETA weighting directly observed; profile interaction descriptively supported; pure heterogeneity effect not isolated',
             evidence='Heterogeneous expected A–E durations are 300/600/420/900/240 seconds versus 300 each. Exploratory matched-seed differences of policy effects are provided.',
             notEstablished='Total expected service work rises from 1500 to 2460 seconds/visit (64%); the profile comparison also changes offered load and is not a same-work heterogeneity experiment.',source='exploratory-profile-interactions.json; archived inputs/'),
        dict(id='M5',name='Tail waiting and makespan',classification='Completion-tail patterns and throughput identity directly observed',
             evidence='Recorded patient completions identify median, P95, P99, makespan and final-five completion gap. Makespan difference is exactly the sum of P95-completion difference and tail-gap difference.',
             notEstablished='Changing or dropping late patients is not evaluated. Full-window throughput is a finite-batch drain statistic, not demonstrated steady-state capacity.',source='case-distributions.json; case-mechanism-summaries.json; trajectory-comparisons.json')]
    a.save('mechanism-analysis.json',mechanisms)
    print('Mechanism summaries and evidence classifications saved')

if __name__=='__main__': main()
