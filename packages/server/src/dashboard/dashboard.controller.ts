import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto } from './dto/query.dto';
import { JwtAuthGuard } from '@/auth/guards/jwt-auth.guard';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  getOverview(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getOverview(query);
  }

  @Get('traffic')
  getTraffic(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getTraffic(query);
  }

  @Get('visitors/:sessionId')
  getVisitor(
    @Param('sessionId') sessionId: string,
    @Query() query: DashboardQueryDto,
  ) {
    return this.dashboardService.getVisitor(sessionId, query);
  }

  @Get('performance')
  getPerformance(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getPerformance(query);
  }

  @Get('errors')
  getErrors(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getErrors(query);
  }

  @Get('errors/:id')
  getErrorDetail(@Param('id') id: string) {
    return this.dashboardService.getErrorDetail(id);
  }

  @Get('uptime')
  getUptime(@Query() query: DashboardQueryDto) {
    return query.startDate && query.endDate
      ? this.dashboardService.getUptimeRange(query)
      : this.dashboardService.getUptime();
  }
}
