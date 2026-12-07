import { BadRequestException, Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { SimulationEnabledGuard } from '../simulation-enabled.guard';
import { AiRoutingLabService } from './lab.service';
import { StartLabDto } from './lab-contract';
import { researchHistory } from './research-history';
import { decisionPage, DecisionQuerySchema } from './decision-page';

@ApiTags('AI Routing Lab — research only')
@ApiBearerAuth()
@Permissions('simulation.manage')
@UseGuards(SimulationEnabledGuard)
@Controller('simulation/ai-routing-lab')
export class AiRoutingLabController {
  constructor(private readonly lab: AiRoutingLabService) {}
  @Get('policies') policies() { return this.lab.policies(); }
  @Get('models') async models() { return (await this.lab.policies()).filter(p => p.trainingRequirement); }
  @Get('readiness') readiness() { return this.lab.policies(); }
  @Get('history') history() { return researchHistory(); }
  @Post('runs') start(@Body() dto: StartLabDto) { return this.lab.start(dto); }
  @Get('runs/:id') status(@Param('id') id: string) { const run = this.lab.get(id); const { result, ...status } = run; return { ...status, hasResult: Boolean(result) }; }
  @Get('runs/:id/results') results(@Param('id') id: string) { const run = this.lab.get(id); return { ...run, result: run.result ? { ...run.result, decisions: undefined } : undefined }; }
  @Get('runs/:id/decisions') decisions(@Param('id') id: string, @Query() query: Record<string, string>) {
    const parsed = DecisionQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException('Invalid decision filter or pagination');
    return decisionPage(this.lab.get(id).result?.decisions ?? [], parsed.data);
  }
  @Post('runs/:id/cancel') cancel(@Param('id') id: string) { const run = this.lab.cancel(id); return { id: run.id, status: run.status }; }
}
