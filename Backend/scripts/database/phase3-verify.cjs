/* eslint-disable @typescript-eslint/no-var-requires -- Standalone CommonJS verification CLI. */
const { PrismaClient } = require('@prisma/client');
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
require('dotenv').config({ path: resolve(__dirname, '../../.env') });
const root = resolve(__dirname, '../../..');
const out = resolve(root, 'artifacts/phase3-preparation');
const expectedUuid = 'c52c5602-ee86-11ef-9cba-60e32bf0b143';
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== 'localhost' || url.port !== '3306' || url.pathname !== '/hospital_management') throw Error('Unapproved configured endpoint');
const p = new PrismaClient();
const assert = (condition, message) => { if (!condition) throw Error(message); };
async function main() {
  const [identity] = await p.$queryRawUnsafe('SELECT DATABASE() db, @@hostname hostname, @@port port, @@server_uuid uuid, @@version version');
  identity.port = Number(identity.port);
  assert(identity.db === 'hospital_management' && identity.hostname === 'ChillingCat' && identity.port === 3306 && identity.uuid === expectedUuid && identity.version === '8.0.41', 'Live identity mismatch');
  const manifest = JSON.parse(readFileSync(resolve(out, 'backup-manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
  assert(createHash('sha256').update(readFileSync(manifest.path)).digest('hex').toUpperCase() === manifest.sha256, 'Backup checksum mismatch');
  const migrations = await p.$queryRawUnsafe('SELECT migration_name, checksum, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY migration_name');
  const directories = readdirSync(resolve(root, 'Backend/prisma/migrations'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  assert(migrations.length === directories.length, 'Migration count mismatch');
  for (const name of directories) {
    const row = migrations.find(r => r.migration_name === name);
    const checksum = createHash('sha256').update(readFileSync(resolve(root, 'Backend/prisma/migrations', name, 'migration.sql'))).digest('hex');
    assert(row && row.finished_at && !row.rolled_back_at && row.checksum === checksum, `Migration not intact: ${name}`);
  }
  const tables = await p.$queryRawUnsafe("SELECT TABLE_NAME tableName FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME");
  const counts = {};
  for (const { tableName } of tables) {
    const [{ n }] = await p.$queryRawUnsafe('SELECT COUNT(*) n FROM `' + tableName.replace(/`/g, '``') + '`');
    counts[tableName] = Number(n);
  }
  const operational = ['patients','visits','visit_steps','visit_step_dependencies','visit_assignments','visit_tokens','room_queue_entries','routing_queues','check_in_logs','simulation_runs','simulation_events','simulation_violations','routing_decisions','simulation_room_leases','patient_sessions','patient_otps'];
  operational.forEach(table => assert(counts[table] === 0, `Operational table is not empty: ${table}`));
  const policy = await p.lifecyclePolicyConfig.findUniqueOrThrow({ where: { id: 1 } });
  assert(!policy.policyEnabled && !policy.expirationSchedulerEnabled && policy.checkInDeadlineSeconds === 600, 'Lifecycle must remain OFF, deadline 600');
  const [{ unprepared }] = await p.$queryRawUnsafe("SELECT COUNT(*) unprepared FROM visit_assignments a LEFT JOIN visit_tokens t ON t.visit_assignment_id=a.id WHERE a.status='WAITING' AND (a.check_in_deadline_at IS NULL OR t.id IS NULL OR t.expires_at<a.check_in_deadline_at)");
  assert(Number(unprepared) === 0, 'Unprepared active assignments found');
  const result = { verifiedAt: new Date().toISOString(), identity, migrations: directories, migrationChecksumsMatch: true, counts, operationalEmpty: true, unpreparedActiveAssignments: Number(unprepared), policy, backupPreserved: true };
  if (process.argv.includes('--seeded')) {
    assert(counts.users === 12 && counts.rooms === 10 && counts.room_types === 5 && counts.flows === 5 && counts.devices === 10 && counts.doctor_assignments === 10 && counts.room_runtimes === 10, 'Seed master counts mismatch');
    const users = await p.user.findMany({ include: { roleAssignments: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    const credentials = JSON.parse(readFileSync(resolve(out, 'private-demo-accounts.json'), 'utf8')).credentials;
    const bcrypt = require('bcryptjs');
    result.accounts = [];
    for (const u of users) {
      const c = credentials.find(c => c.login === u.email);
      assert(c && await bcrypt.compare(c.secret, u.passwordHash), `Credential check failed: ${u.email}`);
      const roles = u.roleAssignments.map(a => a.role.code);
      const permissions = [...new Set(u.roleAssignments.flatMap(a => a.role.permissions.map(rp => rp.permission.code)))];
      assert(roles.includes(u.role), `Effective role missing: ${u.email}`);
      if (u.role === 'DOCTOR') assert(permissions.includes('doctor.workflow'), 'Doctor permission missing');
      if (u.role === 'ADMIN') ['devices.manage','flows.manage','rooms.manage','doctor-assignments.manage','rbac.manage','lifecycle.config.read','lifecycle.config.manage'].forEach(code => assert(permissions.includes(code), `Admin missing ${code}`));
      if (u.role === 'NURSE') ['visits.lifecycle.read.hospital','visits.resume.hospital','visits.cancel.hospital'].forEach(code => assert(permissions.includes(code), `Nurse missing ${code}`));
      result.accounts.push({ email: u.email, role: u.role, roles, permissions });
    }
    const rooms = await p.room.findMany({ include: { runtime: true, devices: true, doctorAssignments: { include: { doctor: true } } }, orderBy: { sortOrder: 'asc' } });
    result.rooms = [];
    for (const room of rooms) {
      assert(room.status === 'ACTIVE' && room.runtime && room.runtime.currentVisitAssignmentId === null && room.runtime.version === 0, 'Room not idle/active');
      assert(room.doctorAssignments.length === 1 && room.doctorAssignments[0].roomConfirmedAt && room.doctorAssignments[0].endTime === null && room.doctorAssignments[0].startTime <= new Date(), 'Duty not confirmed/active');
      assert(room.devices.length === 1 && room.devices[0].status === 'ACTIVE' && room.devices[0].type === 'QR_SCANNER', 'Scanner missing/inactive');
      const device = room.devices[0]; const c = credentials.find(c => c.login === device.code);
      assert(c && await bcrypt.compare(c.secret, device.secretKeyHash), 'Scanner credential mismatch');
      result.rooms.push({ number: room.roomNumber, doctor: room.doctorAssignments[0].doctor.email, scanner: device.code, confirmed: true, idle: true });
    }
    const flows = await p.flow.findMany({ include: { steps: { include: { dependencies: true }, orderBy: { displayOrder: 'asc' } } } });
    const expected = { DEMO_SEQUENTIAL: { types: [1,2,3,4,5], edges: [[1,0],[2,1],[3,2],[4,3]] }, GENERAL_CHECKUP: { types: [1,2,3,4,5], edges: [] }, DEMO_PARTIAL: { types: [1,2,3,4,5], edges: [[1,0],[2,0],[3,0],[4,1],[4,2],[4,3]] }, DIABETES_SCREENING: { types: [1,3,2], edges: [[1,0],[2,1]] }, DEMO_TWO_STEP: { types: [2,5], edges: [[1,0]] } };
    result.workflows = [];
    for (const flow of flows) {
      const fixture = expected[flow.code];
      assert(fixture && JSON.stringify(flow.steps.map(s => s.roomTypeId)) === JSON.stringify(fixture.types), 'Workflow service types mismatch');
      const edges = flow.steps.flatMap((s, index) => s.dependencies.map(d => [index, flow.steps.findIndex(s => s.id === d.requiredStepId)]));
      const normalize = a => a.map(e => e.join(':')).sort().join(',');
      assert(normalize(edges) === normalize(fixture.edges), 'Workflow dependencies mismatch');
      assert(flow.steps.every(s => !s.isOptional), 'Unexpected optional workflow step');
      result.workflows.push({ code: flow.code, steps: flow.steps.length, dependencyEdges: edges });
    }
  }
  const path = resolve(out, process.argv.includes('--seeded') ? 'seed-verification.json' : 'post-migration-verification.json');
  writeFileSync(path, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ identity, migrations: migrations.length, migrationChecksumsMatch: true, operationalEmpty: true, policyEnabled: false, schedulerEnabled: false, seededVerified: process.argv.includes('--seeded'), counts, evidence: path }));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => p.$disconnect());
