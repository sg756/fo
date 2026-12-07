import { Controller, Get, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard, RolesGuard } from '../../common/guards';
import { Roles } from '../../common/decorators';
import { UserRole } from '../../common/auth-role';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private prisma: PrismaService) {}

  @Get('summary')
  async summary() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const num = (v: any) => Number(v || 0);

    const [
      pendingUsers,
      todayRegistrations,
      pendingWithdraws,
      pendingRecharges,
      activeUsers,
      totalUsers,
      disabledUsers,
      followEnabled,
      todayFollows,
      filledFollows,
      failedFollows,
      cancelFailed,
      pointAgg,
      rechargePointTodayAgg,
      rechargePointTotalAgg,
      closeTakeTodayAgg,
      closeTakeTotalAgg,
      withdrawSettledAgg,
      commissionUserAgg,
      rechargeGrossAgg,
      profitTotalAgg,
      profitTodayAgg,
      followCfgRows,
      globalTpl,
    ] = await Promise.all([
      this.prisma.user.count({ where: { status: 'PENDING', isPlatform: false } }),
      this.prisma.user.count({ where: { createdAt: { gte: startOfToday }, isPlatform: false } }),
      this.prisma.withdrawRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.rechargeOrder.count({ where: { status: { in: ['PENDING', 'CONFIRMED'] } } }),
      this.prisma.user.count({ where: { status: 'ACTIVE', isPlatform: false } }),
      this.prisma.user.count({ where: { isPlatform: false } }),
      this.prisma.user.count({ where: { status: 'DISABLED', isPlatform: false } }),
      this.prisma.user.count({ where: { followEnabled: true, isPlatform: false } }),
      this.prisma.signalFollowLog.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.signalFollowLog.count({ where: { status: 'FILLED' } }),
      this.prisma.signalFollowLog.count({ where: { status: 'FAILED' } }),
      this.prisma.signalFollowLog.count({ where: { status: 'CANCEL_FAILED' } }),
      this.prisma.pointCard.aggregate({
        where: { user: { isPlatform: false } },
        _sum: { balance: true, frozen: true },
      }),
      this.prisma.pointCardTx.aggregate({
        where: { type: 'RECHARGE', createdAt: { gte: startOfToday }, user: { isPlatform: false } },
        _sum: { amount: true },
      }),
      this.prisma.pointCardTx.aggregate({
        where: { type: 'RECHARGE', user: { isPlatform: false } },
        _sum: { amount: true },
      }),
      this.prisma.pointCardTx.aggregate({
        where: { type: 'SHARE_DEDUCT', createdAt: { gte: startOfToday }, user: { isPlatform: false } },
        _sum: { amount: true },
      }),
      this.prisma.pointCardTx.aggregate({
        where: { type: 'SHARE_DEDUCT', user: { isPlatform: false } },
        _sum: { amount: true },
      }),
      this.prisma.withdrawRequest.aggregate({
        where: { status: 'SETTLED' },
        _sum: { amount: true },
      }),
      this.prisma.commissionRecord.aggregate({
        where: { level: { in: ['DIRECT', 'INDIRECT'] }, rechargeFeeId: { not: null } },
        _sum: { amount: true },
      }),
      this.prisma.rechargeOrder.aggregate({
        where: { status: 'CREDITED', user: { isPlatform: false } },
        _sum: { amount: true },
      }),
      this.prisma.profitRecord.aggregate({ _sum: { profit: true } }),
      this.prisma.profitRecord.aggregate({
        where: { closedAt: { gte: startOfToday } },
        _sum: { profit: true },
      }),
      this.prisma.systemConfig.findMany({
        where: { key: { in: ['follow_global_applied', 'follow_user_custom_template', 'follow_ladder_template_id'] } },
        select: { key: true, value: true },
      }),
      this.prisma.followTemplate.findFirst({
        where: { isGlobal: true },
        select: { id: true, name: true },
      }),
    ]);

    const filledRate =
      filledFollows + failedFollows === 0
        ? 0
        : Math.round((filledFollows / Math.max(1, filledFollows + failedFollows)) * 100);

    const flagOn = (key: string) => {
      const v = String(followCfgRows.find((r) => r.key === key)?.value || '')
        .trim()
        .toLowerCase();
      return v === '1' || v === 'true';
    };
    const globalApplied = flagOn('follow_global_applied');
    const userCustomEnabled = flagOn('follow_user_custom_template');
    const ladderApplied = !!String(followCfgRows.find((r) => r.key === 'follow_ladder_template_id')?.value || '').trim();
    const globalReady = !!globalTpl && globalApplied;

    return {
      notifications: {
        pendingUsers,
        todayRegistrations,
        pendingWithdraws,
        pendingRecharges,
        cancelFailed,
      },
      users: {
        total: totalUsers,
        active: activeUsers,
        pending: pendingUsers,
        disabled: disabledUsers,
        todayNew: todayRegistrations,
      },
      follow: {
        enabled: followEnabled,
        todayFollows,
        filled: filledFollows,
        failed: failedFollows,
        cancelFailed,
        successRate: filledRate,
      },
      funds: {
        pointBalance: num(pointAgg._sum.balance),
        pointFrozen: num(pointAgg._sum.frozen),
        /** 充值实际入点卡。平仓抽成从同一张点卡扣 */
        rechargePointToday: num(rechargePointTodayAgg._sum.amount),
        rechargePointTotal: num(rechargePointTotalAgg._sum.amount),
        /** 流水为负数，展示成扣下的正数 */
        closeTakeToday: Math.abs(num(closeTakeTodayAgg._sum.amount)),
        closeTakeTotal: Math.abs(num(closeTakeTotalAgg._sum.amount)),
        withdrawSettled: num(withdrawSettledAgg._sum.amount),
      },
      profit: {
        total: num(profitTotalAgg._sum.profit),
        today: num(profitTodayAgg._sum.profit),
        /** 直推+间推，来自充值分润，不含平台 */
        commissionUserTotal: num(commissionUserAgg._sum.amount),
        /**
         * 已入账充值总额（用户打进来的金额，含手续费）减去用户充值分润。
         * 点卡不能提现，不再扣点卡余额；平仓消耗来自这些充值，不再加一次。
         */
        platformProfit:
          num(rechargeGrossAgg._sum.amount) - num(commissionUserAgg._sum.amount),
      },
      stats: { activeUsers },
      followTemplate: {
        /** 全局模板已创建并应用，或已勾选用户自选模板 */
        ready: globalReady || userCustomEnabled || ladderApplied,
        globalCreated: !!globalTpl,
        globalName: globalTpl?.name ?? null,
        globalApplied,
        userCustomEnabled,
      },
    };
  }
}
