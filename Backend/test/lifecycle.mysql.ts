/** Opt-in production-service integration tests on an identity-verified disposable server. */
import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { lockLifecycle, retryLifecycle, isLifecycleContention } from '../src/prisma/lifecycle-locks';
import { DevicesRepository } from '../src/modules/devices/devices.repository';
import { VisitTokensRepository } from '../src/modules/routing/repositories/visit-tokens.repository';
import { VisitAssignmentsRepository } from '../src/modules/routing/repositories/visit-assignments.repository';
import { VisitStepsRepository } from '../src/modules/visits/repositories/visit-steps.repository';
import { VisitsRepository } from '../src/modules/visits/repositories/visits.repository';
import { VisitStepDependenciesRepository } from '../src/modules/visits/repositories/visit-step-dependencies.repository';
import { RoutingQueueRepository } from '../src/modules/visits/repositories/routing-queue.repository';
import { RoomsRepository } from '../src/modules/rooms/rooms.repository';
import { RoomTypesRepository } from '../src/modules/room-types/room-types.repository';
import { RoomRuntimeRepository } from '../src/modules/rooms/room-runtime.repository';
import { FlowsRepository } from '../src/modules/flows/repositories/flows.repository';
import { DoctorAssignmentsRepository } from '../src/modules/doctor-assignments/repositories/doctor-assignments.repository';
import { RoomQueueEntriesRepository } from '../src/modules/check-in/repositories/room-queue-entries.repository';
import { CheckInLogsRepository } from '../src/modules/check-in/repositories/check-in-logs.repository';
import { ActivityLogsRepository } from '../src/modules/activity-log/activity-logs.repository';
import { ActivityLogService } from '../src/modules/activity-log/activity-log.service';
import { RoutingDecisionsRepository } from '../src/modules/routing/repositories/routing-decisions.repository';
import { RoutingStrategyRegistry } from '../src/modules/routing/strategies/routing-strategy.registry';
import { VisitsService } from '../src/modules/visits/visits.service';
import { CheckInService } from '../src/modules/check-in/check-in.service';
import { DoctorService } from '../src/modules/doctor/doctor.service';
import { AdminQueueService } from '../src/modules/admin-queue/admin-queue.service';
import { RoutingEngineService } from '../src/modules/routing/routing-engine.service';
import { DoctorAssignmentsService } from '../src/modules/doctor-assignments/doctor-assignments.service';
import { UsersRepository } from '../src/modules/users/users.repository';
import { SimulationFixturesService } from '../src/modules/simulation/fixtures/simulation-fixtures.service';
import { SimulationRunsRepository } from '../src/modules/simulation/repositories/simulation-runs.repository';
import { PatientTypesRepository } from '../src/modules/patient-types/patient-types.repository';
import { PatientsRepository } from '../src/modules/patients/patients.repository';
import { DevicesService } from '../src/modules/devices/devices.service';

const url = process.env.PHASE1B_DATABASE_URL;
if (!url || new URL(url).hostname !== '127.0.0.1' || new URL(url).port !== '33371' ||
    new URL(url).pathname !== '/hospital_phase1b_test') throw new Error('Explicit isolated Phase 1B URL required');
const clients = Array.from({length:8},()=>new PrismaService({datasources:{db:{url}}}));
const db=clients[7];
function domain(client:PrismaService) {
  const events=new EventEmitter2(), steps=new VisitStepsRepository(client), visitsRepo=new VisitsRepository(client);
  const assignments=new VisitAssignmentsRepository(client), tokens=new VisitTokensRepository(client), queue=new RoomQueueEntriesRepository(client);
  const rooms=new RoomsRepository(client), types=new RoomTypesRepository(client), routingQueue=new RoutingQueueRepository(client);
  const duties=new DoctorAssignmentsRepository(client), devices=new DevicesRepository(client), runtime=new RoomRuntimeRepository(client);
  const visits=new VisitsService(visitsRepo,steps,new VisitStepDependenciesRepository(client),routingQueue,new FlowsRepository(client),types,client,events,new ActivityLogService(new ActivityLogsRepository(client)));
  const checkIn=new CheckInService(devices,tokens,assignments,steps,queue,new CheckInLogsRepository(client),client,events);
  const doctor=new DoctorService(duties,assignments,queue,runtime,steps,visits,client,events);
  const audit=new ActivityLogService(new ActivityLogsRepository(client));
  const admin=new AdminQueueService(queue,audit,events,client);
  const routing=new RoutingEngineService(steps,routingQueue,visitsRepo,rooms,types,assignments,tokens,new RoutingDecisionsRepository(client),new RoutingStrategyRegistry(),client,new ConfigService({routing:{qrExpiresInSeconds:600,maxRetryAttempts:5}}),events);
  events.on('visit-step.ready',event=>routing.handleVisitStepReady(event));
  return {client,events,visits,checkIn,doctor,admin,routing,audit,assignments,
    deviceAdmin:new DevicesService(devices,rooms,client),
    fixtures:new SimulationFixturesService(new PatientTypesRepository(client),new PatientsRepository(client),visitsRepo,new UsersRepository(client),duties,rooms,devices,new SimulationRunsRepository(client),client),
    shifts:new DoctorAssignmentsService(duties,new UsersRepository(client),rooms,client)};
}
const services=clients.map(domain);
type Domain=ReturnType<typeof domain>;
const worlds: Awaited<ReturnType<typeof createWorld>>[]=[];
const runIds:string[]=[];
async function world() {const w=await createWorld();worlds.push(w);return w;}
async function createWorld() {
  const tag=randomUUID();
  const type=await db.roomType.create({data:{name:tag,avgProcessTime:300}});
  const room=await db.room.create({data:{roomNumber:tag,name:tag,roomTypeId:type.id}});
  await db.roomRuntime.create({data:{roomId:room.id}});
  const doctor=await db.user.create({data:{email:`${tag}@doctor.test`,passwordHash:'synthetic',role:'DOCTOR'}});
  const admin=await db.user.create({data:{email:`${tag}@admin.test`,passwordHash:'synthetic',role:'ADMIN'}});
  const duty=await db.doctorAssignment.create({data:{roomId:room.id,doctorId:doctor.id,startTime:new Date(0),roomConfirmedAt:new Date()}});
  const device=await db.device.create({data:{code:tag,name:tag,roomId:room.id,type:'QR_SCANNER',secretKeyHash:'synthetic'}});
  const patientType=await db.patientType.create({data:{code:tag,name:tag}});
  const flow=await db.flow.create({data:{code:tag,name:tag}});
  return {type,room,doctor,admin,duty,device,patientType,flow,patients:[] as string[],visitIds:[] as string[]};
}
type World=Awaited<ReturnType<typeof createWorld>>;
async function patient(w:World,state:'READY'|'WAITING'|'CHECKED_IN'|'IN_PROGRESS'='WAITING',dependent=false) {
  const p=await db.patient.create({data:{phone:randomUUID(),fullName:'Synthetic lifecycle fixture',patientTypeId:w.patientType.id}});w.patients.push(p.id);
  const visit=await db.visit.create({data:{patientId:p.id,flowId:w.flow.id,status:'WAITING'}});w.visitIds.push(visit.id);
  const step=await db.visitStep.create({data:{visitId:visit.id,roomTypeId:w.type.id,displayOrder:1,isOptional:false,status:state==='READY'?'READY':'ASSIGNED'}});
  let next:number|undefined;
  if(dependent) {
    const child=await db.visitStep.create({data:{visitId:visit.id,roomTypeId:w.type.id,displayOrder:2,isOptional:false,status:'LOCKED'}});
    next=child.id; await db.visitStepDependency.create({data:{stepId:child.id,requiredStepId:step.id}});
  }
  if(state==='READY') {
    await db.routingQueue.create({data:{visitStepId:step.id}});
    return {visitId:visit.id,stepId:step.id,id:0,token:'',next};
  }
  const assignment=await db.visitAssignment.create({data:{visitStepId:step.id,roomId:w.room.id}});
  const token=await db.visitToken.create({data:{visitAssignmentId:assignment.id,token:randomUUID(),expiresAt:new Date(Date.now()+600000)}});
  const result={visitId:visit.id,stepId:step.id,id:assignment.id,token:token.token,next};
  if(state==='CHECKED_IN'||state==='IN_PROGRESS') await services[2].checkIn.checkIn(w.device.id,{token:result.token},0);
  if(state==='IN_PROGRESS') await services[2].doctor.startExam(w.doctor.id,result.id,0);
  return result;
}
type Patient=Awaited<ReturnType<typeof patient>>;
const check=(d:Domain,w:World,p:Patient)=>d.checkIn.checkIn(w.device.id,{token:p.token},0);
const start=(d:Domain,w:World,p:Patient)=>d.doctor.startExam(w.doctor.id,p.id,0);
const complete=(d:Domain,w:World,p:Patient)=>d.doctor.completeExam(w.doctor.id,p.id,0);
const cancel=(d:Domain,_w:World,p:Patient)=>d.checkIn.cancelNoShow(p.visitId,p.stepId);
const state=(p:Patient)=>db.visitAssignment.findUniqueOrThrow({where:{id:p.id}});
const queueId=async(p:Patient)=>(await db.roomQueueEntry.findUniqueOrThrow({where:{visitAssignmentId:p.id}})).id;
const results:Record<string,unknown>[]=[];
const contention:Record<string,unknown>[]=[];
const pass=(scenario:string,evidence:unknown)=>{results.push({scenario,status:'PASS',evidence});console.log('PASS',scenario);};
const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(r=>{resolve=r;});return {promise,resolve};};
function barrier(client:PrismaService,table:'rooms'|'visits'='rooms') {
  const entered=deferred(), gate=deferred(); const original=client.transaction.bind(client);let armed=true;
  // Test-only hook pauses AFTER a genuine MySQL parent-row lock, not a mutex.
  client.transaction=((work:any,options:any)=>original(async (tx: Prisma.TransactionClient)=>{
    const proxy=new Proxy(tx,{get(target,key){
      if(key==='$queryRaw')return async(...args:any[])=>{
        const value=await (target.$queryRaw as any)(...args);
        const query=String(args[0]?.sql ?? args[0]);
        if(armed && query.includes(`FROM ${table} `)){armed=false;entered.resolve();await gate.promise;}
        return value;
      };
      return (target as any)[key];
    }});
    return work(proxy);
  },options)) as typeof client.transaction;
  return {entered:entered.promise,release:gate.resolve,restore:()=>{client.transaction=original;}};
}
async function bounded<T>(promise:Promise<T>,ms=4000):Promise<T> {
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Synchronization deadline exceeded')),ms);})]);}
  finally{if(timer)clearTimeout(timer);}
}
async function blocked() {
  const until=Date.now()+3500;
  while(Date.now()<until){
    const rows=await db.$queryRawUnsafe<{n:bigint}[]>('SELECT COUNT(*) AS n FROM performance_schema.data_lock_waits');
    if(Number(rows[0].n)>0)return;
    await new Promise(r=>setTimeout(r,15));
  }
  throw new Error('Expected actual MySQL lock wait not observed');
}
type Outcome={ok:true;value:any}|{ok:false;status:number|undefined;error:unknown};
const settle=(p:Promise<any>):Promise<Outcome>=>p.then(value=>({ok:true,value}),error=>({ok:false,status:error.status,error}));
function success(o:Outcome){assert.equal(o.ok,true,o.ok?'':String(o.error));}
function rejected(o:Outcome,status:number){assert.equal(o.ok,false);if(!o.ok)assert.equal(o.status,status);}
async function ordered(label:string,first:(d:Domain)=>Promise<unknown>,second:(d:Domain)=>Promise<unknown>,verify:(a:Outcome,b:Outcome)=>Promise<void>,table:'rooms'|'visits'='rooms') {
  const hook=barrier(clients[0],table);let a:Promise<Outcome>|undefined,b:Promise<Outcome>|undefined;
  try{
    a=settle(first(services[0]));await bounded(hook.entered);
    b=settle(second(services[1]));await blocked();hook.release();
    const [one,two]=await Promise.all([a,b]);await verify(one,two);
    await invariants();pass(label,{first:one.ok?'success':one.status,second:two.ok?'success':two.status,actualMySQLLockWait:true});
  }finally{hook.release();hook.restore();await Promise.all([a,b]);}
}
async function invariants() {
  const assignments=await db.visitAssignment.findMany({include:{visitStep:true,queueEntry:true}});
  const active=new Map<string,number>();const inService=new Map<number,number>();
  for(const a of assignments){
    if(['WAITING','CHECKED_IN','IN_PROGRESS'].includes(a.status))active.set(a.visitStep.visitId,(active.get(a.visitStep.visitId)||0)+1);
    if(a.status==='IN_PROGRESS')inService.set(a.roomId,(inService.get(a.roomId)||0)+1);
    if(a.status==='CHECKED_IN'||a.status==='IN_PROGRESS'){assert.ok(a.queueEntry);assert.equal(a.queueEntry.roomId,a.roomId);assert.equal(a.visitStep.status,a.status);}
    else assert.equal(a.queueEntry,null);
    if(a.status==='WAITING')assert.equal(a.visitStep.status,'ASSIGNED');
    if(a.status==='COMPLETED')assert.equal(a.visitStep.status,'COMPLETED');
    assert.ok(await db.checkInLog.count({where:{visitAssignmentId:a.id,success:true}})<=1);
  }
  for(const n of active.values())assert.ok(n<=1,'At most one active assignment per Visit');
  for(const n of inService.values())assert.ok(n<=1,'At most one in-service assignment per room');
  for(const runtime of await db.roomRuntime.findMany()){
    const serving=assignments.filter(a=>a.roomId===runtime.roomId&&a.status==='IN_PROGRESS');
    assert.equal(runtime.currentVisitAssignmentId,serving[0]?.id??null);
  }
  const rows=await db.roomQueueEntry.findMany();assert.equal(new Set(rows.map(r=>`${r.roomId}:${r.position}`)).size,rows.length);
  const deps=await db.visitStepDependency.findMany({include:{step:true,requiredStep:true}});
  for(const d of deps)if(['READY','ASSIGNED','CHECKED_IN','IN_PROGRESS','COMPLETED'].includes(d.step.status))assert.ok(['COMPLETED','SKIPPED'].includes(d.requiredStep.status));
}

async function scenarios() {
  for(const reverse of [false,true]) {
    const w=await world(),a=await patient(w,'CHECKED_IN'),b=await patient(w,'CHECKED_IN'),c=await patient(w);
    const source=await queueId(a),target=await queueId(b);
    const scan=(d:Domain)=>check(d,w,c),reorder=(d:Domain)=>d.admin.moveAfter(w.admin.id,source,target);
    await ordered(`A check-in/reorder ${reverse?'reorder first':'scan first'}`,reverse?reorder:scan,reverse?scan:reorder,async(x,y)=>{success(x);success(y);assert.equal(await db.roomQueueEntry.count({where:{roomId:w.room.id}}),3);assert.equal(await db.activityLog.count({where:{userId:w.admin.id}}),1);});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w);
    await ordered(`B check-in/no-show ${reverse?'cancel first':'scan first'}`,d=>reverse?cancel(d,w,p):check(d,w,p),d=>reverse?check(d,w,p):cancel(d,w,p),async(x,y)=>{
      success(x);if(reverse){rejected(y,404);assert.equal((await state(p)).status,'CANCELLED');assert.equal(await db.visitToken.count({where:{visitAssignmentId:p.id}}),0);}
      else {success(y);assert.equal(y.ok&&y.value,false);assert.equal((await state(p)).status,'CHECKED_IN');}
    });
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w);
    await ordered(`C check-in/start ${reverse?'start first':'scan first'}`,d=>reverse?start(d,w,p):check(d,w,p),d=>reverse?check(d,w,p):start(d,w,p),async(x,y)=>{
      if(reverse){rejected(x,409);success(y);assert.equal((await state(p)).status,'CHECKED_IN');}
      else {success(x);success(y);assert.equal((await state(p)).status,'IN_PROGRESS');}
    });
  }
  {
    const w=await world(),p=await patient(w,'CHECKED_IN');
    await ordered('D duplicate start',d=>start(d,w,p),d=>start(d,w,p),async(x,y)=>{success(x);rejected(y,409);});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'CHECKED_IN'),q=await patient(w,'CHECKED_IN');
    await ordered(`D two patients start ${reverse?'second patient wins':'first patient wins'}`,d=>start(d,w,reverse?q:p),d=>start(d,w,reverse?p:q),async(x,y)=>{success(x);rejected(y,409);});
  }
  for(const kind of ['start','complete'] as const)for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,kind==='start'?'CHECKED_IN':'IN_PROGRESS');
    const action=(d:Domain)=>kind==='start'?start(d,w,p):complete(d,w,p);
    await ordered(`${kind==='start'?'E':'F'} ${kind}/no-show ${reverse?'no-show first':'doctor first'}`,reverse?d=>cancel(d,w,p):action,reverse?action:d=>cancel(d,w,p),async(x,y)=>{success(x);success(y);const noShow=reverse?x:y;assert.equal(noShow.ok&&noShow.value,false);});
  }
  {
    const w=await world(),p=await patient(w,'IN_PROGRESS',true);
    await ordered('G duplicate completion advances dependencies once',d=>complete(d,w,p),d=>complete(d,w,p),async(x,y)=>{success(x);rejected(y,409);assert.equal(await db.visitAssignment.count({where:{visitStep:{visitId:p.visitId},status:'WAITING'}}),1);assert.equal((await db.visitStep.findUniqueOrThrow({where:{id:p.next}})).status,'ASSIGNED');});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'IN_PROGRESS',true);
    const route=(d:Domain)=>d.routing.routeNextForVisit(p.visitId);
    await ordered(`H completion/routing ${reverse?'routing first':'completion first'}`,reverse?route:d=>complete(d,w,p),reverse?d=>complete(d,w,p):route,async(x,y)=>{success(x);success(y);assert.equal(await db.visitAssignment.count({where:{visitStep:{visitId:p.visitId},status:'WAITING'}}),1);},reverse?'visits':'rooms');
  }
  {
    const w=await world(),p=await patient(w,'READY');
    await ordered('I concurrent routing same Visit',d=>d.routing.routeNextForVisit(p.visitId),d=>d.routing.routeNextForVisit(p.visitId),async(x,y)=>{success(x);success(y);assert.equal(await db.visitAssignment.count({where:{visitStep:{visitId:p.visitId}}}),1);},'visits');
    await Promise.all(services.slice(0,6).map(d=>d.routing.routeNextForVisit(p.visitId)));await invariants();
    pass('I six repeated routing clients',{activeAssignments:1});
  }
  {
    const w=await world(),p=await patient(w,'CHECKED_IN'),q=await patient(w,'CHECKED_IN');const a=await queueId(p),b=await queueId(q);
    await ordered('J overlapping move-to-front requests',d=>d.admin.moveToFront(w.admin.id,a),d=>d.admin.moveToFront(w.admin.id,b),async(x,y)=>{success(x);success(y);assert.equal(await db.activityLog.count({where:{userId:w.admin.id}}),2);});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'IN_PROGRESS'),q=await patient(w,'CHECKED_IN');
    await ordered(`K completion/next-start ${reverse?'start first':'completion first'}`,d=>reverse?start(d,w,q):complete(d,w,p),d=>reverse?complete(d,w,p):start(d,w,q),async(x,y)=>{
      if(reverse){rejected(x,409);success(y);assert.equal((await db.roomRuntime.findUniqueOrThrow({where:{roomId:w.room.id}})).currentVisitAssignmentId,null);}
      else{success(x);success(y);assert.equal((await db.roomRuntime.findUniqueOrThrow({where:{roomId:w.room.id}})).currentVisitAssignmentId,q.id);}
    });
  }
  {
    const w=await world(),other=await world(),p=await patient(w),q=await patient(other);const hook=barrier(clients[0]);let pending:Promise<Outcome>|undefined;
    try{pending=settle(check(services[0],w,p));await bounded(hook.entered);await bounded(check(services[1],other,q));assert.equal((await state(p)).status,'WAITING');assert.equal((await state(q)).status,'CHECKED_IN');hook.release();success(await pending);await invariants();pass('L independent room progresses while another is explicitly held',{barrier:'Room FOR UPDATE held; second room committed before release'});}
    finally{hook.release();hook.restore();await pending;}
  }
  {
    const w=await world(),p=await patient(w,'CHECKED_IN');const id=await queueId(p);const before=await db.roomQueueEntry.findUniqueOrThrow({where:{id}});
    const original=services[0].audit.log;services[0].audit.log=async()=>{throw new Error('injected audit storage failure');};
    try{await assert.rejects(services[0].admin.moveToFront(w.admin.id,id),/injected/);}finally{services[0].audit.log=original;}
    assert.deepEqual(await db.roomQueueEntry.findUniqueOrThrow({where:{id}}),before);assert.equal(await db.activityLog.count({where:{userId:w.admin.id}}),0);pass('Audit failure rolls back real reorder',{queueSnapshotUnchanged:true,audits:0});
  }
  {
    const w=await world(),p=await patient(w,'CHECKED_IN');
    await ordered('Shift end before doctor start',d=>d.shifts.endShift(w.duty.id),d=>start(d,w,p),async(x,y)=>{success(x);rejected(y,403);});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'IN_PROGRESS');
    await ordered(`Check-in replay/completion ${reverse?'completion first':'replay first'}`,d=>reverse?complete(d,w,p):check(d,w,p),d=>reverse?check(d,w,p):complete(d,w,p),async(x,y)=>{
      success(x);if(reverse)rejected(y,409);else success(y);assert.equal((await state(p)).status,'COMPLETED');
    });
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'READY');await db.visitStep.update({where:{id:p.stepId},data:{isOptional:true}});
    const skip=(d:Domain)=>d.visits.skipStep(p.visitId,p.stepId),route=(d:Domain)=>d.routing.routeNextForVisit(p.visitId);
    await ordered(`Optional skip/routing ${reverse?'routing first':'skip first'}`,reverse?route:skip,reverse?skip:route,async(x,y)=>{
      success(x);if(reverse){rejected(y,409);assert.equal(await db.visitAssignment.count({where:{visitStepId:p.stepId}}),1);}
      else {success(y);assert.equal(await db.visitAssignment.count({where:{visitStepId:p.stepId}}),0);}
    },'visits');
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'IN_PROGRESS');
    const add=(d:Domain)=>d.visits.addAdHocStep(p.visitId,{roomTypeId:w.type.id,isOptional:false,dependsOn:[p.stepId]});
    await ordered(`Ad-hoc step/completion ${reverse?'completion first':'addition first'}`,reverse?d=>complete(d,w,p):add,reverse?add:d=>complete(d,w,p),async(x,y)=>{
      success(x);if(reverse){rejected(y,400);assert.equal(await db.visitStep.count({where:{visitId:p.visitId}}),1);}
      else {success(y);assert.equal(await db.visitAssignment.count({where:{visitStep:{visitId:p.visitId},status:'WAITING'}}),1);}
    },reverse?'rooms':'visits');
  }
  {
    const w=await world(),p=await patient(w,'READY');
    await ordered('Routing revalidates a shift ended while selected room was blocked',d=>d.shifts.endShift(w.duty.id),d=>d.routing.routeNextForVisit(p.visitId),async(x,y)=>{
      success(x);success(y);assert.equal(await db.visitAssignment.count({where:{visitStepId:p.stepId}}),0);
      assert.equal((await db.routingQueue.findUniqueOrThrow({where:{visitStepId:p.stepId}})).status,'FAILED');
    });
  }
  {
    const w=await world();await services[2].shifts.endShift(w.duty.id);
    const dto={doctorId:w.doctor.id,roomId:w.room.id,startTime:new Date(Date.now()+1000)};
    await ordered('Concurrent overlapping shift creation',d=>d.shifts.create(dto),d=>d.shifts.create(dto),async(x,y)=>{success(x);rejected(y,409);});
  }
  {
    const w=await world(),p=await patient(w,'IN_PROGRESS',true);
    const listeners=services[0].events.listeners('visit-step.ready');services[0].events.removeAllListeners('visit-step.ready');
    services[0].events.on('visit-step.ready',async()=>{throw new Error('injected routing follow-up failure');});
    try{await assert.rejects(complete(services[0],w,p),/injected/);}finally{
      services[0].events.removeAllListeners('visit-step.ready');for(const listener of listeners)services[0].events.on('visit-step.ready',listener);
    }
    assert.equal((await state(p)).status,'COMPLETED');assert.equal((await db.routingQueue.findUniqueOrThrow({where:{visitStepId:p.next}})).status,'PENDING');
    await services[1].routing.processPendingQueue();assert.equal(await db.visitAssignment.count({where:{visitStep:{visitId:p.visitId},status:'WAITING'}}),1);
    pass('Critical routing follow-up failure retains committed completion and pending recovery',{completion:'COMPLETED',recoveredBy:'existing processPendingQueue',activeNext:1});
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w);
    const run=await db.simulationRun.create({data:{name:'Synthetic cleanup interleaving',seed:1,mode:'LOCKSTEP',status:'STOPPED',config:{},fixtureIds:{doctorUserIds:[w.doctor.id],doctorAssignmentIds:[w.duty.id],deviceIds:[w.device.id]}}});runIds.push(run.id);
    await db.patient.updateMany({where:{id:{in:w.patients}},data:{simulationRunId:run.id}});
    await db.visit.update({where:{id:p.visitId},data:{simulationRunId:run.id}});
    const teardown=(d:Domain)=>d.fixtures.teardownAndDeleteRun(run.id);
    await ordered(`Synthetic fixture teardown/check-in ${reverse?'teardown first':'check-in first'}`,reverse?teardown:d=>check(d,w,p),reverse?d=>check(d,w,p):teardown,async(x,y)=>{
      success(x);if(reverse)rejected(y,403);else success(y);
      assert.equal(await db.visit.count({where:{id:p.visitId}}),0);assert.equal(await db.simulationRun.count({where:{id:run.id}}),0);
    });
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'CHECKED_IN'),q=await patient(w);
    await ordered(`Cancellation preserves another patient's runtime ${reverse?'cancel first':'start first'}`,d=>reverse?cancel(d,w,q):start(d,w,p),d=>reverse?start(d,w,p):cancel(d,w,q),async(x,y)=>{
      success(x);success(y);assert.equal((await state(q)).status,'CANCELLED');assert.equal((await db.roomRuntime.findUniqueOrThrow({where:{roomId:w.room.id}})).currentVisitAssignmentId,p.id);
    });
  }
  for(const reverse of [false,true]) {
    const w=await world(),p=await patient(w,'CHECKED_IN');const id=await queueId(p);
    const reorder=(d:Domain)=>d.admin.moveToFront(w.admin.id,id);
    await ordered(`Reorder/doctor start ${reverse?'start first':'reorder first'}`,reverse?d=>start(d,w,p):reorder,reverse?reorder:d=>start(d,w,p),async(x,y)=>{
      success(x);if(reverse)rejected(y,400);else success(y);assert.equal(await db.activityLog.count({where:{userId:w.admin.id}}),reverse?0:1);
    });
  }
  for(const reverse of [false,true]) {
    const w=await world(),other=await world(),p=await patient(w);
    const move=(d:Domain)=>d.deviceAdmin.update(w.device.id,{roomId:other.room.id});
    await ordered(`Scanner room reassignment/check-in ${reverse?'move first':'check-in first'}`,reverse?move:d=>check(d,w,p),reverse?d=>check(d,w,p):move,async(x,y)=>{
      success(x);if(reverse)rejected(y,403);else success(y);assert.equal((await db.device.findUniqueOrThrow({where:{id:w.device.id}})).roomId,other.room.id);
    });
  }
  await realContention();
}

async function realContention() {
  const w=await world(),other=await world(),left=w.room.id,right=other.room.id;
  const held=[deferred(),deferred()];const attempts=[0,0];
  const worker=(index:number)=>retryLifecycle(async()=>{
    attempts[index]++;
    try{return await clients[index].transaction(async tx=>{
      const first=index===0?left:right,second=index===0?right:left;
      await tx.room.update({where:{id:first},data:{name:`deadlock-worker-${index}`}});
      if(attempts[index]===1){held[index].resolve();await held[1-index].promise;}
      await tx.room.update({where:{id:second},data:{name:`deadlock-worker-${index}`}});
    });}catch(error:any){contention.push({kind:'real-deadlock',worker:index,attempt:attempts[index],code:error.code,meta:error.meta,recognized:isLifecycleContention(error)});throw error;}
  });
  await Promise.all([worker(0),worker(1)]);
  const engine=await db.$queryRawUnsafe<Record<string,string>[]>('SHOW ENGINE INNODB STATUS');
  // Prisma/MySQL exposes SHOW columns as f0/f1/f2, not their CLI headings.
  const monitor=Object.values(engine[0]).find(value=>value.includes('LATEST DETECTED DEADLOCK'));
  const deadlock=monitor?.match(/LATEST DETECTED DEADLOCK[\s\S]*?(?=TRANSACTIONS)/)?.[0];
  assert.ok(deadlock,'InnoDB must record the actual detected deadlock');
  writeFileSync('../docs/architecture-upgrade/phase-1b/verification/mysql-deadlock.txt',deadlock);
  assert.ok(contention.some(e=>e.kind==='real-deadlock'&&e.recognized));assert.equal(attempts[0]+attempts[1],3);
  const a=await db.room.findUniqueOrThrow({where:{id:left}}),b=await db.room.findUniqueOrThrow({where:{id:right}});assert.equal(a.name,b.name);
  pass('Real synthetic InnoDB deadlock retried as whole transaction',{attempts,atomicFinalNames:a.name});
  const locked=deferred(),release=deferred();
  const holder=clients[6].$transaction(async tx=>{await lockLifecycle(tx,{rooms:[left]});locked.resolve();await release.promise;},{timeout:15000});
  await locked.promise;let tries=0;
  try{
    await assert.rejects(retryLifecycle(async()=>{
      tries++;
      try{return await clients[0].transaction(async tx=>{
        await tx.$executeRawUnsafe('SET SESSION innodb_lock_wait_timeout = 1');
        await tx.room.update({where:{id:right},data:{name:'must-roll-back'}});
        await lockLifecycle(tx,{rooms:[left]});
      });}catch(error:any){contention.push({kind:'real-lock-timeout',attempt:tries,code:error.code,meta:error.meta,recognized:isLifecycleContention(error)});throw error;}
    }),{status:503});
    assert.equal(tries,3);assert.equal((await db.room.findUniqueOrThrow({where:{id:right}})).name,b.name);
    pass('Real MySQL lock timeout exhausts exactly three attempts',{tries,partialWrites:false});
  }finally{release.resolve();await holder;}
}

let identity:unknown,failure:string|undefined,cleanup='not started';
async function main() {
  const rows=await db.$queryRawUnsafe<{dataDir:string;port:bigint;version:string;isolation:string}[]>('SELECT @@datadir AS dataDir, @@port AS port, @@version AS version, @@transaction_isolation AS isolation');
  assert.equal(resolve(rows[0].dataDir).toLowerCase(),resolve('../artifacts/phase1a-mysql/data').toLowerCase());assert.equal(Number(rows[0].port),33371);
  identity=rows[0];assert.equal(await db.visit.count(),0,'Fresh test database required');
  await Promise.all(clients.map(c=>c.$connect()));await scenarios();await invariants();
}
main().catch(error=>{failure=String(error.stack||error);console.error(error);process.exitCode=1;}).finally(async()=>{
  try{
    for(const w of worlds.reverse()){
      const steps=await db.visitStep.findMany({where:{visitId:{in:w.visitIds}},select:{id:true}});
      await db.roomRuntime.updateMany({where:{roomId:w.room.id},data:{currentVisitAssignmentId:null}});
      await db.routingDecision.deleteMany({where:{visitStepId:{in:steps.map(s=>s.id)}}});
      await db.visit.deleteMany({where:{id:{in:w.visitIds}}});await db.patient.deleteMany({where:{id:{in:w.patients}}});
      await db.activityLog.deleteMany({where:{userId:{in:[w.admin.id,w.doctor.id]}}});
      await db.device.deleteMany({where:{id:w.device.id}});await db.doctorAssignment.deleteMany({where:{roomId:w.room.id}});
      await db.user.deleteMany({where:{id:{in:[w.doctor.id,w.admin.id]}}});await db.room.delete({where:{id:w.room.id}});
      await db.roomType.delete({where:{id:w.type.id}});await db.flow.delete({where:{id:w.flow.id}});await db.patientType.delete({where:{id:w.patientType.id}});
    }
    await db.simulationRun.deleteMany({where:{id:{in:runIds}}});
    cleanup=`fixtures deleted; remaining visits=${await db.visit.count()}, queues=${await db.roomQueueEntry.count()}, rooms=${await db.room.count()}`;
  }catch(error){cleanup=String(error);process.exitCode=1;}
  await Promise.all(clients.map(c=>c.$disconnect()));
  writeFileSync('../docs/architecture-upgrade/phase-1b/verification/lifecycle-mysql-tests.json',JSON.stringify({date:new Date().toISOString(),identity,clients:8,results,contention,failure,cleanup},(_,v)=>typeof v==='bigint'?String(v):v,2));
});
