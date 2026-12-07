import { EventEmitter2 } from '@nestjs/event-emitter';
import { DoctorService } from './doctor.service';
function fixture() {
  const state={assignment:{id:9,roomId:4,status:'CHECKED_IN',visitStep:{id:12,visitId:'v',status:'CHECKED_IN'}},runtime:{roomId:4,currentVisitAssignmentId:null as number|null,version:3},queue:{roomId:4,position:8} as {roomId:number;position:number}|null,user:{status:'ACTIVE',tokenVersion:0},visit:{status:'WAITING'}};
  const tx={$queryRaw:jest.fn().mockResolvedValue([]),user:{findUnique:jest.fn(async()=>state.user)},visit:{findUnique:jest.fn(async()=>state.visit)},roomQueueEntry:{findUnique:jest.fn(async()=>state.queue)},visitAssignment:{count:jest.fn().mockResolvedValue(0),updateMany:jest.fn(async({data})=>{Object.assign(state.assignment,data);return {count:1};})},visitStep:{updateMany:jest.fn(async({data})=>{Object.assign(state.assignment.visitStep,data);return {count:1};})}};
  const dutyRow={id:5,roomId:4,doctorId:'d',startTime:new Date(0),endTime:null,roomConfirmedAt:null as Date|null,doctor:{id:'d',email:'synthetic@test',profile:null},room:{id:4,roomNumber:'4',name:'Room'}};
  const duties={findActiveRoomIdsForDoctor:jest.fn().mockResolvedValue([4]),findById:jest.fn(async()=>dutyRow),confirmRoom:jest.fn(async(_id:number,at:Date)=>{dutyRow.roomConfirmedAt=at;})};
  const assignments={findByIdWithStep:jest.fn(async()=>state.assignment)};
  const runtime={ensureExists:jest.fn().mockResolvedValue({}),findByRoomId:jest.fn(async()=>state.runtime),trySetCurrentAssignment:jest.fn(async(_room:number,id:number|null)=>{state.runtime.currentVisitAssignmentId=id;state.runtime.version++;return true;})};
  const queue={deleteByVisitAssignment:jest.fn(async()=>{state.queue=null;})};
  const visits={resolveDependenciesAndCheckCompletion:jest.fn().mockResolvedValue([13])};
  const prisma={transaction:jest.fn(async(work:(tx:unknown)=>Promise<unknown>)=>{const before=structuredClone(state);try{return await work(tx);}catch(e){Object.assign(state,before);throw e;}})};
  const events=new EventEmitter2();const publish=jest.spyOn(events,'emitAsync');
  const service=new DoctorService(duties as never,assignments as never,queue as never,runtime as never,{} as never,visits as never,prisma as never,events);
  return {state,tx,duties,assignments,runtime,queue,visits,prisma,publish,events,service,dutyRow};
}
describe('DoctorService locked lifecycle',()=>{
  it('rejects suspended visits before starting an examination',async()=>{
    const f=fixture();f.state.visit.status='SUSPENDED';
    await expect(f.service.startExam('d',9)).rejects.toMatchObject({status:409});expect(f.state.assignment.status).toBe('CHECKED_IN');
  });
  it('does not report a committed start as failed when notification rejects',async()=>{
    const f=fixture();f.events.on('visit.updated',async()=>{throw new Error('notification offline');});
    await expect(f.service.startExam('d',9)).resolves.toMatchObject({status:'IN_PROGRESS'});
    expect(f.state.assignment.status).toBe('IN_PROGRESS');expect(f.state.runtime.currentVisitAssignmentId).toBe(9);
  });
  it('confirms only an owned currently active duty',async()=>{const f=fixture();await f.service.confirmDutyRoom('d',5,0);expect(f.duties.confirmRoom).toHaveBeenCalledWith(5,expect.any(Date),f.tx);expect(f.dutyRow.roomConfirmedAt).not.toBeNull();});
  it('keeps the queue locked until duty confirmation',async()=>{const f=fixture();f.duties.findActiveRoomIdsForDoctor.mockResolvedValue([]);await expect(f.service.startExam('d',9)).rejects.toMatchObject({status:403});expect(f.runtime.trySetCurrentAssignment).not.toHaveBeenCalled();});
  it('claims an idle room and permits an arbitrary checked-in queue entry',async()=>{const f=fixture();await expect(f.service.startExam('d',9,0)).resolves.toEqual({visitAssignmentId:9,status:'IN_PROGRESS'});expect(f.state.runtime.currentVisitAssignmentId).toBe(9);expect(f.state.assignment.visitStep.status).toBe('IN_PROGRESS');expect(f.state.queue!.position).toBe(8);});
  it('rejects a duplicate successful start',async()=>{const f=fixture();await f.service.startExam('d',9);await expect(f.service.startExam('d',9)).rejects.toMatchObject({status:409});expect(f.publish).toHaveBeenCalledTimes(1);});
  it('rechecks revocation after locking',async()=>{const f=fixture();f.tx.$queryRaw.mockImplementationOnce(async()=>{f.state.user.tokenVersion=1;return [];});await expect(f.service.startExam('d',9,0)).rejects.toMatchObject({status:403});expect(f.runtime.trySetCurrentAssignment).not.toHaveBeenCalled();});
  it('rejects a cancelled assignment under the lock',async()=>{const f=fixture();f.state.assignment.status='CANCELLED';await expect(f.service.startExam('d',9)).rejects.toMatchObject({status:409});});
  it('atomically completes, dequeues, releases runtime and advances dependencies once',async()=>{const f=fixture();await f.service.startExam('d',9);await expect(f.service.completeExam('d',9)).resolves.toMatchObject({status:'COMPLETED'});expect(f.state.queue).toBeNull();expect(f.state.runtime.currentVisitAssignmentId).toBeNull();expect(f.visits.resolveDependenciesAndCheckCompletion).toHaveBeenCalledWith('v',f.tx);await expect(f.service.completeExam('d',9)).rejects.toMatchObject({status:409});expect(f.visits.resolveDependenciesAndCheckCompletion).toHaveBeenCalledTimes(1);});
  it('routes an existing independent READY sibling when no new step was unlocked',async()=>{const f=fixture();await f.service.startExam('d',9);f.visits.resolveDependenciesAndCheckCompletion.mockResolvedValue([]);await f.service.completeExam('d',9);expect(f.publish).toHaveBeenCalledWith('visit-step.ready',expect.objectContaining({visitStepId:12}));});
  it('retries a failed runtime CAS with a fresh transaction',async()=>{const f=fixture();f.runtime.trySetCurrentAssignment.mockResolvedValueOnce(false);await f.service.startExam('d',9);expect(f.prisma.transaction).toHaveBeenCalledTimes(2);expect(f.state.runtime.currentVisitAssignmentId).toBe(9);});
  it('returns 409 after bounded runtime CAS exhaustion without mutation',async()=>{const f=fixture();f.runtime.trySetCurrentAssignment.mockResolvedValue(false);await expect(f.service.startExam('d',9)).rejects.toMatchObject({status:409});expect(f.prisma.transaction).toHaveBeenCalledTimes(3);expect(f.state.assignment.status).toBe('CHECKED_IN');expect(f.state.runtime.currentVisitAssignmentId).toBeNull();});
  it('does not release a different runtime owner',async()=>{const f=fixture();await f.service.startExam('d',9);f.state.runtime.currentVisitAssignmentId=99;await expect(f.service.completeExam('d',9)).rejects.toMatchObject({status:409});expect(f.state.runtime.currentVisitAssignmentId).toBe(99);expect(f.state.assignment.status).toBe('IN_PROGRESS');});
  it('rolls back completion if dependency persistence fails',async()=>{const f=fixture();await f.service.startExam('d',9);f.visits.resolveDependenciesAndCheckCompletion.mockRejectedValueOnce(new Error('dependency write'));await expect(f.service.completeExam('d',9)).rejects.toThrow('dependency write');expect(f.state.assignment.status).toBe('IN_PROGRESS');expect(f.state.queue).not.toBeNull();expect(f.state.runtime.currentVisitAssignmentId).toBe(9);});
});
