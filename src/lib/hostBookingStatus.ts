import { isBookingOpen } from "@/lib/bookingRules";

export type HostStatusTone = "answer" | "waiting" | "confirmed" | "paid" | "finished" | "no" | "cancelled" | "closed";

export interface HostStatus {
  label: string;
  tone: HostStatusTone;
}

export interface HostStatusInput {
  status?: string | null;
  departure_date: string;
  response?: string | null;
  approved_at?: string | null;
  paid_at?: string | null;
}

/** One plain status for a booking, as the host sees it. Replaces the two badges (booking status + host answer). */
export function hostBookingStatus(b: HostStatusInput): HostStatus {
  const response = b.response || "available";
  if (response === "accepted" && b.paid_at) return { label: "Paid", tone: "paid" };
  if (b.status === "cancelled") return { label: "Cancelled", tone: "cancelled" };
  if (response === "declined") return { label: "You said no", tone: "no" };
  if (response === "accepted") {
    if (!isBookingOpen(b)) return { label: "Finished", tone: "finished" };
    if (b.approved_at) return { label: "Confirmed", tone: "confirmed" };
    return { label: "Waiting for HEHF to approve", tone: "waiting" };
  }
  if (!isBookingOpen(b)) return { label: "Closed", tone: "closed" };
  return { label: "Needs your answer", tone: "answer" };
}

export const HOST_STATUS_CLASSES: Record<HostStatusTone, string> = {
  answer: "border border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400",
  waiting: "bg-amber-500 text-white",
  confirmed: "bg-green-600 text-white",
  paid: "bg-green-700 text-white",
  finished: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300",
  no: "border border-destructive/50 bg-transparent text-destructive",
  cancelled: "bg-destructive text-destructive-foreground",
  closed: "bg-muted text-muted-foreground",
};

const money = (n: number) => `£${n.toFixed(2)}`;

/** "£29.00 × 3 students × 7 nights + £5.00 area bonus × 7 nights" */
export function earningsBreakdown(p: { rate: number; students: number; nights: number; bonusPerNight?: number }): string {
  const s = `${money(p.rate)} × ${p.students} student${p.students === 1 ? "" : "s"} × ${p.nights} night${p.nights === 1 ? "" : "s"}`;
  if (!p.bonusPerNight) return s;
  return `${s} + ${money(p.bonusPerNight)} area bonus × ${p.nights} night${p.nights === 1 ? "" : "s"}`;
}
