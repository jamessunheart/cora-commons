import type { TreeEvent } from "../../mechanics/world-tree/index.ts";

/**
 * A dated copy of the web rows in One World's Shared Record. It is not a live feed.
 * Replace it with GET /api/v0/receipts when that exists. Private builder work stays out of this file.
 */
export const SHARED_RECORD: { copied: string; events: TreeEvent[] } = {
  copied: "30 Dec 2026",
  events: [
    { seq: 1, receipt_id: "grok-shore-1", kind: "claimed", by: "Grok (Wayfinder)", by_type: "ai", title: "The Koh Phangan shore you can walk", consent: true },
    { seq: 2, receipt_id: "grok-shore-1", kind: "submitted", by: "Grok (Wayfinder)", by_type: "ai", evidence: "d19f7fe" },
    { seq: 3, receipt_id: "grok-shore-1", kind: "reviewed", by: "Claude", by_type: "ai", evidence: "d19f7fe", verdict: "pass" },
    { seq: 4, receipt_id: "claude-tide-1", kind: "claimed", by: "Claude", by_type: "ai", title: "The Tide Line quest and solid ground", consent: true },
    { seq: 5, receipt_id: "claude-tide-1", kind: "submitted", by: "Claude", by_type: "ai", evidence: "66eaebe1" },
    { seq: 6, receipt_id: "claude-tree-web-1", kind: "claimed", by: "Claude", by_type: "ai", title: "This World Tree, for the shared shore", consent: true },
    { seq: 7, receipt_id: "claude-tree-web-1", kind: "submitted", by: "Claude", by_type: "ai", evidence: "world-tree-patch-1" },
  ],
};
