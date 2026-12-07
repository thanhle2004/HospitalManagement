import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import * as request from 'supertest';
import { AiRoutingLabController } from './lab.controller';
import { AiRoutingLabService } from './lab.service';
import { SimulationEnabledGuard } from '../simulation-enabled.guard';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';

describe('AI Routing Lab HTTP authorization and validation', () => {
  let app: INestApplication;
  const lab = { policies: jest.fn().mockResolvedValue([]), start: jest.fn().mockResolvedValue({ id: 'test-run' }) };
  const rbac = { userHasEveryPermission: jest.fn() };
  const enabled = { canActivate: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [AiRoutingLabController], providers: [{ provide: AiRoutingLabService, useValue: lab }] })
      .overrideGuard(SimulationEnabledGuard).useValue(enabled).compile();
    app = module.createNestApplication();
    app.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-principal']) req.user = { sub: 'test-admin', role: 'ADMIN' }; next(); });
    app.useGlobalGuards(new PermissionsGuard(new Reflector(), rbac as never));
    app.useGlobalPipes(new ZodValidationPipe()); await app.init();
  });
  beforeEach(() => { jest.clearAllMocks(); enabled.canActivate.mockReturnValue(true); rbac.userHasEveryPermission.mockResolvedValue(true); });
  afterAll(() => app.close());
  it('denies absent principals and insufficient permissions before exposing artifacts', async () => {
    await request(app.getHttpServer()).get('/simulation/ai-routing-lab/policies').expect(403);
    rbac.userHasEveryPermission.mockResolvedValue(false);
    await request(app.getHttpServer()).get('/simulation/ai-routing-lab/models').set('x-test-principal', '1').expect(403);
    expect(lab.policies).not.toHaveBeenCalled();
  });
  it('requires simulation.manage and the enabled simulation environment', async () => {
    await request(app.getHttpServer()).get('/simulation/ai-routing-lab/policies').set('x-test-principal', '1').expect(200);
    expect(rbac.userHasEveryPermission).toHaveBeenCalledWith('test-admin', ['simulation.manage'], 'ADMIN');
    enabled.canActivate.mockReturnValue(false);
    await request(app.getHttpServer()).get('/simulation/ai-routing-lab/policies').set('x-test-principal', '1').expect(403);
  });
  it('rejects checkpoint paths and reserved seeds at the HTTP boundary', async () => {
    const config = { policyId: 'CANDIDATE_PPO', patientCount: 5, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS', seed: 90000001 };
    await request(app.getHttpServer()).post('/simulation/ai-routing-lab/runs').set('x-test-principal', '1').send({ ...config, checkpoint: '../model.pt' }).expect(400);
    await request(app.getHttpServer()).post('/simulation/ai-routing-lab/runs').set('x-test-principal', '1').send({ ...config, seed: 5601001 }).expect(400);
    expect(lab.start).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post('/simulation/ai-routing-lab/runs').set('x-test-principal', '1').send(config).expect(201);
  });
});
