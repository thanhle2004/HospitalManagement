import {Body,Controller,Get,Header,Patch} from '@nestjs/common';
import {createZodDto} from 'nestjs-zod';
import {z} from 'zod';
import {CurrentUser} from '../auth/decorators/current-user.decorator';
import {JwtPayload} from '../auth/interfaces/jwt-payload.interface';
import {Permissions} from '../rbac/decorators/permissions.decorator';
import {LifecyclePolicyService} from './lifecycle-policy.service';
export class UpdateLifecyclePolicyDto extends createZodDto(z.object({checkInDeadlineSeconds:z.number().int().min(60).max(1800),expectedVersion:z.number().int().nonnegative(),reason:z.string().trim().min(1).max(500)}).strict()){}
@Controller('admin/lifecycle-policy')
export class LifecyclePolicyController {
  constructor(private readonly policy:LifecyclePolicyService){}
  @Get()
  @Header('Cache-Control','no-store')
  @Permissions('lifecycle.config.read')
  read(@CurrentUser() actor:JwtPayload){return this.policy.read(actor);}
  @Patch()
  @Header('Cache-Control','no-store')
  @Permissions('lifecycle.config.manage')
  update(@CurrentUser() actor:JwtPayload,@Body() input:UpdateLifecyclePolicyDto){return this.policy.update(actor,input);}
}
