import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** 把当前可用佣金整笔划入点卡。冻结中的提现不动，累计佣金不扣。 */
export async function transferCommissionToPoint(prisma: PrismaService, userId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.pointCard.findUnique({ where: { userId } });
    if (!existing) await tx.pointCard.create({ data: { userId } });
    const locked = await tx.$queryRaw<Array<{ balance: unknown; commissionBalance: unknown }>>`
      SELECT balance, commissionBalance FROM point_cards WHERE userId = ${userId} FOR UPDATE
    `;
    const row = locked[0];
    if (!row) throw new BadRequestException('划拨失败，请重试');
    const card = {
      balance: new Prisma.Decimal(row.balance as Prisma.Decimal.Value),
      commissionBalance: new Prisma.Decimal(row.commissionBalance as Prisma.Decimal.Value),
    };
    const amount = card.commissionBalance;
    if (amount.lte(0)) {
      throw new BadRequestException('佣金不足，无法划拨');
    }
    const balanceAfter = new Prisma.Decimal(card.balance).add(amount);
    const updated = await tx.pointCard.updateMany({
      where: { userId, commissionBalance: card.commissionBalance },
      data: {
        balance: balanceAfter,
        commissionBalance: new Prisma.Decimal(0),
      },
    });
    if (updated.count !== 1) {
      throw new BadRequestException('划拨失败，请重试');
    }
    await tx.pointCardTx.create({
      data: {
        userId,
        type: 'COMMISSION_TRANSFER',
        amount,
        balanceAfter,
        remark: '佣金划拨到点卡',
      },
    });
    return {
      ok: true as const,
      amount: amount.toString(),
      balance: balanceAfter.toString(),
      commissionBalance: '0',
    };
  });
}
