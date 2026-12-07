import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export class LifecycleContention extends Error {}

export interface LifecycleLocks {
  runs?: string[];
  visits?: string[];
  rooms?: number[];
  users?: string[];
  devices?: string[];
  duties?: number[];
  runtimes?: number[];
  steps?: number[];
  assignments?: number[];
  tokens?: string[];
  queueAssignments?: number[];
}

/** Fixed identifiers only; every value is bound. Parent ownership is mandatory. */
export async function lockLifecycle(tx: Prisma.TransactionClient, locks: LifecycleLocks): Promise<void> {
  const groups: [keyof LifecycleLocks, string, string][] = [
    ['runs', 'simulation_runs', 'id'],
    ['visits', 'visits', 'id'], ['rooms', 'rooms', 'id'], ['users', 'users', 'id'],
    ['devices', 'devices', 'id'], ['duties', 'doctor_assignments', 'id'],
    ['runtimes', 'room_runtimes', 'room_id'], ['steps', 'visit_steps', 'id'],
    ['assignments', 'visit_assignments', 'id'], ['tokens', 'visit_tokens', 'id'],
    ['queueAssignments', 'room_queue_entries', 'visit_assignment_id'],
  ];
  for (const [key, table, column] of groups) {
    const ids = [...new Set<string | number>(locks[key] ?? [])].sort((a,b) =>
      typeof a === 'number' && typeof b === 'number' ? a-b : String(a).localeCompare(String(b), 'en'));
    for (const id of ids) {
      await tx.$queryRaw(Prisma.sql`SELECT ${Prisma.raw(column)} FROM ${Prisma.raw(table)} WHERE ${Prisma.raw(column)} = ${id} FOR UPDATE`);
    }
  }
}

/** P2002 is transient only for existing queue integrity keys, never arbitrary data. */
export function isLifecycleContention(error: unknown): boolean {
  if (error instanceof LifecycleContention) return true;
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === 'P2034') return true;
  if (error.code === 'P2010') return ['1205','1213'].includes(String(error.meta?.code));
  if (error.code !== 'P2002') return false;
  const target = String(error.meta?.target ?? '');
  return /room_queue_entries.*(room_id_position|visit_assignment_id)/i.test(target) ||
    (error.meta?.modelName === 'RoomQueueEntry' && /roomId.*position|visitAssignmentId|room_id.*position|visit_assignment_id/.test(target));
}

export async function retryLifecycle<T>(work: () => Promise<T>, exhausted?: () => Error): Promise<T> {
  for (let attempt=0;attempt<3;attempt++) {
    try { return await work(); }
    catch (error) {
      if (!isLifecycleContention(error)) throw error;
      new Logger('LifecycleTransaction').warn(`Database contention; attempt ${attempt+1}/3`);
      if (attempt===2) throw exhausted?.() ?? new ServiceUnavailableException('Lifecycle đang bận, vui lòng thử lại');
      await new Promise(resolve=>setTimeout(resolve,10*(attempt+1)));
    }
  }
  throw new Error('Unreachable retry state');
}

export async function notifyLifecycle(operation: string, work: () => unknown | Promise<unknown>): Promise<void> {
  try { await work(); }
  catch { new Logger('LifecycleNotification').warn(`${operation} failed after commit`); }
}
