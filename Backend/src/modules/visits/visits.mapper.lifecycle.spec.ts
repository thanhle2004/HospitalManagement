import {VisitsMapper} from './visits.mapper';
const now=new Date('2026-12-01T00:00:00Z');
function visit(status='WAITING',usedAt:Date|null=null,deadline:Date|null=new Date(now.getTime()+1000)){
  return {id:'visit',status:'WAITING',flow:{id:1,code:'F',name:'Flow'},steps:[{id:1,status:'ASSIGNED',roomType:{id:1,name:'Exam'},dependencies:[],assignments:[{id:1,status,room:{id:1,roomNumber:'1',name:'Exam'},checkInDeadlineAt:deadline,qrToken:{token:'opaque',usedAt,expiresAt:new Date(now.getTime()+100000)}}]}]} as any;
}
describe('Patient QR lifecycle projection',()=>{
  beforeEach(()=>{jest.useFakeTimers();jest.setSystemTime(now);});
  afterEach(()=>jest.useRealTimers());
  it('preserves a valid initial QR and response shape',()=>{
    expect(VisitsMapper.toDetailResponseDto(visit()).steps[0].assignment).toEqual({room:{id:1,roomNumber:'1',name:'Exam'},qrToken:'opaque',qrExpiresAt:new Date(now.getTime()+100000)});
  });
  it.each(['EXPIRED','CANCELLED','COMPLETED'])('does not present historical %s assignment as current',status=>{
    expect(VisitsMapper.toDetailResponseDto(visit(status)).steps[0].assignment).toBeNull();
  });
  it('suppresses elapsed and consumed QR without reissuing it',()=>{
    expect(VisitsMapper.toDetailResponseDto(visit('WAITING',null,now)).steps[0].assignment?.qrToken).toBeNull();
    expect(VisitsMapper.toDetailResponseDto(visit('CHECKED_IN',now)).steps[0].assignment?.qrToken).toBeNull();
  });
  it('suppresses security-expired QR even if deadline is still open',()=>{
    const v=visit();v.steps[0].assignments[0].qrToken.expiresAt=new Date(now.getTime()-1);
    expect(VisitsMapper.toDetailResponseDto(v).steps[0].assignment?.qrToken).toBeNull();
  });
});
