-- Phase 1C.2 additive schema only. No deadline backfill or policy activation.
-- Rehearse against disposable MySQL before any separately approved deployment.
ALTER TABLE `visits`
  MODIFY `status` ENUM('CREATED','WAITING','IN_PROGRESS','COMPLETED','CANCELLED','SUSPENDED') NOT NULL DEFAULT 'CREATED',
  ADD COLUMN `suspended_at` DATETIME(3) NULL,
  ADD COLUMN `lifecycle_version` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `visit_assignments`
  MODIFY `status` ENUM('WAITING','CHECKED_IN','IN_PROGRESS','COMPLETED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'WAITING',
  ADD COLUMN `check_in_deadline_at` DATETIME(3) NULL,
  ADD COLUMN `expired_at` DATETIME(3) NULL,
  ADD INDEX `visit_assignments_status_check_in_deadline_at_id_idx` (`status`,`check_in_deadline_at`,`id`);

ALTER TABLE `routing_queues`
  ADD COLUMN `version` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `last_attempt_at` DATETIME(3) NULL,
  ADD COLUMN `next_attempt_at` DATETIME(3) NULL,
  ADD INDEX `routing_queues_status_next_attempt_at_visit_step_id_idx` (`status`,`next_attempt_at`,`visit_step_id`);

CREATE TABLE `lifecycle_policy_config` (
  `id` INTEGER NOT NULL,
  `check_in_deadline_seconds` INTEGER NOT NULL DEFAULT 600,
  `policy_enabled` BOOLEAN NOT NULL DEFAULT false,
  `expiration_scheduler_enabled` BOOLEAN NOT NULL DEFAULT false,
  `version` INTEGER NOT NULL DEFAULT 0,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `lifecycle_policy_config`
  (`id`,`check_in_deadline_seconds`,`policy_enabled`,`expiration_scheduler_enabled`,`version`,`updated_at`)
VALUES (1,600,false,false,0,UTC_TIMESTAMP(3));

-- Catalog entries only: no implicit grants, including no ADMIN resume bypass.
INSERT INTO `permissions` (`code`,`name`,`description`,`updated_at`) VALUES
  ('visits.resume.hospital','Resume hospital visits',NULL,UTC_TIMESTAMP(3)),
  ('visits.cancel.hospital','Cancel hospital visits',NULL,UTC_TIMESTAMP(3)),
  ('visits.lifecycle.read.hospital','Read hospital visit lifecycle',NULL,UTC_TIMESTAMP(3)),
  ('lifecycle.config.read','Read lifecycle configuration',NULL,UTC_TIMESTAMP(3)),
  ('lifecycle.config.manage','Manage lifecycle deadline',NULL,UTC_TIMESTAMP(3));
