import { LifecycleController } from './lifecycle.controller';
import { VisitLifecycleService } from './visit-lifecycle.service';
import { LifecycleExpirationScheduler } from './lifecycle-expiration.scheduler';
import { Module } from '@nestjs/common';
import { ActivityLogModule } from '../activity-log/activity-log.module';
import { LifecyclePolicyController } from './lifecycle-policy.controller';
import { LifecyclePolicyService } from './lifecycle-policy.service';
import { LifecycleExpirationService } from './lifecycle-expiration.service';
import { VisitsController } from './visits.controller';
import { VisitsService } from './visits.service';
import { VisitsRepository } from './repositories/visits.repository';
import { VisitStepsRepository } from './repositories/visit-steps.repository';
import { VisitStepDependenciesRepository } from './repositories/visit-step-dependencies.repository';
import { RoutingQueueRepository } from './repositories/routing-queue.repository';
import { FlowsModule } from '../flows/flows.module';
import { RoomTypesModule } from '../room-types/room-types.module';

@Module({
  imports: [
    ActivityLogModule,
    FlowsModule, // dùng FlowsRepository.findByIdWithGraph để copy sang VisitStep
    RoomTypesModule, // validate roomTypeId khi Doctor thêm bước ad-hoc
  ],
  controllers: [VisitsController, LifecyclePolicyController, LifecycleController],
  providers: [
    LifecyclePolicyService,
    VisitLifecycleService,
    LifecycleExpirationScheduler,
    LifecycleExpirationService,
    VisitsService,
    VisitsRepository,
    VisitStepsRepository,
    VisitStepDependenciesRepository,
    RoutingQueueRepository,
  ],
  exports: [
    VisitsService, // DoctorModule gọi resolveDependenciesAndCheckCompletion()
    VisitsRepository,
    VisitStepsRepository,
    VisitStepDependenciesRepository,
    RoutingQueueRepository,
  ],
})
export class VisitsModule {}
