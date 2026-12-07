/** Explicit opt-in, disposable-server-only integration harness. Never uses DATABASE_URL. */
import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../src/prisma/prisma.service';
import { DevicesRepository } from '../src/modules/devices/devices.repository';
import { VisitTokensRepository } from '../src/modules/routing/repositories/visit-tokens.repository';
import { VisitAssignmentsRepository } from '../src/modules/routing/repositories/visit-assignments.repository';
import { VisitStepsRepository } from '../src/modules/visits/repositories/visit-steps.repository';
import { RoomQueueEntriesRepository } from '../src/modules/check-in/repositories/room-queue-entries.repository';
import { CheckInLogsRepository } from '../src/modules/check-in/repositories/check-in-logs.repository';
import { CheckInService } from '../src/modules/check-in/check-in.service';

const url = process.env.PHASE1A_DATABASE_URL;
const expectedData = resolve('../artifacts/phase1a-mysql/data').toLowerCase();
if (!url || new URL(url).hostname !== '127.0.0.1' || new URL(url).port !== '33371' ||
    new URL(url).pathname !== '/hospital_phase1a_test') throw new Error('Explicit disposable database URL required');
const clients = Array.from({length:8}, () => new PrismaService({datasources:{db:{url}}}));
const db = clients[0];
function service(client: PrismaService) {
  const devices = new DevicesRepository(client);
  const tokens = new VisitTokensRepository(client);
  const assignments = new VisitAssignmentsRepository(client);
  const queue = new RoomQueueEntriesRepository(client);
  const logs = new CheckInLogsRepository(client);
  const events = new EventEmitter2();
  return {devices,tokens,assignments,queue,logs,events,
    checkIn:new CheckInService(devices,tokens,assignments,new VisitStepsRepository(client),queue,logs,client,events)};
}
const services = clients.map(service);
const results: {scenario:string; requests:number; status:string; assertions:string}[] = [];
const worlds: Awaited<ReturnType<typeof createWorld>>[] = [];
async function world(count: number) {
  const w = await createWorld(count); worlds.push(w); return w;
}
async function createWorld(count: number) {
  const tag = randomUUID();
  const type = await db.roomType.create({data:{name:tag,avgProcessTime:300}});
  const room = await db.room.create({data:{roomNumber:tag,name:tag,roomTypeId:type.id}});
  const device = await db.device.create({data:{code:tag,name:tag,roomId:room.id,type:'QR_SCANNER',secretKeyHash:'synthetic-test-only'}});
  const patientType = await db.patientType.create({data:{code:tag,name:tag}});
  const flow = await db.flow.create({data:{code:tag,name:tag}});
  const patients = [];
  for (let i=0;i<count;i++) {
    const patient = await db.patient.create({data:{phone:randomUUID(),fullName:'Synthetic Phase1A',patientTypeId:patientType.id}});
    const visit = await db.visit.create({data:{patientId:patient.id,flowId:flow.id,status:'WAITING'}});
    const step = await db.visitStep.create({data:{visitId:visit.id,roomTypeId:type.id,status:'ASSIGNED',displayOrder:1,isOptional:false}});
    const assignment = await db.visitAssignment.create({data:{visitStepId:step.id,roomId:room.id}});
    const token = await db.visitToken.create({data:{visitAssignmentId:assignment.id,token:randomUUID(),expiresAt:new Date(Date.now()+600000)}});
    patients.push({patient,visit,step,assignment,token});
  }
  return {type,room,device,patientType,flow,patients};
}
type World = Awaited<ReturnType<typeof world>>;
async function snapshot(w: World, index = 0) {
  const p = w.patients[index];
  return {
    assignment:await db.visitAssignment.findUniqueOrThrow({where:{id:p.assignment.id}}),
    step:await db.visitStep.findUniqueOrThrow({where:{id:p.step.id}}),
    token:await db.visitToken.findUnique({where:{id:p.token.id}}),
    queue:await db.roomQueueEntry.findMany({where:{visitAssignmentId:p.assignment.id}}),
    successes:await db.checkInLog.count({where:{visitAssignmentId:p.assignment.id,success:true}}),
  };
}
async function committed(w: World,index=0) {
  const s=await snapshot(w,index);
  assert.equal(s.assignment.status,'CHECKED_IN'); assert.equal(s.step.status,'CHECKED_IN');
  assert.ok(s.token?.usedAt); assert.equal(+s.token.usedAt,+s.assignment.checkedInAt!);
  assert.equal(s.queue.length,1); assert.equal(s.queue[0].roomId,w.room.id); assert.equal(s.successes,1);
  return s;
}
async function pristine(w: World) {
  const s=await snapshot(w); assert.equal(s.assignment.status,'WAITING'); assert.equal(s.step.status,'ASSIGNED');
  assert.equal(s.assignment.checkedInAt,null); assert.equal(s.token?.usedAt,null); assert.equal(s.queue.length,0); assert.equal(s.successes,0);
}
function request(w: World,index=0,worker=0) {
  return services[worker].checkIn.checkIn(w.device.id,{token:w.patients[index].token.token},0);
}
function pass(scenario:string,requests:number,assertions:string) { results.push({scenario,requests,status:'PASS',assertions}); console.log('PASS',scenario); }
async function main() {
  const identity = await db.$queryRawUnsafe<{dataDir:string;port:bigint;version:string;isolation:string}[]>(
    'SELECT @@datadir AS dataDir, @@port AS port, @@version AS version, @@transaction_isolation AS isolation');
  assert.equal(resolve(identity[0].dataDir).toLowerCase(),expectedData);
  assert.equal(Number(identity[0].port),33371);
  assert.equal(await db.visit.count(),0,'Requires fresh empty test schema');
  await Promise.all(clients.map(client=>client.$connect()));
  console.log('Verified MySQL',identity[0].version,identity[0].isolation,'with eight independent Prisma clients');
  for (const n of [2,8]) {
    const w=await world(1);
    const responses=await Promise.all(Array.from({length:n},(_,i)=>request(w,0,i)));
    responses.forEach(r=>assert.deepEqual(r,responses[0]));
    const before=await committed(w); await request(w); assert.deepEqual(await snapshot(w),before);
    pass(`${n} simultaneous duplicate requests and lost-response retry`,n+1,'one queue, one success audit, consumed token, matching timestamps, stable response/state');
  }
  {
    const w=await world(8);
    const before=await services[0].assignments.countWorkloadByRoom(w.room.id);
    await Promise.all(w.patients.map((_,i)=>request(w,i,i)));
    for(let i=0;i<8;i++) await committed(w,i);
    const queue=await db.roomQueueEntry.findMany({where:{roomId:w.room.id},orderBy:{position:'asc'}});
    assert.deepEqual(queue.map(q=>q.position),[1,2,3,4,5,6,7,8]);
    assert.deepEqual(await services[0].assignments.countWorkloadByRoom(w.room.id),before);
    await db.roomQueueEntry.update({where:{id:queue[0].id},data:{position:0.5}});
    const idx=w.patients.findIndex(p=>p.assignment.id===queue[0].visitAssignmentId);
    assert.equal((await request(w,idx)).queuePosition,0.5);
    pass('8 distinct patients in one room',9,'8 unique append positions, one row/audit per assignment, unchanged routing workload, fractional retry preserved');
  }
  {
    const w=await world(1); const original=services[0].tokens.consumeUnused.bind(services[0].tokens);
    services[0].tokens.consumeUnused=(id,assignment,at,tx)=>original(id,assignment+100000,at,tx);
    try { await assert.rejects(request(w),{status:409}); await pristine(w); }
    finally { services[0].tokens.consumeUnused=original; }
    pass('conditional token update affects zero rows',1,'real updateMany condition fails; no consumption, status, queue or successful audit');
  }
  {
    const w=await world(1); const original=services[0].logs.create.bind(services[0].logs);
    services[0].logs.create=async ()=>{throw new Error('injected audit storage failure');};
    try { await assert.rejects(request(w),/injected/); await pristine(w); }
    finally { services[0].logs.create=original; }
    await request(w); await committed(w);
    pass('rollback after token, status and queue writes',2,'audit failure rolls back all writes; subsequent retry succeeds');
  }
  {
    const w=await world(1); const original=services[0].devices.update.bind(services[0].devices);
    services[0].devices.update=async ()=>{throw new Error('heartbeat unavailable');};
    services[0].events.on('visit.updated',async ()=>{throw new Error('event unavailable');});
    try { await request(w); await committed(w); }
    finally { services[0].devices.update=original; services[0].events.removeAllListeners(); }
    pass('post-commit heartbeat and async listener rejection',1,'successful response and committed state despite observable operational failures');
  }
  {
    const w=await world(1); await request(w); const before=await snapshot(w);
    await db.visitAssignment.update({where:{id:w.patients[0].assignment.id},data:{status:'IN_PROGRESS'}});
    await db.visitStep.update({where:{id:w.patients[0].step.id},data:{status:'IN_PROGRESS'}});
    assert.equal((await request(w)).status,'IN_PROGRESS');
    assert.equal(+(await snapshot(w)).assignment.checkedInAt!,+before.assignment.checkedInAt!);
    await db.visitAssignment.update({where:{id:w.patients[0].assignment.id},data:{status:'COMPLETED'}});
    await db.visitStep.update({where:{id:w.patients[0].step.id},data:{status:'COMPLETED'}});
    await db.roomQueueEntry.deleteMany({where:{visitAssignmentId:w.patients[0].assignment.id}});
    await assert.rejects(request(w),{status:409});
    assert.equal((await snapshot(w)).assignment.status,'COMPLETED'); assert.equal((await snapshot(w)).queue.length,0);
    pass('later lifecycle retries',3,'IN_PROGRESS returned without rewind; COMPLETED rejects 409 without queue recreation');
  }
  {
    const w=await world(1); await request(w);
    await db.visitToken.update({where:{id:w.patients[0].token.id},data:{expiresAt:new Date(0)}});
    await assert.rejects(request(w),{status:409});
    await db.visitToken.delete({where:{id:w.patients[0].token.id}});
    await assert.rejects(request(w),{status:404});
    const s=await snapshot(w); assert.equal(s.successes,1); assert.equal(s.queue.length,1);
    pass('expiry and deletion revocation after commit',3,'expired 409, deleted 404, no duplicate successful mutation');
  }
  {
    const w=await world(1), other=await world(1);
    await assert.rejects(services[0].checkIn.checkIn(other.device.id,{token:w.patients[0].token.token},0),{status:403});
    await pristine(w); await pristine(other);
    pass('cross-room authorization',1,'403; both assignments untouched');
  }
  {
    const w=await world(1);
    let locked!:()=>void,release!:()=>void;
    const acquired=new Promise<void>(r=>{locked=r;}); const gate=new Promise<void>(r=>{release=r;});
    const blocker=clients[7].$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${w.room.id} FOR UPDATE`;
      locked(); await gate;
      await tx.device.update({where:{id:w.device.id},data:{status:'INACTIVE'}});
    });
    await acquired;
    const pending=request(w);
    await new Promise(r=>setTimeout(r,100)); release(); await blocker;
    await assert.rejects(pending,{status:403}); await pristine(w);
    pass('committed device revocation while check-in waits for room lock',1,'post-lock read rejects inactive device; no stale authorization');
  }
  return identity[0];
}
let identity: unknown;
let failure: string | undefined;
main().then(value=>{identity=value;}).catch(error=>{failure=String(error.stack||error);console.error(error);process.exitCode=1;}).finally(async()=>{
  // Delete only fixture IDs created by this run, on the identity-verified instance.
  for(const w of worlds.reverse()) {
    await db.visit.deleteMany({where:{id:{in:w.patients.map(p=>p.visit.id)}}});
    await db.patient.deleteMany({where:{id:{in:w.patients.map(p=>p.patient.id)}}});
    await db.device.delete({where:{id:w.device.id}}); await db.room.delete({where:{id:w.room.id}});
    await db.roomType.delete({where:{id:w.type.id}}); await db.flow.delete({where:{id:w.flow.id}});
    await db.patientType.delete({where:{id:w.patientType.id}});
  }
  await Promise.all(clients.map(client=>client.$disconnect()));
  const report = process.env.PHASE1A_REPORT_PHASE === '1b'
    ? '../docs/architecture-upgrade/phase-1b/verification/phase1a-mysql-tests.json'
    : '../docs/architecture-upgrade/phase-1a/verification/mysql-tests.json';
  writeFileSync(report,JSON.stringify({date:new Date().toISOString(),identity,results,failure,cleanup:'fixture deletion and all clients disconnected'},(_,v)=>typeof v==='bigint'?String(v):v,2));
});
