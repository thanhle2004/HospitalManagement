import {checkInFixture} from '../../../test/check-in.fixture';
const at=new Date('2026-12-01T00:00:00.000Z');
function fixture(){
  const f=checkInFixture();
  f.tx.$queryRaw.mockResolvedValue([{now:at}]);
  f.state.token.expiresAt=new Date(at.getTime()+100000);
  f.state.assignment.checkInDeadlineAt=new Date(at.getTime()+1);
  return f;
}
describe('assignment deadline and scanner compatibility',()=>{
  it('accepts strictly before the deadline using DB UTC',async()=>{
    const f=fixture(); await f.service.checkIn('device-1',{token:'opaque'},0);
    expect(f.state.assignment.checkedInAt).toEqual(at);
  });
  it.each([0,-1])('rejects initial scan at/past deadline (%s) without consumption',async delta=>{
    const f=fixture();f.state.assignment.checkInDeadlineAt=new Date(at.getTime()+delta);
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).rejects.toMatchObject({response:{code:'ASSIGNMENT_DEADLINE_EXPIRED'}});
    expect(f.tokens.consumeUnused).not.toHaveBeenCalled();expect(f.state.assignment.status).toBe('WAITING');
  });
  it('replays a consumed QR after deadline without another queue/audit',async()=>{
    const f=fixture();const result=await f.service.checkIn('device-1',{token:'opaque'},0);
    f.state.assignment.checkInDeadlineAt=new Date(at.getTime()-1);
    expect(await f.service.checkIn('device-1',{token:'opaque'},0)).toEqual(result);
    expect(f.tokens.consumeUnused).toHaveBeenCalledTimes(1);expect(f.logs.create).toHaveBeenCalledTimes(1);
  });
  it('rejects consumed QR after its security expiry',async()=>{
    const f=fixture();await f.service.checkIn('device-1',{token:'opaque'},0);
    f.state.token.expiresAt=new Date(at.getTime()-1);
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).rejects.toMatchObject({status:409});
  });
  it('fails closed for missing activated deadline',async()=>{
    const f=fixture();f.state.assignment.checkInDeadlineAt=null;
    f.tx.lifecyclePolicyConfig.findUnique.mockResolvedValue({policyEnabled:true});
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).rejects.toMatchObject({response:{code:'POLICY_NOT_READY'}});
  });
  it('authorizes room before disclosing deadline',async()=>{
    const f=fixture();f.state.device.roomId=99;f.state.assignment.checkInDeadlineAt=at;
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).rejects.toMatchObject({status:403});
    expect(f.tokens.consumeUnused).not.toHaveBeenCalled();
  });
  it('enforces issued deadlines with activation flag off',async()=>{
    const f=fixture();f.state.assignment.checkInDeadlineAt=at;
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).rejects.toMatchObject({response:{code:'ASSIGNMENT_DEADLINE_EXPIRED'}});
  });
  it('does not change simulation check-in timing',async()=>{
    const f=fixture();f.state.visit.simulationRunId='synthetic' as never;
    f.state.token.expiresAt=new Date(Date.now()+100000);f.state.assignment.checkInDeadlineAt=at;
    await expect(f.service.checkIn('device-1',{token:'opaque'},0)).resolves.toHaveProperty('status','CHECKED_IN');
  });
});
