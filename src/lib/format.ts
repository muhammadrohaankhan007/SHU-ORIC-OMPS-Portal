export function formatPstDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatPstDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "—";
  return (
    new Intl.DateTimeFormat("en-PK", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d) + " PKT"
  );
}

export function formatPkr(amount: number | string | null | undefined): string {
  const num = typeof amount === "string" ? parseFloat(amount) : (amount ?? 0);
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);
}

export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  assigned: "Assigned",
  accepted: "Accepted",
  in_progress: "In Progress",
  awaiting_information: "Awaiting Information",
  awaiting_external_response: "Awaiting External Response",
  blocked: "Blocked",
  submitted_for_review: "Submitted for Review",
  revision_required: "Revision Required",
  approved: "Approved",
  completed: "Completed",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 border-slate-200",
  assigned: "bg-blue-50 text-blue-700 border-blue-200",
  accepted: "bg-sky-50 text-sky-700 border-sky-200",
  in_progress: "bg-teal-50 text-teal-800 border-teal-200",
  awaiting_information: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_external_response: "bg-orange-50 text-orange-800 border-orange-200",
  blocked: "bg-rose-50 text-rose-800 border-rose-200",
  submitted_for_review: "bg-indigo-50 text-indigo-800 border-indigo-200",
  revision_required: "bg-yellow-50 text-yellow-800 border-yellow-300",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  completed: "bg-green-100 text-green-900 border-green-300",
  overdue: "bg-red-100 text-red-800 border-red-300",
  cancelled: "bg-gray-100 text-gray-500 border-gray-200",
};
