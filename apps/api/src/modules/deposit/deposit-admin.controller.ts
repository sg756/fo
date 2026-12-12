import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsNumber, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import { UserRole } from '../../common/auth-role';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { CurrentUser, Roles } from '../../common/decorators';
import { AuditService } from '../../common/audit.service';
import { DepositService } from './deposit.service';
import { DepositScannerService } from './deposit.scanner';
import { DepositChainSettingsService } from './deposit-chain-settings.service';
import { WalletService } from './wallet.service';
import { DepositChain } from './chain.config';

class ChainSettingsDto {
  @IsBoolean() scanEnabled: boolean;
  @IsNumber() @Min(30_000) @Max(3_600_000) scanMs: number;
  @IsNumber() @Min(60_000) @Max(24 * 60 * 60_000) banBackoffMaxMs: number;
  @IsString() primary: string;
  @IsArray() @IsString({ each: true }) enabled: string[];
  @IsOptional() @IsObject() rpc?: Record<string, string>;
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/deposit')
export class DepositAdminController {
  constructor(
    private deposit: DepositService,
    private scanner: DepositScannerService,
    private chainSettings: DepositChainSettingsService,
    private wallets: WalletService,
    private audit: AuditService,
  ) {}

  /** 当前生效的充值链配置（库优先，否则环境变量） */
  @Get('chain-settings')
  chainSettingsGet() {
    return this.chainSettings.get();
  }

  /** 写入库并立刻生效；新开放的链马上给老用户补齐地址，不用等扫块 */
  @Put('chain-settings')
  async chainSettingsSave(@Body() body: ChainSettingsDto, @CurrentUser('sub') actorId: string) {
    const saved = await this.chainSettings.save(body);
    let backfilled = 0;
    try {
      backfilled = await this.wallets.backfillEnabledChainWallets();
    } catch (e: any) {
      // 配置已生效；补地址失败不回滚，下次用户取充值地址时仍会补
    }
    await this.audit.log({
      actorId,
      action: 'deposit.chain_settings',
      targetType: 'SystemConfig',
      targetId: saved.enabled.join(','),
      detail: { primary: saved.primary, scanEnabled: saved.scanEnabled, backfilled },
    });
    return { ...saved, backfilled };
  }

  /** 手动触发扫块 */
  @Post('scan')
  scan(@Query('chain') chain?: DepositChain) {
    return this.scanner.scanNow(chain);
  }

  /** 手动对某笔充值入账 (幂等) */
  @Post('orders/:id/credit')
  async credit(@Param('id') id: string, @CurrentUser('sub') actorId: string) {
    const order = await this.deposit.creditIfNeeded(id);
    await this.audit.log({
      actorId,
      action: 'DEPOSIT_CREDIT',
      targetType: 'RechargeOrder',
      targetId: id,
    });
    return order;
  }
}
