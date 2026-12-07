import { Prisma } from '@prisma/client';

/** Sample separately after the command has acquired every required row lock. */
export async function lifecycleNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [row] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT UTC_TIMESTAMP(3) AS now`;
  if (!(row?.now instanceof Date) || !Number.isFinite(row.now.getTime())) {
    throw new Error('Primary database UTC clock unavailable');
  }
  return row.now;
}
