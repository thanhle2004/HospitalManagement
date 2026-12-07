// Opt-in disposable migration rehearsal. Never reads application DATABASE_URL.
const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const url = process.env.PHASE1C2_DATABASE_URL;
if (!url) throw new Error('Explicit test URL required');
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '33372' ||
    parsed.pathname !== '/hospital_phase1c2_upgrade' || parsed.username !== 'phase1c2_test') {
  throw new Error('Disposable test identity required');
}
const db = new PrismaClient({ datasources: { db: { url } } });
const evidence = path.resolve(__dirname, '../../docs/architecture-upgrade/phase-1c/phase-1c2/verification');
async function main() {
  const [identity] = await db.$queryRawUnsafe('SELECT @@port AS port, @@server_id AS serverId, @@datadir AS dataDir, DATABASE() AS dbName');
  assert.equal(Number(identity.port), 33372);
  assert.equal(Number(identity.serverId), 13202);
  assert.match(identity.dataDir, /[\\/]artifacts[\\/]phase1c2-mysql[\\/]$/);
  assert.equal(identity.dbName, 'hospital_phase1c2_upgrade');
  if (process.argv.includes('--verify')) {
    const before = JSON.parse(fs.readFileSync(path.join(evidence, 'migration-fixtures-before.json')));
    const after = {
      visits: await db.visit.findMany({ select: { id: true, status: true, startedAt: true }, orderBy: { id: 'asc' } }),
      assignments: await db.visitAssignment.findMany({ select: { id: true, status: true, startedAt: true, completedAt: true }, orderBy: { id: 'asc' } }),
      queues: await db.routingQueue.findMany({ select: { visitStepId: true, status: true, retryCount: true, enqueueAt: true, processingAt: true, lastError: true }, orderBy: { visitStepId: 'asc' } }),
      tokenCount: await db.visitToken.count(),
    };
    assert.deepEqual(JSON.parse(JSON.stringify(after)), before);
    const [policy] = await db.$queryRawUnsafe('SELECT * FROM lifecycle_policy_config WHERE id=1');
    assert.equal(policy.check_in_deadline_seconds, 600);
    assert.equal(Number(policy.policy_enabled), 0);
    assert.equal(Number(policy.expiration_scheduler_enabled), 0);
    assert.equal(policy.version, 0);
    const visits = await db.$queryRawUnsafe('SELECT lifecycle_version,suspended_at FROM visits');
    assert(visits.every(v => v.lifecycle_version === 0 && v.suspended_at === null));
    const assignments = await db.$queryRawUnsafe('SELECT check_in_deadline_at,expired_at FROM visit_assignments');
    assert(assignments.every(a => a.check_in_deadline_at === null && a.expired_at === null));
    const queues = await db.$queryRawUnsafe('SELECT version,last_attempt_at,next_attempt_at FROM routing_queues');
    assert(queues.every(q => q.version === 0 && q.last_attempt_at === null && q.next_attempt_at === null));
    const indexes = await db.$queryRawUnsafe("SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND INDEX_NAME IN ('visit_assignments_status_check_in_deadline_at_id_idx','routing_queues_status_next_attempt_at_visit_step_id_idx') ORDER BY INDEX_NAME,SEQ_IN_INDEX");
    assert.equal(indexes.length, 6);
    const grants = await db.$queryRawUnsafe("SELECT COUNT(*) AS count FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE p.code LIKE 'lifecycle.%' OR p.code IN ('visits.resume.hospital','visits.cancel.hospital','visits.lifecycle.read.hospital')");
    assert.equal(Number(grants[0].count), 0);
    fs.writeFileSync(path.join(evidence, 'additive-migration-result.json'), JSON.stringify({ result: 'PASS', retainedCategories: 10, flagsOff: true, noImplicitRoleGrants: true, retainedRowsUnchanged: true, indexes, limits: ['Legacy activation preparation not yet tested', 'Synthetic marker isolation not yet tested', 'Application compatibility not yet tested'] }, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2));
    console.log('PASS: additive migration preserves ten legacy categories, initializes nullable/default fields, indexes and default-off configuration');
    return;
  }
  const tag = randomUUID();
  const type = await db.roomType.create({ data: { name: tag, avgProcessTime: 300 } });
  const room = await db.room.create({ data: { name: tag, roomNumber: tag, roomTypeId: type.id } });
  const patientType = await db.patientType.create({ data: { code: tag, name: tag } });
  const flow = await db.flow.create({ data: { code: tag, name: tag } });
  for (const category of ['validQr','expiredQr','missingQr','checkedIn','inProgress','completed','cancelled','pending','exhausted','unknownHistory']) {
    const patient = await db.patient.create({ data: { phone: randomUUID(), fullName: 'Synthetic migration fixture', patientTypeId: patientType.id } });
    const visit = await db.visit.create({ data: { patientId: patient.id, flowId: flow.id, status: category === 'completed' ? 'COMPLETED' : category === 'cancelled' ? 'CANCELLED' : 'WAITING' } });
    const status = ({ checkedIn: 'CHECKED_IN', inProgress: 'IN_PROGRESS', completed: 'COMPLETED', cancelled: 'CANCELLED', pending: 'READY', exhausted: 'READY', unknownHistory: 'READY' })[category] || 'ASSIGNED';
    const step = await db.visitStep.create({ data: { visitId: visit.id, roomTypeId: type.id, displayOrder: 1, isOptional: false, status } });
    if (['pending','exhausted'].includes(category)) {
      await db.routingQueue.create({ data: { visitStepId: step.id, status: category === 'exhausted' ? 'FAILED' : 'PENDING', retryCount: category === 'exhausted' ? 5 : 0 } });
    } else if (category !== 'unknownHistory') {
      const assignment = await db.visitAssignment.create({ data: { visitStepId: step.id, roomId: room.id, status: status === 'ASSIGNED' ? 'WAITING' : status,
        startedAt: ['inProgress','completed'].includes(category) ? new Date() : null,
        completedAt: category === 'completed' ? new Date() : null } });
      if (category !== 'missingQr') await db.visitToken.create({ data: { visitAssignmentId: assignment.id, token: randomUUID(), expiresAt: new Date(Date.now() + (category === 'expiredQr' ? -60000 : 1800000)) } });
    }
  }
  // Store counts and non-sensitive retained state, never QR contents or credentials.
  const snapshot = {
    visits: await db.visit.findMany({ select: { id: true, status: true, startedAt: true }, orderBy: { id: 'asc' } }),
    assignments: await db.visitAssignment.findMany({ select: { id: true, status: true, startedAt: true, completedAt: true }, orderBy: { id: 'asc' } }),
    queues: await db.routingQueue.findMany({ orderBy: { visitStepId: 'asc' } }),
    tokenCount: await db.visitToken.count(),
  };
  fs.writeFileSync(path.join(evidence, 'migration-fixtures-before.json'), JSON.stringify(snapshot, null, 2));
  console.log('Created ten synthetic legacy categories in identity-verified upgrade database');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
