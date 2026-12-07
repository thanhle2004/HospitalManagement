import { Prisma } from '@prisma/client';
import { isLifecycleContention, LifecycleContention, lockLifecycle, retryLifecycle } from './lifecycle-locks';

const known = (code:string,meta?:Record<string,unknown>) => new Prisma.PrismaClientKnownRequestError('test',{code,clientVersion:'5.22',meta});
describe('Lifecycle concurrency infrastructure',()=>{
  it('sorts and deduplicates lock identities without interpolating values into SQL',async()=>{
    const query=jest.fn().mockResolvedValue([]);
    await lockLifecycle({$queryRaw:query} as never,{rooms:[9,2,9],visits:['z','a'],devices:["quote'bound"]});
    expect(query.mock.calls.map(([sql])=>sql.values[0])).toEqual(['a','z',2,9,"quote'bound"]);
    expect(query.mock.calls[4][0].sql).not.toContain("quote'bound");
  });
  it('does not retry unrelated permanent unique constraints',async()=>{
    const permanent=known('P2002',{modelName:'User',target:'users_email_key'});
    const work=jest.fn().mockRejectedValue(permanent);
    await expect(retryLifecycle(work)).rejects.toBe(permanent);expect(work).toHaveBeenCalledTimes(1);
    expect(isLifecycleContention(known('P2002'))).toBe(false);
    expect(isLifecycleContention(known('P2002',{modelName:'RoomQueueEntry',target:'room_queue_entries_room_id_position_key'}))).toBe(true);
  });
  it('restarts the whole callback for a changed discovered graph',async()=>{
    const work=jest.fn().mockRejectedValueOnce(new LifecycleContention()).mockResolvedValue('fresh');
    await expect(retryLifecycle(work)).resolves.toBe('fresh');expect(work).toHaveBeenCalledTimes(2);
  });
  it('bounds raw database timeout attempts and leaves business errors untouched',async()=>{
    const work=jest.fn().mockRejectedValue(known('P2010',{code:'1205'}));
    await expect(retryLifecycle(work)).rejects.toMatchObject({status:503});expect(work).toHaveBeenCalledTimes(3);
    const forbidden=Object.assign(new Error('forbidden'),{status:403});const auth=jest.fn().mockRejectedValue(forbidden);
    await expect(retryLifecycle(auth)).rejects.toBe(forbidden);expect(auth).toHaveBeenCalledTimes(1);
  });
});
