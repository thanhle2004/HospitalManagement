import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { PatientJwtAuthGuard } from '../patient-auth/guards/patient-jwt-auth.guard';
import { CurrentPatient } from '../patient-auth/decorators/current-patient.decorator';
import { PatientJwtPayload } from '../patient-auth/interfaces/patient-jwt-payload.interface';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { VisitLifecycleService } from './visit-lifecycle.service';
const version = { expectedLifecycleVersion: z.number().int().nonnegative() };
export class ResumeVisitDto extends createZodDto(z.object(version).strict()) {
}
export class NurseResumeVisitDto extends createZodDto(z.object({ ...version, reason: z.literal('PATIENT_REQUEST') }).strict()) {
}
export class PatientCancelVisitDto extends createZodDto(z.object({ ...version, reasonCode: z.literal('PATIENT_LEFT') }).strict()) {
}
export class StaffCancelVisitDto extends createZodDto(z.object({ ...version, reasonCode: z.enum(['PATIENT_REQUEST', 'PATIENT_LEFT', 'ADMINISTRATIVE']), reason: z.string().trim().min(1).max(500) }).strict()) {
}
@Controller('visits')
export class LifecycleController {
    constructor(private readonly lifecycle: VisitLifecycleService) { }
    @Public()
    @UseGuards(PatientJwtAuthGuard)
    @Get('me/:id/lifecycle')
    @Header('Cache-Control', 'no-store')
    patientRead(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentPatient()
    actor: PatientJwtPayload) { return this.lifecycle.read(id, { ...actor, kind: 'PATIENT' }); }
    @Public()
    @UseGuards(PatientJwtAuthGuard)
    @Post('me/:id/resume')
    @HttpCode(200)
    @Header('Cache-Control', 'no-store')
    patientResume(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentPatient()
    actor: PatientJwtPayload,
    @Body()
    input: ResumeVisitDto) { return this.lifecycle.command(id, { ...actor, kind: 'PATIENT' }, input, 'resume'); }
    @Public()
    @UseGuards(PatientJwtAuthGuard)
    @Post('me/:id/cancel')
    @HttpCode(200)
    @Header('Cache-Control', 'no-store')
    patientCancel(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentPatient()
    actor: PatientJwtPayload,
    @Body()
    input: PatientCancelVisitDto) { return this.lifecycle.command(id, { ...actor, kind: 'PATIENT' }, input, 'cancel'); }
    @Get(':id/lifecycle')
    @Permissions('visits.lifecycle.read.hospital')
    @Header('Cache-Control', 'no-store')
    staffRead(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentUser()
    actor: JwtPayload) { return this.lifecycle.read(id, { ...actor, kind: 'STAFF' }); }
    @Post(':id/resume')
    @Permissions('visits.resume.hospital')
    @HttpCode(200)
    @Header('Cache-Control', 'no-store')
    nurseResume(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentUser()
    actor: JwtPayload,
    @Body()
    input: NurseResumeVisitDto) { return this.lifecycle.command(id, { ...actor, kind: 'STAFF' }, input, 'resume'); }
    @Post(':id/cancel')
    @Permissions('visits.cancel.hospital')
    @HttpCode(200)
    @Header('Cache-Control', 'no-store')
    staffCancel(
    @Param('id', ParseUUIDPipe)
    id: string,
    @CurrentUser()
    actor: JwtPayload,
    @Body()
    input: StaffCancelVisitDto) { return this.lifecycle.command(id, { ...actor, kind: 'STAFF' }, input, 'cancel'); }
}
