import {HttpException} from '@nestjs/common';
import {AllExceptionsFilter} from '../../common/filters/all-exceptions.filter';
import {ResumeVisitDto,NurseResumeVisitDto,PatientCancelVisitDto,StaffCancelVisitDto} from './lifecycle.controller';
describe('lifecycle API compatibility',()=>{
  it('rejects actor/deadline overrides and enforces explicit command reasons',()=>{
    expect(ResumeVisitDto.schema.safeParse({expectedLifecycleVersion:0,patientId:'other'}).success).toBe(false);
    expect(ResumeVisitDto.schema.safeParse({expectedLifecycleVersion:-1}).success).toBe(false);
    expect(NurseResumeVisitDto.schema.safeParse({expectedLifecycleVersion:0,reason:'PATIENT_REQUEST'}).success).toBe(true);
    expect(PatientCancelVisitDto.schema.safeParse({expectedLifecycleVersion:0,reasonCode:'ADMINISTRATIVE'}).success).toBe(false);
    expect(StaffCancelVisitDto.schema.safeParse({expectedLifecycleVersion:0,reasonCode:'ADMINISTRATIVE',reason:' '}).success).toBe(false);
  });
  it.each([['ASSIGNMENT_DEADLINE_EXPIRED',true],['PRIVATE_DATABASE_DETAIL',false]])('only adds allowlisted code %s to the existing error envelope', (code,allowed)=>{
    const response:any={status:jest.fn().mockReturnThis(),json:jest.fn(),setHeader:jest.fn()};
    const host:any={switchToHttp:()=>({getResponse:()=>response,getRequest:()=>({headers:{},url:'/check-in',method:'POST'})})};
    new AllExceptionsFilter().catch(new HttpException({message:'Rejected',code},409),host);
    const body=response.json.mock.calls[0][0];expect(body).toMatchObject({success:false,statusCode:409,message:'Rejected'});
    expect(body.code).toBe(allowed?code:undefined);if(allowed)expect(response.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  });
});
