import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AdminQueueService } from './admin-queue.service';
function fixture() {
  const entry={id:4,roomId:1,visitAssignmentId:9,position:3,visitAssignment:{roomId:1,status:'CHECKED_IN'}};
  const tx={$queryRaw:jest.fn().mockResolvedValue([])};
  const queue={findByIdWithAssignment:jest.fn(async()=>entry),getMinPosition:jest.fn().mockResolvedValue(1),findNextAfter:jest.fn().mockResolvedValue({position:5}),updatePosition:jest.fn(async(_id:number,p:number)=>{entry.position=p;})};
  const audit={log:jest.fn().mockResolvedValue(undefined)}; const events=new EventEmitter2();const publish=jest.spyOn(events,'emitAsync');
  const prisma={transaction:jest.fn(async(work:(tx:unknown)=>Promise<unknown>)=>{const before=entry.position;try{return await work(tx);}catch(e){entry.position=before;throw e;}})};
  return {entry,tx,queue,audit,publish,prisma,service:new AdminQueueService(queue as never,audit as never,events,prisma as never)};
}
describe('AdminQueueService reorder safeguards',()=>{
  it('preserves committed reorder success when notification rejects',async()=>{
    const f=fixture();f.publish.mockRejectedValueOnce(new Error('notification offline'));
    await expect(f.service.moveToFront('admin',4)).resolves.toBeUndefined();
    expect(f.entry.position).toBe(0);expect(f.audit.log).toHaveBeenCalledTimes(1);
  });
  it('does not reorder a patient whose exam is already in progress',async()=>{const f=fixture();f.entry.visitAssignment.status='IN_PROGRESS';await expect(f.service.moveToFront('admin',4)).rejects.toBeInstanceOf(BadRequestException);expect(f.queue.updatePosition).not.toHaveBeenCalled();});
  it('moves a checked-in patient and atomically audits the intervention',async()=>{const f=fixture();await f.service.moveToFront('admin',4);expect(f.queue.updatePosition).toHaveBeenCalledWith(4,0,f.tx);expect(f.audit.log).toHaveBeenCalledWith(expect.objectContaining({userId:'admin',action:'ROOM_QUEUE_MOVE_TO_FRONT',entityId:'4'}),f.tx);expect(f.publish).toHaveBeenCalledTimes(1);});
  it('rolls back a position change when audit fails',async()=>{const f=fixture();f.audit.log.mockRejectedValueOnce(new Error('audit unavailable'));await expect(f.service.moveToFront('admin',4)).rejects.toThrow('audit unavailable');expect(f.entry.position).toBe(3);expect(f.publish).not.toHaveBeenCalled();});
  it('rejects a source removed between discovery and locking',async()=>{const f=fixture();f.queue.findByIdWithAssignment.mockResolvedValueOnce(f.entry).mockResolvedValueOnce(null as never);await expect(f.service.moveToFront('admin',4)).rejects.toMatchObject({status:404});expect(f.queue.updatePosition).not.toHaveBeenCalled();});
  it('retains fractional neighbor ordering',async()=>{const f=fixture();f.queue.findByIdWithAssignment.mockResolvedValueOnce(f.entry).mockResolvedValueOnce(f.entry).mockResolvedValueOnce({...f.entry,id:8,position:2});await f.service.moveAfter('admin',4,8);expect(f.queue.updatePosition).toHaveBeenCalledWith(4,3.5,f.tx);});
  it('validates lifecycle again after the room lock',async()=>{const f=fixture();f.tx.$queryRaw.mockImplementationOnce(async()=>{f.entry.visitAssignment.status='COMPLETED';return [];});await expect(f.service.moveToFront('admin',4)).rejects.toMatchObject({status:400});expect(f.queue.updatePosition).not.toHaveBeenCalled();});
});
