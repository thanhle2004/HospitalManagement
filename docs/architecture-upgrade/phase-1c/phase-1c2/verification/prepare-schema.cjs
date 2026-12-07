const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../../..');
const schemaPath = path.join(root, 'Backend/prisma/schema.prisma');
const original = fs.readFileSync(schemaPath, 'utf8');
const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, 'source-before.json')));
if (crypto.createHash('sha256').update(original).digest('hex') !== baseline['Backend/prisma/schema.prisma']) {
  throw new Error('Schema differs from captured baseline; refusing automatic edit');
}
let schema = original;
function replace(from, to) {
  if (!schema.includes(from)) throw new Error(`Missing schema anchor: ${from}`);
  schema = schema.replace(from, to);
}
const nl = original.includes('\r\n') ? '\r\n' : '\n';
replace(`enum VisitStatus {${nl}  CREATED${nl}  WAITING${nl}  IN_PROGRESS${nl}  COMPLETED${nl}  CANCELLED${nl}}`,
  `enum VisitStatus {${nl}  CREATED${nl}  WAITING${nl}  IN_PROGRESS${nl}  COMPLETED${nl}  CANCELLED${nl}  SUSPENDED${nl}}`);
replace(`enum AssignmentStatus {${nl}  WAITING${nl}  CHECKED_IN${nl}  IN_PROGRESS${nl}  COMPLETED${nl}  CANCELLED${nl}}`,
  `enum AssignmentStatus {${nl}  WAITING${nl}  CHECKED_IN${nl}  IN_PROGRESS${nl}  COMPLETED${nl}  CANCELLED${nl}  EXPIRED${nl}}`);
replace('  status VisitStatus @default(CREATED)', ['  status VisitStatus @default(CREATED)',
  '  suspendedAt DateTime? @map("suspended_at") @db.DateTime(3)',
  '  lifecycleVersion Int @default(0) @map("lifecycle_version")'].join(nl));
replace('  status AssignmentStatus @default(WAITING)', ['  status AssignmentStatus @default(WAITING)',
  '  checkInDeadlineAt DateTime? @map("check_in_deadline_at") @db.DateTime(3)',
  '  expiredAt DateTime? @map("expired_at") @db.DateTime(3)'].join(nl));
replace('  @@map("visit_assignments")', `  @@index([status, checkInDeadlineAt, id])${nl}  @@map("visit_assignments")`);
replace('  status RoutingStatus @default(PENDING)', ['  status RoutingStatus @default(PENDING)',
  '  version Int @default(0)',
  '  lastAttemptAt DateTime? @map("last_attempt_at") @db.DateTime(3)',
  '  nextAttemptAt DateTime? @map("next_attempt_at") @db.DateTime(3)'].join(nl));
replace('  @@map("routing_queues")', `  @@index([status, nextAttemptAt, visitStepId])${nl}  @@map("routing_queues")`);
schema += `${nl}model LifecyclePolicyConfig {${nl}` + [
  '  id Int @id',
  '  checkInDeadlineSeconds Int @default(600) @map("check_in_deadline_seconds")',
  '  policyEnabled Boolean @default(false) @map("policy_enabled")',
  '  expirationSchedulerEnabled Boolean @default(false) @map("expiration_scheduler_enabled")',
  '  version Int @default(0)',
  '  updatedAt DateTime @updatedAt @map("updated_at") @db.DateTime(3)',
  '  @@map("lifecycle_policy_config")', '}', '',
].join(nl);
const migration = path.join(root, 'Backend/prisma/migrations/20261201080000_lifecycle_policy');
if (fs.existsSync(migration)) throw new Error('Migration already exists');
fs.mkdirSync(migration);
fs.copyFileSync(path.join(__dirname, 'lifecycle-migration-draft.sql'), path.join(migration, 'migration.sql'));
fs.writeFileSync(schemaPath, schema);
console.log('Prepared approved additive schema and default-off migration');
