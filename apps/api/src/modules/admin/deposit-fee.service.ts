import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const SETTING_ID = 'default';

@Injectable()
export class DepositFeeService {
  constructor(private prisma: PrismaService) {}

  async getSetting() {
    const row = await this.prisma.depositFeeSetting.upsert({
      where: { id: SETTING_ID },
      create: { id: SETTING_ID, feeRate: 0 },
      update: {},
    });
    return { feeRate: String(row.feeRate), updatedAt: row.updatedAt };
  }

  async setRate(feeRate: number, updatedById?: string) {
    if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 1) {
      throw new BadRequestException('手续费比例须在 0～100%');
    }
    const row = await this.prisma.depositFeeSetting.upsert({
      where: { id: SETTING_ID },
      create: { id: SETTING_ID, feeRate, updatedById },
      update: { feeRate, updatedById },
    });
    return { feeRate: String(row.feeRate), updatedAt: row.updatedAt };
  }

  async list(params: { nickname?: string; from?: string; to?: string; skip?: number; take?: number }) {
    const skip = Math.max(0, Number(params.skip) || 0);
    const take = Math.min(100, Math.max(1, Number(params.take) || 20));
    const where: Prisma.RechargeFeeWhereInput = {};
    const nickname = params.nickname?.trim();
    if (nickname) {
      where.user = { isPlatform: false, nickname: { contains: nickname } };
    }

    if (params.from || params.to) {
      where.createdAt = {};
      if (params.from) {
        const d = new Date(params.from);
        if (!Number.isNaN(d.getTime())) where.createdAt.gte = d;
      }
      if (params.to) {
        const d = new Date(params.to);
        if (!Number.isNaN(d.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(params.to.trim())) d.setHours(23, 59, 59, 999);
          where.createdAt.lte = d;
        }
      }
    }

    const [items, total, sum] = await Promise.all([
      this.prisma.rechargeFee.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          createdAt: true,
          chain: true,
          tokenSymbol: true,
          grossAmount: true,
          feeRate: true,
          feeAmount: true,
          creditedAmount: true,
          rechargeOrderId: true,
          user: { select: { id: true, userNo: true, nickname: true, email: true } },
          rechargeOrder: {
            select: {
              id: true,
              txHash: true,
              status: true,
              amount: true,
              chain: true,
              tokenSymbol: true,
              confirmations: true,
              createdAt: true,
              wallet: { select: { address: true, chain: true } },
            },
          },
        },
      }),
      this.prisma.rechargeFee.count({ where }),
      this.prisma.rechargeFee.aggregate({
        where,
        _sum: { grossAmount: true, feeAmount: true, creditedAmount: true },
      }),
    ]);

    return {
      items: items.map((row) => ({
        ...row,
        grossAmount: String(row.grossAmount),
        feeRate: String(row.feeRate),
        feeAmount: String(row.feeAmount),
        creditedAmount: String(row.creditedAmount),
        rechargeOrder: row.rechargeOrder
          ? { ...row.rechargeOrder, amount: String(row.rechargeOrder.amount) }
          : null,
      })),
      total,
      summary: {
        gross: String(sum._sum.grossAmount ?? 0),
        fee: String(sum._sum.feeAmount ?? 0),
        credited: String(sum._sum.creditedAmount ?? 0),
      },
    };
  }
}
