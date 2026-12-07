import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { IsNumber, Max, Min } from 'class-validator';
import { UserRole } from '../../common/auth-role';
import { CurrentUser, Roles } from '../../common/decorators';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { AuditService } from '../../common/audit.service';
import { DepositFeeService } from './deposit-fee.service';

class FeeRateDto {
  /** 0～1，例如 2% 传 0.02 */
  @IsNumber()
  @Min(0)
  @Max(1)
  feeRate: number;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/deposit-fees')
export class DepositFeeController {
  constructor(
    private svc: DepositFeeService,
    private audit: AuditService,
  ) {}

  @Get('setting')
  setting() {
    return this.svc.getSetting();
  }

  @Post('setting')
  async saveSetting(@Body() dto: FeeRateDto, @CurrentUser('sub') actorId: string) {
    const saved = await this.svc.setRate(dto.feeRate, actorId);
    await this.audit.log({
      actorId,
      action: 'DEPOSIT_FEE_RATE',
      targetType: 'DepositFeeSetting',
      targetId: 'default',
      detail: { feeRate: dto.feeRate },
    });
    return saved;
  }

  @Get()
  list(
    @Query('nickname') nickname?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('skip') skip = '0',
    @Query('take') take = '20',
  ) {
    return this.svc.list({
      nickname,
      from,
      to,
      skip: Number(skip),
      take: Number(take),
    });
  }
}
