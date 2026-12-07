/** Separate clean thesis seed. Default invocation is an offline preview.
 * Run --apply only AFTER owner-authorized reset/migrations on the verified target.
 * No patients, Visits, QR tokens, queues or lifecycle activation are created.
 */
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient, UserRole, DeviceType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import 'dotenv/config';

const types = [
  { name: 'Tiếp nhận & Đo sinh hiệu', seconds: 480, rooms: ['TN01', 'TN02'] },
  { name: 'Khám Nội', seconds: 900, rooms: ['P101', 'P102'] },
  { name: 'Xét nghiệm', seconds: 1500, rooms: ['CLS301', 'CLS302'] },
  { name: 'Chẩn đoán hình ảnh', seconds: 1200, rooms: ['CLS304', 'CLS305'] },
  { name: 'Tư vấn kết luận', seconds: 600, rooms: ['P401', 'P402'] },
];
const packages = [
  { code: 'DEMO_SEQUENTIAL', name: 'Khám tuần tự', types: [0, 1, 2, 3, 4], edges: [[1, 0], [2, 1], [3, 2], [4, 3]] },
  { code: 'GENERAL_CHECKUP', name: 'Khám độc lập', types: [0, 1, 2, 3, 4], edges: [] },
  { code: 'DEMO_PARTIAL', name: 'Khám phụ thuộc một phần', types: [0, 1, 2, 3, 4], edges: [[1, 0], [2, 0], [3, 0], [4, 1], [4, 2], [4, 3]] },
  { code: 'DIABETES_SCREENING', name: 'Sinh hiệu → xét nghiệm → khám Nội', types: [0, 2, 1], edges: [[1, 0], [2, 1]] },
  { code: 'DEMO_TWO_STEP', name: 'Khám Nội → tư vấn', types: [1, 4], edges: [[1, 0]] },
];
const preview = { roomTypes: types, packages, accounts: { admin: 'admin@hospital.local', nurse: 'nurse.demo@hospital.local', doctors: types.flatMap(t => t.rooms.map(r => `doctor.${r.toLowerCase()}@hospital.local`)) }, activeScanners: types.flatMap(t => t.rooms.map(r => `QR-${r}`)), patients: 0, visits: 0, lifecycle: 'OFF; separate approval required' };

async function main() {
  if (!process.argv.includes('--apply')) { console.log(JSON.stringify(preview, null, 2)); return; }
  const url = new URL(process.env.DATABASE_URL ?? '');
  const expectedUuid = process.env.DEMO_EXPECTED_SERVER_UUID;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/hospital_management' || !expectedUuid) throw new Error('Explicit verified local application target required');
  const out = resolve(__dirname, '../../artifacts/phase3-preparation');
  const backup = JSON.parse(readFileSync(resolve(out, 'backup-manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
  if (backup.identity.database !== 'hospital_management' || backup.identity.serverUuid !== expectedUuid || createHash('sha256').update(readFileSync(backup.path)).digest('hex').toUpperCase() !== backup.sha256) throw new Error('Verified pre-reset backup required');
  const accountPath = resolve(out, 'private-demo-accounts.json');
  const prisma = new PrismaClient();
  const credentials: { kind: string; login: string; secret: string; room?: string }[] = [];
  try {
    const identity = await prisma.$queryRaw<{ db: string; uuid: string; port: number }[]>`SELECT DATABASE() db, @@server_uuid uuid, @@port port`;
    if (identity[0]?.uuid !== expectedUuid || identity[0].db !== backup.identity.database || Number(identity[0].port) !== backup.identity.port) throw new Error('Server identity mismatch');
    await prisma.$transaction(async tx => {
      for (const count of await Promise.all([tx.user.count(), tx.patient.count(), tx.visit.count(), tx.room.count(), tx.flow.count(), tx.device.count(), tx.simulationRun.count(), tx.visitAssignment.count(), tx.visitToken.count(), tx.roomQueueEntry.count()])) if (count !== 0) throw new Error('Clean migrated database required; seed will not overwrite existing data');
      const policy = await tx.lifecyclePolicyConfig.findUniqueOrThrow({ where: { id: 1 } });
      if (policy.policyEnabled || policy.expirationSchedulerEnabled || policy.checkInDeadlineSeconds !== 600) throw new Error('Default OFF lifecycle policy and 600-second deadline required');
      const roles = await tx.role.findMany();
      const user = async (email: string, role: UserRole, name: string) => {
        const secret = randomBytes(18).toString('base64url');
        credentials.push({ kind: role, login: email, secret });
        const record = await tx.user.create({ data: { email, role, passwordHash: await bcrypt.hash(secret, 10), profile: { create: { fullName: name } } } });
        const effectiveRole = roles.find(r => r.code === role);
        if (!effectiveRole) throw new Error(`Missing migrated role ${role}`);
        await tx.userRoleAssignment.create({ data: { userId: record.id, roleId: effectiveRole.id } });
        return record;
      };
      await user('admin@hospital.local', UserRole.ADMIN, 'Demo Administrator');
      const nurse = await user('nurse.demo@hospital.local', UserRole.NURSE, 'Demo Nurse');
      // Dedicated nurse role; never broaden the system NURSE role.
      const nurseRole = await tx.role.create({ data: { code: 'DEMO_LIFECYCLE_NURSE', name: 'Demo lifecycle nurse' } });
      const grant = async (roleId: number, codes: string[]) => {
        for (const code of codes) {
          const permission = await tx.permission.findUniqueOrThrow({ where: { code } });
          await tx.rolePermission.upsert({ where: { roleId_permissionId: { roleId, permissionId: permission.id } }, create: { roleId, permissionId: permission.id }, update: {} });
        }
      };
      await grant(nurseRole.id, ['visits.lifecycle.read.hospital', 'visits.resume.hospital', 'visits.cancel.hospital']);
      await tx.userRoleAssignment.create({ data: { userId: nurse.id, roleId: nurseRole.id } });
      await grant(roles.find(r => r.code === 'ADMIN')!.id, ['lifecycle.config.read', 'lifecycle.config.manage']);
      await tx.patientType.create({ data: { code: 'STANDARD', name: 'Bệnh nhân thường' } });
      const roomTypes = [];
      for (const [index, type] of types.entries()) {
        const roomType = await tx.roomType.create({ data: { name: type.name, avgProcessTime: type.seconds } });
        roomTypes.push(roomType);
        for (const [offset, number] of type.rooms.entries()) {
          const room = await tx.room.create({ data: { roomNumber: number, name: `${type.name} ${offset + 1}`, sortOrder: index * 2 + offset + 1, roomTypeId: roomType.id, runtime: { create: {} } } });
          const doctor = await user(`doctor.${number.toLowerCase()}@hospital.local`, UserRole.DOCTOR, `Bác sĩ phòng ${number}`);
          const at = new Date();
          await tx.doctorAssignment.create({ data: { doctorId: doctor.id, roomId: room.id, startTime: at, roomConfirmedAt: at, endTime: null } });
          const secret = randomBytes(24).toString('base64url');
          const code = `QR-${number}`;
          credentials.push({ kind: 'SCANNER', login: code, secret, room: number });
          await tx.device.create({ data: { code, name: `Scanner ${number}`, roomId: room.id, type: DeviceType.QR_SCANNER, secretKeyHash: await bcrypt.hash(secret, 10) } });
        }
      }
      for (const fixture of packages) {
        const flow = await tx.flow.create({ data: { code: fixture.code, name: fixture.name } });
        const steps = [];
        for (const [index, type] of fixture.types.entries()) steps.push(await tx.flowStep.create({ data: { flowId: flow.id, code: `STEP_${index + 1}`, roomTypeId: roomTypes[type].id, displayOrder: index + 1 } }));
        for (const [step, prerequisite] of fixture.edges) await tx.flowDependency.create({ data: { stepId: steps[step].id, requiredStepId: steps[prerequisite].id } });
      }
      // Save credentials before commit; filesystem failure rolls back the seed.
      mkdirSync(out, { recursive: true });
      writeFileSync(accountPath, JSON.stringify({ identity: { ...identity[0], port: Number(identity[0].port) }, generatedAt: new Date().toISOString(), credentials }, null, 2), { flag: 'wx', mode: 0o600 });
    }, { timeout: 120_000 });
    console.log(JSON.stringify({ seeded: true, users: 12, roomTypes: 5, rooms: 10, devices: 10, packages: 5, patients: 0, visits: 0, credentialFile: accountPath, lifecycleEnabled: false }));
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error('Demo seed failed. Inspect the local cause securely; do not retry by bypassing target, backup or emptiness checks.'); process.exitCode = 1; });
