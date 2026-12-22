import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CheckCircle2, Download, RefreshCw, RotateCcw, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { hostPayFor, rateForBooking, toCsv, type LocationBonusRow } from "@/lib/hostPay";
import { localToday } from "@/lib/locationFilter";

type Show = "to_pay" | "unpaid" | "paid" | "all";

interface PayRow {
  id: string;
  hostId: string;
  hostName: string;
  hostEmail: string;
  hostPhone: string;
  reference: string;
  location: string;
  arrival: string;
  departure: string;
  nights: number;
  students: number;
  rate: number;
  bonusPerNight: number;
  amount: number; // paid amount once paid, otherwise worked out now
  finished: boolean;
  paidAt: string | null;
}

const PAGE = 1000;

/** Load every row, a page at a time (Supabase stops at 1,000 per request). */
async function loadAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>) {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return all;
}

const money = (n: number) => `£${n.toFixed(2)}`;
const showDate = (d: string) => format(parseISO(d), "d MMM yyyy");

const HostPayments = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<PayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState<Show>("to_pay");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const today = localToday();
      const [assignments, hosts, bonuses] = await Promise.all([
        loadAll<any>((from, to) =>
          supabase
            .from("booking_hosts")
            .select(
              `id, host_id, students_assigned, approved_at, paid_at, paid_amount, locked_rate, locked_bonus_per_night,
               bookings!inner(booking_reference, location, arrival_date, departure_date, number_of_nights, status, bed_type)`,
            )
            .eq("response", "accepted")
            .not("approved_at", "is", null)
            .neq("bookings.status", "cancelled")
            .order("id")
            .range(from, to),
        ),
        loadAll<any>((from, to) =>
          supabase
            .from("profiles")
            .select("user_id, full_name, email, phone, rate_per_student_per_night, single_bed_capacity, shared_bed_capacity")
            .eq("role", "host")
            .order("user_id")
            .range(from, to),
        ),
        loadAll<LocationBonusRow & { host_id: string }>((from, to) =>
          supabase.from("host_location_bonuses").select("host_id, location, bonus_per_night").order("id").range(from, to),
        ),
      ]);

      const hostMap = new Map<string, any>(hosts.map((h) => [h.user_id, h]));
      const bonusMap = new Map<string, LocationBonusRow[]>();
      bonuses.forEach((b) => {
        const list = bonusMap.get(b.host_id) || [];
        list.push(b);
        bonusMap.set(b.host_id, list);
      });

      const built: PayRow[] = assignments.map((a) => {
        const host = hostMap.get(a.host_id) || {};
        const booking = a.bookings;
        const capacity = booking.bed_type === "shared_beds" ? host.shared_bed_capacity : host.single_bed_capacity;
        const students = a.students_assigned || capacity || 0;
        // The rate saved when the host said yes, else today's rate
        const { rate, bonusPerNight } = rateForBooking(
          a,
          Number(host.rate_per_student_per_night) || 0,
          bonusMap.get(a.host_id) || [],
          booking.location,
        );
        const pay = hostPayFor({
          ratePerStudentPerNight: rate,
          students,
          booking,
          bonuses: [{ location: booking.location, bonus_per_night: bonusPerNight }],
        });
        return {
          id: a.id,
          hostId: a.host_id,
          hostName: host.full_name || "Unknown host",
          hostEmail: host.email || "",
          hostPhone: host.phone || "",
          reference: booking.booking_reference,
          location: booking.location,
          arrival: booking.arrival_date,
          departure: booking.departure_date,
          nights: pay.nights,
          students,
          rate,
          bonusPerNight: pay.bonusPerNight,
          amount: a.paid_at && a.paid_amount != null ? Number(a.paid_amount) : pay.total,
          finished: booking.departure_date.slice(0, 10) <= today,
          paidAt: a.paid_at,
        };
      });
      built.sort((x, y) => x.departure.localeCompare(y.departure) || x.hostName.localeCompare(y.hostName));
      setRows(built);
      setSelected(new Set());
    } catch (error: any) {
      toast({ variant: "destructive", title: "Couldn't load payments", description: error.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const totals = useMemo(() => {
    let toPay = 0;
    let comingUp = 0;
    let paid = 0;
    rows.forEach((r) => {
      if (r.paidAt) paid += r.amount;
      else if (r.finished) toPay += r.amount;
      else comingUp += r.amount;
    });
    return { toPay, comingUp, paid };
  }, [rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (show === "to_pay" && (r.paidAt || !r.finished)) return false;
      if (show === "unpaid" && r.paidAt) return false;
      if (show === "paid" && !r.paidAt) return false;
      if (!q) return true;
      return (
        r.hostName.toLowerCase().includes(q) ||
        r.reference.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
      );
    });
  }, [rows, show, search]);

  const unpaidShown = shown.filter((r) => !r.paidAt);
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const selectedTotal = selectedRows.reduce((sum, r) => sum + r.amount, 0);
  const allUnpaidSelected = unpaidShown.length > 0 && unpaidShown.every((r) => selected.has(r.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected(allUnpaidSelected ? new Set() : new Set(unpaidShown.map((r) => r.id)));

  const markPaid = async (ids: string[]) => {
    if (!user) return;
    setSaving(true);
    const paidAt = new Date().toISOString();
    const byId = new Map(rows.map((r) => [r.id, r]));
    const results = await Promise.all(
      ids.map((id) =>
        supabase
          .from("booking_hosts")
          .update({ paid_at: paidAt, paid_by: user.id, paid_amount: byId.get(id)?.amount ?? null })
          .eq("id", id),
      ),
    );
    setSaving(false);
    setConfirmIds(null);
    const failed = results.filter((r) => r.error);
    if (failed.length > 0) {
      toast({
        variant: "destructive",
        title: `${failed.length} couldn't be marked as paid`,
        description: failed[0].error?.message,
      });
    } else {
      toast({ title: `Marked ${ids.length} as paid`, description: "The host can see this in their dashboard." });
    }
    load();
  };

  const undoPaid = async (id: string) => {
    const { error } = await supabase
      .from("booking_hosts")
      .update({ paid_at: null, paid_by: null, paid_amount: null })
      .eq("id", id);
    if (error) {
      toast({ variant: "destructive", title: "Couldn't undo", description: error.message });
      return;
    }
    toast({ title: "Marked as not paid" });
    load();
  };

  const download = (csv: string, name: string) => {
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadRows = () => {
    const csv = toCsv([
      ["Host", "Email", "Phone", "Booking", "Location", "Arrival", "Departure", "Nights", "Students", "Rate per student per night", "Location bonus per night", "Amount", "Status", "Paid on"],
      ...shown.map((r) => [
        r.hostName, r.hostEmail, r.hostPhone, r.reference, r.location, r.arrival, r.departure,
        r.nights, r.students, r.rate.toFixed(2), r.bonusPerNight.toFixed(2), r.amount.toFixed(2),
        r.paidAt ? "Paid" : r.finished ? "To pay" : "Stay not finished",
        r.paidAt ? r.paidAt.slice(0, 10) : "",
      ]),
    ]);
    download(csv, `host-payments-${localToday()}.csv`);
  };

  const downloadPerHost = () => {
    const perHost = new Map<string, { name: string; email: string; phone: string; bookings: number; amount: number }>();
    shown.forEach((r) => {
      const h = perHost.get(r.hostId) || { name: r.hostName, email: r.hostEmail, phone: r.hostPhone, bookings: 0, amount: 0 };
      h.bookings += 1;
      h.amount += r.amount;
      perHost.set(r.hostId, h);
    });
    const list = [...perHost.values()].sort((a, b) => a.name.localeCompare(b.name));
    const csv = toCsv([
      ["Host", "Email", "Phone", "Bookings", "Total"],
      ...list.map((h) => [h.name, h.email, h.phone, h.bookings, h.amount.toFixed(2)]),
    ]);
    download(csv, `host-payment-totals-${localToday()}.csv`);
  };

  const confirmTotal = (confirmIds || []).reduce((sum, id) => sum + (rows.find((r) => r.id === id)?.amount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Totals */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="border-amber-300/60 bg-amber-50/60 dark:bg-amber-950/20">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">To pay now</p>
            <p className="text-lg sm:text-2xl font-bold text-amber-700 dark:text-amber-400">{loading ? "..." : money(totals.toPay)}</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground">Finished stays</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">Coming up</p>
            <p className="text-lg sm:text-2xl font-bold">{loading ? "..." : money(totals.comingUp)}</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground">Stays not finished</p>
          </CardContent>
        </Card>
        <Card className="border-green-500/20 bg-green-500/5">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[10px] sm:text-xs text-muted-foreground">Paid</p>
            <p className="text-lg sm:text-2xl font-bold text-green-600">{loading ? "..." : money(totals.paid)}</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground">All time</p>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar */}
      <div className="rounded-xl border border-border bg-muted/30 p-3 sm:p-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={show} onValueChange={(v) => { setShow(v as Show); setSelected(new Set()); }}>
            <SelectTrigger className="h-9 w-[170px] text-xs sm:text-sm bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="to_pay">To pay now</SelectItem>
              <SelectItem value="unpaid">All not paid</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="all">Everything</SelectItem>
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Host, booking or location"
              className="h-9 w-[220px] pl-8 text-xs sm:text-sm bg-background"
            />
          </div>
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} className="h-9">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={downloadRows} disabled={shown.length === 0}>
            <Download className="h-4 w-4 mr-1" />
            Download list
          </Button>
          <Button size="sm" variant="outline" onClick={downloadPerHost} disabled={shown.length === 0}>
            <Download className="h-4 w-4 mr-1" />
            Totals per host
          </Button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-600/40 bg-green-50 dark:bg-green-950/20 p-3">
          <span className="text-sm">
            {selected.size} selected · <strong>{money(selectedTotal)}</strong>
          </span>
          <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => setConfirmIds([...selected])}>
            <CheckCircle2 className="h-4 w-4 mr-1" />
            Mark selected as paid
          </Button>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="text-center py-8 text-muted-foreground text-sm">Loading payments...</div>
      ) : shown.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground text-sm border rounded-lg bg-muted/20">
          {show === "to_pay" ? "Nothing to pay right now." : "No payments match."}
        </div>
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    checked={allUnpaidSelected}
                    onCheckedChange={toggleAll}
                    disabled={unpaidShown.length === 0}
                    aria-label="Select all not paid"
                  />
                </TableHead>
                <TableHead className="text-xs">Host</TableHead>
                <TableHead className="text-xs">Booking</TableHead>
                <TableHead className="text-xs hidden md:table-cell">Dates</TableHead>
                <TableHead className="text-xs text-right hidden sm:table-cell">Students</TableHead>
                <TableHead className="text-xs text-right">Amount</TableHead>
                <TableHead className="text-xs text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="py-2">
                    {!r.paidAt && (
                      <Checkbox
                        checked={selected.has(r.id)}
                        onCheckedChange={() => toggle(r.id)}
                        aria-label={`Select ${r.hostName} ${r.reference}`}
                      />
                    )}
                  </TableCell>
                  <TableCell className="py-2">
                    <p className="text-xs sm:text-sm font-medium">{r.hostName}</p>
                    <p className="text-[10px] text-muted-foreground">{r.hostEmail}</p>
                  </TableCell>
                  <TableCell className="py-2">
                    <p className="text-xs sm:text-sm">{r.reference}</p>
                    <p className="text-[10px] text-muted-foreground">{r.location}</p>
                    <p className="text-[10px] text-muted-foreground md:hidden">
                      {showDate(r.arrival)} – {showDate(r.departure)}
                    </p>
                  </TableCell>
                  <TableCell className="py-2 text-xs text-muted-foreground hidden md:table-cell whitespace-nowrap">
                    {showDate(r.arrival)} – {showDate(r.departure)}
                    <span className="block text-[10px]">{r.nights} night{r.nights !== 1 ? "s" : ""}</span>
                  </TableCell>
                  <TableCell className="py-2 text-xs text-right hidden sm:table-cell">{r.students}</TableCell>
                  <TableCell className="py-2 text-xs sm:text-sm text-right font-semibold whitespace-nowrap">
                    {money(r.amount)}
                    {r.rate === 0 && !r.paidAt && (
                      <span className="block text-[10px] font-normal text-destructive">No rate set</span>
                    )}
                  </TableCell>
                  <TableCell className="py-2 text-right">
                    {r.paidAt ? (
                      <div className="flex items-center justify-end gap-1">
                        <Badge className="bg-green-600 text-white text-[10px] sm:text-xs whitespace-nowrap">
                          Paid {format(parseISO(r.paidAt), "d MMM")}
                        </Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0"
                          title="Undo: mark as not paid"
                          aria-label="Mark as not paid"
                          onClick={() => undoPaid(r.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-end gap-1">
                        {!r.finished && (
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap">Stay not finished</span>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[10px] sm:text-xs border-green-600 text-green-700 hover:bg-green-50 dark:hover:bg-green-950/30"
                          onClick={() => setConfirmIds([r.id])}
                        >
                          Mark paid
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={!!confirmIds} onOpenChange={(open) => !open && setConfirmIds(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark as paid?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmIds?.length === 1
                ? `${rows.find((r) => r.id === confirmIds[0])?.hostName} will see ${money(confirmTotal)} as paid for ${rows.find((r) => r.id === confirmIds[0])?.reference}.`
                : `${confirmIds?.length} payments, ${money(confirmTotal)} in total. Each host will see their payment as paid.`}{" "}
              This only records the payment. It doesn't send any money.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                if (confirmIds) markPaid(confirmIds);
              }}
              className="bg-green-600 hover:bg-green-700"
            >
              {saving ? "Saving..." : "Mark as paid"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default HostPayments;
