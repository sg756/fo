import { Prisma } from '@prisma/client';
import { sharePool } from '../admin/share-pool';

const SETTING_ID = 'default';

/** 充值金额按比例扣手续费。手续费不超过充值金额，实际到账不为负。 */
export function splitRechargeAmount(gross: Prisma.Decimal, feeRate: Prisma.Decimal) {
  const rate = Prisma.Decimal.min(
    new Prisma.Decimal(1),
    Prisma.Decimal.max(new Prisma.Decimal(0), feeRate),
  );
  let fee = gross.mul(rate).toDecimalPlaces(10, Prisma.Decimal.ROUND_HALF_UP);
  if (fee.gt(gross)) fee = gross;
  if (fee.lt(0)) fee = new Prisma.Decimal(0);
  return { feeRate: rate, feeAmount: fee, creditedAmount: gross.sub(fee) };
}

/**
 * 充值单已抢到入账权之后调用：扣手续费、点卡加实际到账、记手续费、按实际到账分润。
 * 同一充值单已有手续费记录时不再加点、不再分润。
 */
export async function applyRechargeCredit(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    userId: string;
    amount: Prisma.Decimal | number | string;
    tokenSymbol: string;
    chain: string;
  },
  remark: string,
) {
  const existing = await tx.rechargeFee.findUnique({ where: { rechargeOrderId: order.id } });
  if (existing) {
    return {
      feeRate: existing.feeRate,
      feeAmount: existing.feeAmount,
      creditedAmount: existing.creditedAmount,
      pointTxId: existing.pointTxId,
      feeId: existing.id,
    };
  }

  let setting = await tx.depositFeeSetting.findUnique({ where: { id: SETTING_ID } });
  if (!setting) {
    setting = await tx.depositFeeSetting.create({ data: { id: SETTING_ID, feeRate: 0 } });
  }

  let rule = await tx.commissionRule.findFirst({ where: { active: true } });
  if (!rule) {
    rule = await tx.commissionRule.create({
      data: {
        name: 'default',
        extractRate: 0.1,
        l1Rate: 0.25,
        l2Rate: 0.5,
        platformRate: 0,
        active: true,
      },
    });
  }

  const gross = new Prisma.Decimal(order.amount);
  const split = splitRechargeAmount(gross, new Prisma.Decimal(setting.feeRate));

  let pointTxId: string | null = null;
  if (split.creditedAmount.gt(0)) {
    const card =
      (await tx.pointCard.findUnique({ where: { userId: order.userId } })) ??
      (await tx.pointCard.create({ data: { userId: order.userId } }));
    const balanceAfter = new Prisma.Decimal(card.balance).add(split.creditedAmount);
    await tx.pointCard.update({
      where: { userId: order.userId },
      data: { balance: balanceAfter },
    });
    const ptx = await tx.pointCardTx.create({
      data: {
        userId: order.userId,
        type: 'RECHARGE',
        amount: split.creditedAmount,
        balanceAfter,
        refType: 'RechargeOrder',
        refId: order.id,
        remark,
      },
    });
    pointTxId = ptx.id;
  }

  const fee = await tx.rechargeFee.create({
    data: {
      rechargeOrderId: order.id,
      userId: order.userId,
      chain: order.chain,
      tokenSymbol: order.tokenSymbol,
      grossAmount: gross,
      feeRate: split.feeRate,
      feeAmount: split.feeAmount,
      creditedAmount: split.creditedAmount,
      pointTxId,
    },
  });

  if (split.creditedAmount.gt(0)) {
    await sharePool(tx, {
      fromUserId: order.userId,
      pool: split.creditedAmount,
      l1Rate: Number(rule.l1Rate) || 0,
      l2Rate: Number(rule.l2Rate) || 0,
      rechargeFeeId: fee.id,
    });
  }

  return {
    feeRate: split.feeRate,
    feeAmount: split.feeAmount,
    creditedAmount: split.creditedAmount,
    pointTxId,
    feeId: fee.id,
  };
}
