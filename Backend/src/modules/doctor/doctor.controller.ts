import { Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DoctorService } from './doctor.service';
import { DoctorQueueEntryDto } from './dto/doctor-queue-entry.dto';
import { ExamActionResponseDto } from './dto/exam-action-response.dto';
import { DoctorAssignmentResponseDto } from '../doctor-assignments/dto/doctor-assignment-response.dto';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@ApiTags('Doctor')
@ApiBearerAuth()
@Permissions('doctor.workflow')
@Controller('doctor')
export class DoctorController {
  constructor(private readonly doctorService: DoctorService) {}

  @Get('duty-assignments')
  @ApiOperation({ summary: 'Ca trực hiện tại và sắp tới của bác sĩ đăng nhập' })
  @ApiOkResponse({ type: DoctorAssignmentResponseDto, isArray: true })
  getMyDutyAssignments(@CurrentUser() user: JwtPayload) {
    return this.doctorService.getMyDutyAssignments(user.sub);
  }

  @Post('duty-assignments/:id/confirm-room')
  @ApiOperation({ summary: 'Xác nhận đã có mặt tại đúng phòng trực được phân công' })
  @ApiOkResponse({ type: DoctorAssignmentResponseDto })
  confirmDutyRoom(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.doctorService.confirmDutyRoom(user.sub, id, user.tokenVersion ?? 0);
  }

  @Get('queue')
  @ApiOperation({
    summary: 'Danh sách bệnh nhân đang chờ tại (các) phòng mình được phân công',
  })
  @ApiOkResponse({ type: DoctorQueueEntryDto, isArray: true })
  getMyQueue(@CurrentUser() user: JwtPayload) {
    return this.doctorService.getMyQueue(user.sub);
  }

  @Post('visit-assignments/:id/start')
  @ApiOperation({ summary: 'Bắt đầu khám 1 bệnh nhân đã check-in' })
  @ApiOkResponse({ type: ExamActionResponseDto })
  startExam(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.doctorService.startExam(user.sub, id, user.tokenVersion ?? 0);
  }

  @Post('visit-assignments/:id/complete')
  @ApiOperation({ summary: 'Hoàn thành khám — tự động mở khoá bước kế tiếp' })
  @ApiOkResponse({ type: ExamActionResponseDto })
  completeExam(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.doctorService.completeExam(user.sub, id, user.tokenVersion ?? 0);
  }
}
