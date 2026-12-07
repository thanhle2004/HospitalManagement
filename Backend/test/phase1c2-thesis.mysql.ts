import {VisitLifecycleService,LifecycleActor} from '../src/modules/visits/visit-lifecycle.service';
import {LifecycleExpirationService} from '../src/modules/visits/lifecycle-expiration.service';
import {LifecycleExpirationScheduler} from '../src/modules/visits/lifecycle-expiration.scheduler';
import {prepareLegacyAssignment} from '../src/modules/visits/legacy-lifecycle-preparation';
/** Opt-in production-service integration tests on an identity-verified disposable server. */
import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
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

const credentials=JSON.parse(readFileSync(resolve('../artifacts/phase1c2-thesis-credentials.json'),'utf8'));
const url='mysql://thesis_test:'+credentials.password+'@127.0.0.1:33372/hospital_phase1c2_thesis_fresh';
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
  const routing=new RoutingEngineService(steps,routingQueue,visitsRepo,rooms,types,assignments,tokens,new RoutingDecisionsRepository(client),new RoutingStrategyRegistry(),client,new ConfigService({routing:{qrExpiresInSeconds:1800,maxRetryAttempts:5}}),events);
  events.on('visit-step.ready',event=>routing.handleVisitStepReady(event));
  return {client,events,visits,checkIn,doctor,admin,routing,audit,assignments,lifecycle:new VisitLifecycleService(client,audit,events),expiration:new LifecycleExpirationService(client,audit,events),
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

const results:any[]=[];let identityVerified=false;
const pass=(name:string)=>{results.push({name,result:'PASS'});console.log('PASS',name);};
const actor=(sub:string,kind:'PATIENT'|'STAFF'='PATIENT'):LifecycleActor=>({sub,kind,tokenVersion:0,exp:Math.floor(Date.now()/1000)+3600});
const expectError=async(work:Promise<any>,status:number)=>{try{await work;assert.fail('Expected rejection');}catch(e:any){assert.equal(e.status,status,e.stack);}};
async function identity(){const [r]=await db.$queryRawUnsafe<any[]>('SELECT @@port port,@@server_id serverId,@@datadir dataDir,DATABASE() dbName,CURRENT_USER() account');assert.equal(Number(r.port),33372);assert.equal(Number(r.serverId),13202);assert.match(r.dataDir,/[\\/]artifacts[\\/]phase1c2-mysql[\\/]$/);assert.equal(r.dbName,'hospital_phase1c2_thesis_fresh');assert.equal(r.account,'thesis_test@localhost');identityVerified=true;}
async function policy(on:boolean,scheduler=on){await db.lifecyclePolicyConfig.update({where:{id:1},data:{policyEnabled:on,expirationSchedulerEnabled:scheduler}});}
async function allocate(w:World){
 if(!await db.flowStep.count({where:{flowId:w.flow.id}})){
  const a=await db.flowStep.create({data:{flowId:w.flow.id,code:'FIRST',roomTypeId:w.type.id,displayOrder:1}});
  const b=await db.flowStep.create({data:{flowId:w.flow.id,code:'SECOND',roomTypeId:w.type.id,displayOrder:2}});
  await db.flowDependency.create({data:{stepId:b.id,requiredStepId:a.id}});
 }
 const p=await db.patient.create({data:{phone:randomUUID(),fullName:'Thesis disposable fixture',patientTypeId:w.patientType.id}});w.patients.push(p.id);
 const v=await services[2].visits.create(p.id,{flowId:w.flow.id});w.visitIds.push(v.id);
 const a=await db.visitAssignment.findFirstOrThrow({where:{visitStep:{visitId:v.id},status:'WAITING'},include:{qrToken:true,visitStep:true}});
 return {patientId:p.id,visitId:v.id,stepId:a.visitStepId,id:a.id,token:a.qrToken!.token,next:undefined};
}
async function nurse(w:World){
 const role=await db.role.upsert({where:{code:'NURSE'},create:{code:'NURSE',name:'Nurse'},update:{}});
 for(const code of ['visits.resume.hospital','visits.cancel.hospital','visits.lifecycle.read.hospital']){
  const p=await db.permission.upsert({where:{code},create:{code,name:code},update:{}});
  await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:p.id}},create:{roleId:role.id,permissionId:p.id},update:{}});
 }
 await db.userRoleAssignment.create({data:{userId:w.admin.id,roleId:role.id}});return actor(w.admin.id,'STAFF');
}
async function overdue(p:Patient){await db.visitAssignment.update({where:{id:p.id},data:{checkInDeadlineAt:new Date(Date.now()-1000)}});}
async function suspend(p:Patient){await overdue(p);assert.equal(await services[2].expiration.expire(p.id),true);}
function hook(client:PrismaService,clock?:Date){
 const original=client.transaction.bind(client);let release!:()=>void,entered!:()=>void;
 const gate=new Promise<void>(r=>release=r),ready=new Promise<void>(r=>entered=r);let armed=true;
 client.transaction=((work:any,options:any)=>original(async(tx:any)=>work(new Proxy(tx,{get(t,k){
  if(k==='$queryRaw')return async(...args:any[])=>{
   const sql=String(args[0]?.sql??args[0]);
   if(clock&&sql.includes('SELECT UTC_TIMESTAMP(3) AS now'))return [{now:clock}];
   const value=await t.$queryRaw(...args);
   if(!clock&&armed&&sql.includes('FROM visits ')){armed=false;entered();await gate;}
   return value;
  };return t[k];
 }})),options)) as any;
 return {ready,release,restore:()=>client.transaction=original};
}
async function race(name:string,first:()=>Promise<any>,second:()=>Promise<any>,verify:(a:any,b:any)=>Promise<void>){
 const h=hook(clients[0]);let one:Promise<any>|undefined,two:Promise<any>|undefined;
 const settle=(p:Promise<any>)=>p.then(value=>({ok:true,value}),error=>({ok:false,error}));
 try{
  one=settle(first());await Promise.race([h.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Barrier timeout')),4000))]);
  let done=false;two=settle(second()).then(r=>{done=true;return r;});await new Promise(r=>setTimeout(r,80));assert.equal(done,false,'Second client must wait behind the held Visit lock');
  h.release();await verify(await one,await two);await invariants();pass(name);
 }finally{h.release();h.restore();await Promise.all([one,two]);}
}
async function invariants(){
 const rows=await db.visitAssignment.findMany({include:{visitStep:true,queueEntry:true}});const active=new Map<string,number>();
 for(const a of rows){if(['WAITING','CHECKED_IN','IN_PROGRESS'].includes(a.status))active.set(a.visitStep.visitId,(active.get(a.visitStep.visitId)||0)+1);
 if(['CHECKED_IN','IN_PROGRESS'].includes(a.status)){assert(a.queueEntry);assert.equal(a.queueEntry.roomId,a.roomId);assert.equal(a.visitStep.status,a.status);}else assert.equal(a.queueEntry,null);
 assert((await db.checkInLog.count({where:{visitAssignmentId:a.id,success:true}}))<=1);
 }
 for(const n of active.values())assert(n<=1);
 for(const r of await db.roomRuntime.findMany())assert.equal(r.currentVisitAssignmentId,rows.find(a=>a.roomId===r.roomId&&a.status==='IN_PROGRESS')?.id??null);
 for(const d of await db.visitStepDependency.findMany({include:{step:true,requiredStep:true}}))if(['READY','ASSIGNED','CHECKED_IN','IN_PROGRESS','COMPLETED'].includes(d.step.status))assert(['COMPLETED','SKIPPED'].includes(d.requiredStep.status));
}
async function legacy(){
 await policy(false);const w=await world();const run=await db.simulationRun.create({data:{name:'Thesis markers',mode:'LOCKSTEP',seed:1,config:{}}});
 for(const kind of ['valid','expired','short','missing','visitSynthetic','patientSynthetic','rollback']){
  const p=await patient(w);const activationAt=new Date();
  if(kind==='missing')await db.visitToken.deleteMany({where:{visitAssignmentId:p.id}});
  else await db.visitToken.update({where:{visitAssignmentId:p.id},data:{expiresAt:new Date(activationAt.getTime()+(kind==='expired'?-1000:kind==='short'?1000:1800000))}});
  if(kind==='visitSynthetic')await db.visit.update({where:{id:p.visitId},data:{simulationRunId:run.id}});
  if(kind==='patientSynthetic'){const v=await db.visit.findUniqueOrThrow({where:{id:p.visitId}});await db.patient.update({where:{id:v.patientId},data:{simulationRunId:run.id}});}
  const input={assignmentId:p.id,activationAt,replaceQr:false,noticeReference:'Explicit disposable notice'};
  const before=await db.visitToken.findUnique({where:{visitAssignmentId:p.id}});
  if(kind==='rollback'){
   await assert.rejects(db.transaction(async tx=>{await prepareLegacyAssignment(tx,{...input,replaceQr:true});throw Error('Injected failure');}));
   assert.equal((await state(p)).checkInDeadlineAt,null);assert.equal(await db.activityLog.count({where:{action:'LIFECYCLE_LEGACY_PREPARED',entityId:String(p.id)}}),0);pass('legacy preparation rollback');continue;
  }
  const result=await db.transaction(tx=>prepareLegacyAssignment(tx,input),{isolationLevel:'ReadCommitted'});
  if(kind.endsWith('Synthetic')){assert.equal(result.disposition,'SYNTHETIC_EXCLUDED');assert.equal((await state(p)).checkInDeadlineAt,null);pass(kind+' excluded');continue;}
  if(kind!=='valid'){assert.equal(result.disposition,'QR_COHORT_DEFERRED');await db.transaction(tx=>prepareLegacyAssignment(tx,{...input,replaceQr:true}));}
  else assert.equal(result.disposition,'QR_PRESERVED');
  const after=await state(p);assert.equal(after.checkInDeadlineAt!.getTime(),activationAt.getTime()+600000);
  const token=await db.visitToken.findUniqueOrThrow({where:{visitAssignmentId:p.id}});assert(token.expiresAt>=after.checkInDeadlineAt!);if(kind==='valid')assert.equal(token.token,before!.token);else assert.notEqual(token.token,before?.token);
  assert.equal((await db.transaction(tx=>prepareLegacyAssignment(tx,input))).disposition,'ALREADY_PREPARED');assert.equal(await db.activityLog.count({where:{action:'LIFECYCLE_LEGACY_PREPARED',entityId:String(p.id)}}),1);pass('legacy '+kind+' QR and once-only grace');
 }
 const unknown=await patient(w);const legacyVisit=await db.visit.findUniqueOrThrow({where:{id:unknown.visitId}});await policy(true);await expectError(services[2].lifecycle.command(unknown.visitId,actor(legacyVisit.patientId),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT'},'cancel'),409);await policy(false);pass('unknown legacy cancellation history stays fail-closed');
 // These retained fixtures are deliberately terminalized for later global invariant checks.
 await db.visitAssignment.updateMany({where:{visitStep:{visitId:{in:w.visitIds}}},data:{status:'CANCELLED'}});
 await db.visitStep.updateMany({where:{visitId:{in:w.visitIds}},data:{status:'CANCELLED'}});await db.visit.updateMany({where:{id:{in:w.visitIds}},data:{status:'CANCELLED'}});
}
async function scenarios(){
 await legacy();await policy(true);
 {
 const w=await world(),p=await allocate(w);await check(services[2],w,p);await check(services[3],w,p);assert.equal(await db.roomQueueEntry.count({where:{visitAssignmentId:p.id}}),1);
 await db.visitAssignment.update({where:{id:p.id},data:{checkInDeadlineAt:new Date(Date.now()-1000)}});await check(services[3],w,p);
 const wrong=await world();await expectError(services[2].checkIn.checkIn(wrong.device.id,{token:p.token},0),403);
 await start(services[2],w,p);await expectError(services[2].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT'},'cancel'),409);
 const n=await nurse(w);await expectError(services[2].lifecycle.command(p.visitId,n,{expectedLifecycleVersion:0,reasonCode:'ADMINISTRATIVE',reason:'Requested'},'cancel'),409);
 await complete(services[2],w,p);
 const next=await db.visitAssignment.findFirstOrThrow({where:{visitStep:{visitId:p.visitId},status:'WAITING'},include:{qrToken:true}});await services[2].checkIn.checkIn(w.device.id,{token:next.qrToken!.token},0);await services[2].doctor.startExam(w.doctor.id,next.id,0);await services[2].doctor.completeExam(w.doctor.id,next.id,0);
 assert.equal((await db.visit.findUniqueOrThrow({where:{id:p.visitId}})).status,'COMPLETED');assert.equal(await db.visitStep.count({where:{visitId:p.visitId,status:'COMPLETED'}}),2);pass('normal registered two-examination Visit and Phase1A/1B scan replay/doctor lifecycle');
 }
 for(const delta of [-1,0,1]){
 const w=await world(),p=await allocate(w),a=await state(p);const clock=new Date(a.checkInDeadlineAt!.getTime()+delta),h=hook(clients[2],clock);
 try{if(delta<0)await check(services[2],w,p);else await expectError(check(services[2],w,p),409);}finally{h.restore();}pass('initial deadline '+delta+'ms (locked DB test clock adapter)');
 }
 {const w=await world(),p=await allocate(w);await db.visitToken.update({where:{visitAssignmentId:p.id},data:{expiresAt:new Date(Date.now()-1000)}});await expectError(check(services[2],w,p),409);pass('security-expired QR rejection');}
 {
 const w=await world(),p=await allocate(w),n=await nurse(w);await check(services[2],w,p);await start(services[2],w,p);await complete(services[2],w,p);
 const a=await db.visitAssignment.findFirstOrThrow({where:{visitStep:{visitId:p.visitId},status:'WAITING'},include:{qrToken:true}});const waiting={...p,id:a.id,stepId:a.visitStepId,token:a.qrToken!.token};await suspend(waiting);
 assert.equal((await state(waiting)).status,'EXPIRED');assert.equal(await db.visitToken.count({where:{visitAssignmentId:a.id}}),0);assert.equal(await services[2].assignments.countActiveByVisit(p.visitId),0);
 await services[2].routing.routeNextForVisit(p.visitId);assert.equal(await services[2].assignments.countActiveByVisit(p.visitId),0);
 await services[2].lifecycle.command(p.visitId,n,{expectedLifecycleVersion:1,reason:'PATIENT_REQUEST'},'resume');await expectError(check(services[2],w,waiting),404);
 const fresh=await db.visitAssignment.findFirstOrThrow({where:{visitStep:{visitId:p.visitId},status:'WAITING'},include:{qrToken:true}});assert.notEqual(fresh.id,a.id);assert(fresh.checkInDeadlineAt);assert.notEqual(fresh.qrToken!.token,waiting.token);
 assert.equal(await db.visitStep.count({where:{visitId:p.visitId,status:'COMPLETED'}}),1);await overdue({...waiting,id:fresh.id});await services[2].expiration.expire(fresh.id);await expectError(services[2].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1},'resume'),409);
 await services[2].lifecycle.command(p.visitId,n,{expectedLifecycleVersion:3,reasonCode:'PATIENT_REQUEST',reason:'Partial history preserved'},'cancel');assert.equal(await db.visitStep.count({where:{visitId:p.visitId,status:'COMPLETED'}}),1);pass('expiration workload/QR/suspension, nurse resume, fresh allocation, stale epoch and partial-history cancellation');
 }
 {const w=await world(),p=await allocate(w);await expectError(services[2].lifecycle.command(p.visitId,actor(randomUUID()),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT'},'cancel'),401);
 const other=await db.patient.create({data:{phone:randomUUID(),fullName:'Other disposable patient',patientTypeId:w.patientType.id}});await expectError(services[2].lifecycle.command(p.visitId,actor(other.id),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT'},'cancel'),404);
 await expectError(services[2].lifecycle.command(p.visitId,actor(w.admin.id,'STAFF'),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT',reason:'No grant'},'cancel'),403);
 assert.equal((await services[2].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:0,reasonCode:'PATIENT_LEFT'},'cancel')).applied,true);pass('patient pre-exam cancellation, ownership and explicit staff grants');}
 {const w=await world(),p=await allocate(w);await race('timely scan wins expiration',()=>check(services[0],w,p),()=>services[1].expiration.expire(p.id),async(a,b)=>{assert(a.ok&&b.ok);assert.equal(b.value,false);assert.equal((await state(p)).status,'CHECKED_IN');});}
 for(const reverse of [false,true]){
 const w=await world(),p=await allocate(w);await overdue(p);
 await race('scan versus expiration '+reverse,()=>reverse?services[0].expiration.expire(p.id):check(services[0],w,p),()=>reverse?check(services[1],w,p):services[1].expiration.expire(p.id),async(a,b)=>{if(reverse){assert(a.ok);assert(!b.ok);}else{assert(!a.ok);assert(b.ok);}assert.equal((await state(p)).status,'EXPIRED');});
 }
 {const w=await world(),p=await allocate(w);await race('duplicate scanner check-in',()=>check(services[0],w,p),()=>check(services[1],w,p),async(a,b)=>{assert(a.ok&&b.ok);assert.equal(await db.roomQueueEntry.count({where:{visitAssignmentId:p.id}}),1);});}
 {const w=await world(),p=await allocate(w);await suspend(p);await race('duplicate patient resume',()=>services[0].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1},'resume'),()=>services[1].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1},'resume'),async(a,b)=>{assert(a.ok&&b.ok);assert.equal(a.value.applied,true);assert.equal(b.value.applied,false);assert.equal(await db.activityLog.count({where:{entityId:p.visitId,action:'VISIT_RESUMED'}}),1);});}
 for(const reverse of [false,true]){
 const w=await world(),p=await allocate(w);await suspend(p);
 const resume=(i:number)=>services[i].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1},'resume'),cancel=(i:number)=>services[i].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1,reasonCode:'PATIENT_LEFT'},'cancel');
 await race('resume versus cancellation '+reverse,()=>reverse?cancel(0):resume(0),()=>reverse?resume(1):cancel(1),async(a,b)=>{assert(a.ok);assert(!b.ok);assert.equal(b.error.status,409);});
 }
 for(const reverse of [false,true]){
 const w=await world(),p=await allocate(w),n=await nurse(w);await check(services[2],w,p);
 const cancel=(i:number)=>services[i].lifecycle.command(p.visitId,n,{expectedLifecycleVersion:0,reasonCode:'PATIENT_REQUEST',reason:'Patient requested'},'cancel');
 await race('doctor start versus cancellation '+reverse,()=>reverse?cancel(0):start(services[0],w,p),()=>reverse?start(services[1],w,p):cancel(1),async(a,b)=>{assert(a.ok);assert(!b.ok);assert.equal(b.error.status,409);});
 }
 {const w=await world(),p=await allocate(w);await suspend(p);const original=services[2].audit.log.bind(services[2].audit);services[2].audit.log=async()=>{throw Error('Injected audit failure');};
 try{await assert.rejects(services[2].lifecycle.command(p.visitId,actor(p.patientId),{expectedLifecycleVersion:1},'resume'));}finally{services[2].audit.log=original;}
 assert.equal((await db.visit.findUniqueOrThrow({where:{id:p.visitId}})).status,'SUSPENDED');assert.equal(await db.routingQueue.count({where:{visitStep:{visitId:p.visitId}}}),0);pass('real transaction rollback on mandatory audit failure');}
 {
 const w=await world(),p=await allocate(w),bad=await allocate(w);await overdue(p);await overdue(bad);await db.visitAssignment.update({where:{id:bad.id},data:{checkedInAt:new Date()}});
 const markerRun=await db.simulationRun.create({data:{name:'Scheduler synthetic exclusions',mode:'LOCKSTEP',seed:1,config:{}}});
 const syntheticVisit=await allocate(w),syntheticPatient=await allocate(w);await overdue(syntheticVisit);await overdue(syntheticPatient);await db.visit.update({where:{id:syntheticVisit.visitId},data:{simulationRunId:markerRun.id}});await db.patient.update({where:{id:syntheticPatient.patientId},data:{simulationRunId:markerRun.id}});
 const scheduler=new LifecycleExpirationScheduler(db,services[2].expiration);await policy(false);await scheduler.tick();assert.equal((await state(p)).status,'WAITING');await policy(true);await scheduler.tick();assert.equal((await state(p)).status,'EXPIRED');assert.equal((await state(bad)).status,'WAITING');await scheduler.tick();assert.equal(await db.activityLog.count({where:{action:'ASSIGNMENT_EXPIRED_VISIT_SUSPENDED',entityId:p.visitId}}),1);
 assert.equal((await state(syntheticVisit)).status,'WAITING');assert.equal((await state(syntheticPatient)).status,'WAITING');assert.equal(await services[2].expiration.expire(syntheticVisit.id),false);assert.equal(await services[2].expiration.expire(syntheticPatient.id),false);
 await db.visitAssignment.update({where:{id:bad.id},data:{checkedInAt:null}});pass('single-instance scheduler disabled/no mutation, enabled sweep, poison isolation and duplicate safety');
 }
 await invariants();await policy(false);
}
async function main(){await identity();
 await db.$transaction(async tx=>{await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');try{const tables=await tx.$queryRawUnsafe<any[]>("SELECT TABLE_NAME n FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");for(const {n} of tables)if(!['_prisma_migrations','lifecycle_policy_config'].includes(n)){assert(/^[a-z_]+$/.test(n));await tx.$executeRawUnsafe('DELETE FROM '+n);}}finally{await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');}},{timeout:30000});
 await policy(false);assert.equal(await db.visit.count(),0,'Fresh thesis database required');const cfg=await db.lifecyclePolicyConfig.findUniqueOrThrow({where:{id:1}});assert.equal(cfg.policyEnabled,false);assert.equal(cfg.expirationSchedulerEnabled,false);await scenarios();}
main().catch(e=>{console.error(e);results.push({result:'FAIL',error:String(e.stack||e)});process.exitCode=1;}).finally(async()=>{
 let flagsRestoredOff=false;try{if(identityVerified){await policy(false);const config=await db.lifecyclePolicyConfig.findUniqueOrThrow({where:{id:1}});flagsRestoredOff=!config.policyEnabled&&!config.expirationSchedulerEnabled;}}catch{}await Promise.all(clients.map(c=>c.$disconnect()));writeFileSync('../docs/architecture-upgrade/phase-1c/phase-1c2/verification/thesis-mysql-result.json',JSON.stringify({results,flagsRestoredOff,clockEquality:'Injected transaction-clock result only; real MySQL state/locks',independentClients:8},null,2));
});
