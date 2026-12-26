import { IsString, IsOptional, IsIn, IsDateString } from 'class-validator';

export class DashboardQueryDto {
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;

  @IsIn(['hour', 'day'])
  @IsOptional()
  granularity?: 'hour' | 'day';

  @IsIn(['soft', 'hard', 'all'])
  @IsOptional()
  navigationType?: 'soft' | 'hard' | 'all';

  @IsIn(['front', 'admin', 'all'])
  @IsOptional()
  scope?: 'front' | 'admin' | 'all';

  @IsString()
  @IsOptional()
  sessionId?: string;
}
