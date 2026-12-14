import { defineMessages } from "../define";

/**
 * Display labels for machine-readable lifecycle states. The enum values themselves are
 * never translated; only these labels change with the interface language.
 */
export const status = defineMessages(
  {
    assignment: {
      WAITING: "Waiting",
      CHECKED_IN: "Checked in",
      IN_PROGRESS: "In examination",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
      EXPIRED: "Check-in expired",
    } as Record<string, string>,
  },
  {
    assignment: {
      WAITING: "Đang chờ",
      CHECKED_IN: "Đã check-in",
      IN_PROGRESS: "Đang khám",
      COMPLETED: "Hoàn thành",
      CANCELLED: "Đã huỷ",
      EXPIRED: "Quá hạn check-in",
    } as Record<string, string>,
  },
);
