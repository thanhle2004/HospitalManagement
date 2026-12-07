import { VisitLifecycleService, LifecycleActor } from './visit-lifecycle.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
const now = new Date('2026-12-01T00:00:00Z');
const patient: LifecycleActor = { kind: 'PATIENT', sub: 'patient', tokenVersion: 0, exp: now.getTime() / 1000 + 1000 };
const staff: LifecycleActor = { kind: 'STAFF', sub: 'nurse', tokenVersion: 0, exp: now.getTime() / 1000 + 1000 };
function fixture() {
    let v: any = { id: 'visit', patientId: 'patient', simulationRunId: null, status: 'SUSPENDED', lifecycleVersion: 1, suspendedAt: now, patient: { simulationRunId: null }, steps: [{ id: 1, status: 'READY', completedAt: null, dependencies: [], routingQueue: null, assignments: [{ id: 1, visitStepId: 1, roomId: 5, status: 'EXPIRED', assignedAt: now, expiredAt: now, startedAt: null, completedAt: null, qrToken: null, queueEntry: null, roomRuntime: null, room: { id: 5, roomNumber: '5', name: 'Exam' } }] }] };
    let records: any[] = [{ action: 'VISIT_LIFECYCLE_CREATED' }];
    const tx: any = {
        $queryRaw: jest.fn().mockResolvedValue([{ now }]),
        patient: { findUnique: jest.fn().mockResolvedValue({ tokenVersion: 0 }) },
        user: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', deletedAt: null, tokenVersion: 0, roleAssignments: [{ role: { code: 'NURSE', permissions: ['visits.resume.hospital', 'visits.cancel.hospital', 'visits.lifecycle.read.hospital'].map(code => ({ permission: { code } })) } }] }) },
        lifecyclePolicyConfig: { findUnique: jest.fn().mockResolvedValue({ policyEnabled: true }) },
        visit: { findUnique: jest.fn(async () => structuredClone(v)), update: jest.fn(async ({ data }: any) => { Object.assign(v, { ...data, lifecycleVersion: v.lifecycleVersion + 1 }); }) },
        activityLog: { findFirst: jest.fn(async ({ where }: any) => records.find(r => (typeof where.action === 'string' ? r.action === where.action : where.action.in.includes(r.action)) && (!where.AND || r.metadata?.priorLifecycleVersion === where.AND[0].metadata.equals && r.metadata?.newLifecycleVersion === where.AND[1].metadata.equals))) },
        routingQueue: { upsert: jest.fn(async () => { v.steps[0].routingQueue = { status: 'PENDING' }; }), deleteMany: jest.fn(async () => { v.steps.forEach((s: any) => s.routingQueue = null); }) },
        roomQueueEntry: { deleteMany: jest.fn() }, visitToken: { deleteMany: jest.fn() },
        visitAssignment: { updateMany: jest.fn(async () => { v.steps.flatMap((s: any) => s.assignments).filter((a: any) => ['WAITING', 'CHECKED_IN'].includes(a.status)).forEach((a: any) => a.status = 'CANCELLED'); }) },
        visitStep: { updateMany: jest.fn(async () => { v.steps.filter((s: any) => !['COMPLETED', 'SKIPPED'].includes(s.status)).forEach((s: any) => s.status = 'CANCELLED'); }) },
    };
    const prisma: any = { visitAssignment: { findMany: jest.fn(async () => v.steps.flatMap((s: any) => s.assignments).map((a: any) => ({ roomId: a.roomId }))) }, transaction: jest.fn(async (work: any) => { const before = structuredClone(v), old = structuredClone(records); try {
            return await work(tx);
        }
        catch (e) {
            v = before;
            records = old;
            throw e;
        } }) };
    const audit = { log: jest.fn(async (params: any) => { records.push(params); }) };
    const events = new EventEmitter2();
    const publish = jest.spyOn(events, 'emitAsync');
    const service = new VisitLifecycleService(prisma, audit as unknown as ActivityLogService, events);
    return { service, tx, audit, publish, get v() { return v; }, get records() { return records; } };
}
describe('Visit lifecycle production commands', () => {
    it('resumes once, preserves expired history, and durably queues ready work', async () => {
        const f = fixture();
        const r = await f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume');
        expect(r.applied).toBe(true);
        expect(r.lifecycle.status).toBe('WAITING');
        expect(f.v.lifecycleVersion).toBe(2);
        expect(f.v.steps[0].assignments[0].status).toBe('EXPIRED');
        expect(f.tx.routingQueue.upsert).toHaveBeenCalledTimes(1);
        expect((await f.service.command('visit', staff, { expectedLifecycleVersion: 1, reason: 'PATIENT_REQUEST' }, 'resume')).applied).toBe(false);
        expect(f.audit.log).toHaveBeenCalledTimes(1);
    });
    it('does not replay old resume intent into a later suspension', async () => {
        const f = fixture();
        await f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume');
        f.v.status = 'SUSPENDED';
        f.v.lifecycleVersion = 3;
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ response: { code: 'STALE_LIFECYCLE_VERSION' } });
    });
    it('rolls back resume if audit fails', async () => {
        const f = fixture();
        f.audit.log.mockRejectedValueOnce(new Error('audit unavailable'));
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toThrow('audit unavailable');
        expect(f.v.status).toBe('SUSPENDED');
        expect(f.v.steps[0].routingQueue).toBeNull();
        expect(f.publish).not.toHaveBeenCalled();
    });
    it('requires current nurse role and explicit resume permission', async () => {
        const f = fixture();
        f.tx.user.findUnique.mockResolvedValue({ status: 'ACTIVE', tokenVersion: 0, roleAssignments: [] });
        await expect(f.service.command('visit', staff, { expectedLifecycleVersion: 1, reason: 'PATIENT_REQUEST' }, 'resume')).rejects.toMatchObject({ status: 403 });
    });
    it('hides another patient visit', async () => {
        const f = fixture();
        await expect(f.service.command('visit', { ...patient, sub: 'other' }, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ status: 404 });
    });
    it.each(['visit', 'patient'])('rejects synthetic %s marker', async (marker) => {
        const f = fixture();
        if (marker === 'visit')
            f.v.simulationRunId = 'run';
        else
            f.v.patient.simulationRunId = 'run';
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ status: 403 });
    });
    it('rejects corrupt dependency eligibility and physical claims', async () => {
        const f = fixture();
        f.v.steps[0].dependencies = [{ requiredStepId: 99 }];
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ response: { code: 'LIFECYCLE_INTEGRITY_CONFLICT' } });
        f.v.steps[0].dependencies = [];
        f.v.steps[0].assignments[0].queueEntry = {};
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ status: 409 });
    });
    it('patient cancels never-started history once and permits authorized staff replay', async () => {
        const f = fixture();
        const r = await f.service.command('visit', patient, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_LEFT' }, 'cancel');
        expect(r.applied).toBe(true);
        expect(f.v.status).toBe('CANCELLED');
        expect(f.v.steps[0].assignments[0].status).toBe('EXPIRED');
        expect((await f.service.command('visit', staff, { expectedLifecycleVersion: 1, reasonCode: 'ADMINISTRATIVE', reason: 'Requested' }, 'cancel')).applied).toBe(false);
        expect(f.audit.log).toHaveBeenCalledTimes(1);
    });
    it.each(['startedAt', 'completedAt', 'status'])('denies patient with positive retained %s evidence', async (field) => {
        const f = fixture();
        f.v.steps[0].assignments[0][field] = field === 'status' ? 'COMPLETED' : now;
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_LEFT' }, 'cancel')).rejects.toMatchObject({ response: { code: 'EXAM_ALREADY_STARTED' } });
    });
    it('fails closed on unverified imported history', async () => {
        const f = fixture();
        f.records.length = 0;
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_LEFT' }, 'cancel')).rejects.toMatchObject({ response: { code: 'CLINICAL_HISTORY_UNVERIFIED' } });
    });
    it('allows staff cancellation of partial completed history and preserves completed steps', async () => {
        const f = fixture();
        f.v.steps.push({ id: 2, status: 'COMPLETED', completedAt: now, assignments: [], dependencies: [], routingQueue: null });
        await f.service.command('visit', staff, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_REQUEST', reason: 'Patient requested cancellation' }, 'cancel');
        expect(f.v.steps[1].status).toBe('COMPLETED');
        expect(f.v.steps[0].status).toBe('CANCELLED');
    });
    it('denies staff cancellation while any exam is in progress', async () => {
        const f = fixture();
        f.v.steps[0].assignments[0].status = 'IN_PROGRESS';
        await expect(f.service.command('visit', staff, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_REQUEST', reason: 'Requested' }, 'cancel')).rejects.toMatchObject({ response: { code: 'EXAM_IN_PROGRESS' } });
    });
    it('rolls back cancellation when audit fails', async () => {
        const f = fixture();
        f.audit.log.mockRejectedValueOnce(new Error('audit unavailable'));
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_LEFT' }, 'cancel')).rejects.toThrow();
        expect(f.v.status).toBe('SUSPENDED');
        expect(f.v.steps[0].status).toBe('READY');
        expect(f.publish).not.toHaveBeenCalled();
    });
    it('rejects runtime corruption without clearing clinical ownership', async () => {
        const f = fixture();
        f.v.steps[0].assignments[0].roomRuntime = {};
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1, reasonCode: 'PATIENT_LEFT' }, 'cancel')).rejects.toMatchObject({ response: { code: 'LIFECYCLE_INTEGRITY_CONFLICT' } });
    });
    it('keeps commands disabled and QR absent from lifecycle projection', async () => {
        const f = fixture();
        f.tx.lifecyclePolicyConfig.findUnique.mockResolvedValue({ policyEnabled: false });
        await expect(f.service.command('visit', patient, { expectedLifecycleVersion: 1 }, 'resume')).rejects.toMatchObject({ response: { code: 'POLICY_NOT_READY' } });
        const view = await f.service.read('visit', patient);
        expect(view.canResume).toBe(false);
        expect(JSON.stringify(view)).not.toContain('qrToken');
    });
});

describe('cancellation of a checked-in allocation',()=>{
  it('removes physical queue and QR while retaining the assignment history',async()=>{
    const f=fixture();f.v.status='WAITING';f.v.steps[0].status='CHECKED_IN';
    Object.assign(f.v.steps[0].assignments[0],{status:'CHECKED_IN',checkedInAt:now,queueEntry:{roomId:5},qrToken:{id:'opaque-id',usedAt:now,expiresAt:new Date(now.getTime()+100000)}});
    expect((await f.service.command('visit',patient,{expectedLifecycleVersion:1,reasonCode:'PATIENT_LEFT'},'cancel')).applied).toBe(true);
    expect(f.tx.roomQueueEntry.deleteMany).toHaveBeenCalledWith({where:{visitAssignmentId:{in:[1]}}});
    expect(f.tx.visitToken.deleteMany).toHaveBeenCalled();expect(f.v.steps[0].assignments[0].status).toBe('CANCELLED');
  });
  it('rejects unexplained physical queue for a WAITING allocation',async()=>{
    const f=fixture();f.v.status='WAITING';f.v.steps[0].status='ASSIGNED';Object.assign(f.v.steps[0].assignments[0],{status:'WAITING',queueEntry:{roomId:5}});
    await expect(f.service.command('visit',staff,{expectedLifecycleVersion:1,reasonCode:'ADMINISTRATIVE',reason:'Requested'},'cancel')).rejects.toMatchObject({response:{code:'LIFECYCLE_INTEGRITY_CONFLICT'}});
    expect(f.tx.roomQueueEntry.deleteMany).not.toHaveBeenCalled();
  });
});

describe('resume after completed examination',()=>{
  it('retains consumed historical QR receipts without treating them as a live allocation',async()=>{
    const f=fixture();f.v.steps.push({id:2,status:'COMPLETED',completedAt:now,dependencies:[],routingQueue:null,assignments:[{id:2,roomId:5,status:'COMPLETED',assignedAt:now,startedAt:now,completedAt:now,queueEntry:null,roomRuntime:null,qrToken:{id:'historical-receipt',usedAt:now,expiresAt:new Date(now.getTime()+100000)}}]});
    f.v.steps[0].dependencies=[{requiredStepId:2}];
    expect((await f.service.command('visit',patient,{expectedLifecycleVersion:1},'resume')).applied).toBe(true);
    expect(f.v.steps[1].status).toBe('COMPLETED');expect(f.v.steps[1].assignments[0].qrToken.usedAt).toEqual(now);
  });
});
