import { Prisma } from '@prisma/client';

type ShareLevel = 'DIRECT' | 'INDIRECT';

/**
 * 把充值实际到账按直推 / 间推比例分成可提佣金。
 * 只发给存在的上级。没有上级、以及比例没分完的部分不再记给平台。不扣来源用户的点卡。
 */
export async function sharePool(
  tx: Prisma.TransactionClient,
  params: {
    fromUserId: string;
    pool: Prisma.Decimal;
    l1Rate: number;
    l2Rate: number;
    profitId?: string | null;
    rechargeFeeId?: string | null;
  },
) {
  const pool = params.pool;
  if (pool.lte(0)) return;

  const me = await tx.user.findUnique({
    where: { id: params.fromUserId },
    select: { parentId: true },
  });
  let up1: string | null = null;
  let up2: string | null = null;
  if (me?.parentId && me.parentId !== params.fromUserId) {
    const p1 = await tx.user.findUnique({
      where: { id: me.parentId },
      select: { id: true, parentId: true },
    });
    if (p1) {
      up1 = p1.id;
      if (p1.parentId && p1.parentId !== params.fromUserId && p1.parentId !== up1) {
        up2 = p1.parentId;
      }
    }
  }

  const l1Rate = Number(params.l1Rate) || 0;
  const l2Rate = Number(params.l2Rate) || 0;

  const round = (v: Prisma.Decimal) => v.toDecimalPlaces(10, Prisma.Decimal.ROUND_HALF_UP);

  type Share = { earnerId: string; level: ShareLevel; rate: number; amount: Prisma.Decimal };
  const shares: Share[] = [];

  if (l1Rate > 0 && up1 && up1 !== params.fromUserId) {
    shares.push({ earnerId: up1, level: 'DIRECT', rate: l1Rate, amount: round(pool.mul(l1Rate)) });
  }
  if (l2Rate > 0 && up2 && up2 !== params.fromUserId && up2 !== up1) {
    shares.push({ earnerId: up2, level: 'INDIRECT', rate: l2Rate, amount: round(pool.mul(l2Rate)) });
  }

  const levelLabel: Record<ShareLevel, string> = {
    DIRECT: '直推',
    INDIRECT: '间推',
  };

  for (const s of shares) {
    if (s.amount.lte(0) || !s.earnerId) continue;
    const rec = await tx.commissionRecord.create({
      data: {
        earnerId: s.earnerId,
        fromUserId: params.fromUserId,
        profitId: params.profitId || null,
        rechargeFeeId: params.rechargeFeeId || null,
        level: s.level,
        rate: s.rate,
        amount: s.amount,
      },
    });
    await creditCommission(tx, s.earnerId, s.amount, rec.id, `佣金分成(${levelLabel[s.level]})`);
  }
}

async function creditCommission(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: Prisma.Decimal,
  refId: string,
  remark: string,
) {
  if (amount.lte(0)) return;
  const card =
    (await tx.pointCard.findUnique({ where: { userId } })) ??
    (await tx.pointCard.create({ data: { userId } }));

  const commissionBalance = new Prisma.Decimal(card.commissionBalance).add(amount);
  let earned = new Prisma.Decimal(card.commissionEarned ?? 0);
  if (earned.lte(0)) {
    const rows = await tx.withdrawRequest.groupBy({
      by: ['status'],
      where: {
        userId,
        status: { in: ['PENDING', 'APPROVED', 'SETTLED', 'RELEASED'] },
      },
      _sum: { amount: true, fee: true },
    });
    const withdrawn = rows.reduce(
      (n, row) => n + Number(row._sum.amount ?? 0) + Number(row._sum.fee ?? 0),
      0,
    );
    earned = new Prisma.Decimal(card.commissionBalance).add(withdrawn);
  }
  await tx.pointCard.update({
    where: { userId },
    data: { commissionBalance, commissionEarned: earned.add(amount) },
  });
  await tx.pointCardTx.create({
    data: {
      userId,
      type: 'COMMISSION',
      amount,
      balanceAfter: commissionBalance,
      refType: 'CommissionRecord',
      refId,
      remark,
    },
  });
}
