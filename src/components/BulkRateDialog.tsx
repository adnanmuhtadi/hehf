import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, PoundSterling } from "lucide-react";
import { rateGroups, hostsToChange, chunk, type RateHost } from "@/lib/bulkRate";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hosts: (RateHost & { full_name?: string })[];
  onDone: () => void;
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Admin: set the nightly student rate for many hosts at once. */
const BulkRateDialog = ({ open, onOpenChange, hosts, onDone }: Props) => {
  const { toast } = useToast();
  const [rateText, setRateText] = useState("");
  const [scope, setScope] = useState("all");
  const [applyToFuture, setApplyToFuture] = useState(true);
  const [saving, setSaving] = useState(false);

  const groups = useMemo(() => rateGroups(hosts), [hosts]);
  const newRate = Number(rateText);
  const validRate = rateText.trim() !== "" && Number.isFinite(newRate) && newRate >= 0;
  const targets = validRate ? hostsToChange(hosts, scope, newRate) : [];

  const reset = () => {
    setRateText("");
    setScope("all");
    setApplyToFuture(true);
  };

  const save = async () => {
    if (!validRate || targets.length === 0) return;
    setSaving(true);
    try {
      const ids = targets.map((h) => h.user_id);
      for (const part of chunk(ids, 100)) {
        const { error } = await supabase
          .from("profiles")
          .update({ rate_per_student_per_night: newRate })
          .in("user_id", part);
        if (error) throw error;
      }

      let staysUpdated = 0;
      if (applyToFuture) {
        // Stays these hosts already said yes to, that haven't started and aren't paid
        const rowIds: string[] = [];
        for (const part of chunk(ids, 100)) {
          const { data, error } = await supabase
            .from("booking_hosts")
            .select("id, bookings!inner(arrival_date, status)")
            .in("host_id", part)
            .eq("response", "accepted")
            .is("paid_at", null)
            .gte("bookings.arrival_date", todayIso())
            .neq("bookings.status", "cancelled");
          if (error) throw error;
          rowIds.push(...(data || []).map((r: { id: string }) => r.id));
        }
        for (const part of chunk(rowIds, 100)) {
          const { error } = await supabase
            .from("booking_hosts")
            .update({ locked_rate: newRate } as never)
            .in("id", part);
          if (error) throw error;
        }
        staysUpdated = rowIds.length;
      }

      toast({
        title: "Rates updated",
        description:
          `${ids.length} host${ids.length === 1 ? "" : "s"} now on £${newRate.toFixed(2)}.` +
          (applyToFuture ? ` ${staysUpdated} upcoming stay${staysUpdated === 1 ? "" : "s"} updated too.` : ""),
      });
      reset();
      onOpenChange(false);
      onDone();
    } catch (e) {
      console.error("Bulk rate change failed", e);
      toast({ variant: "destructive", title: "Couldn't change the rates", description: "Nothing may have changed. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) { onOpenChange(o); if (!o) reset(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change rates for many hosts</DialogTitle>
          <DialogDescription>Set a new rate per student per night for everyone, or only for hosts on one rate.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="bulk-rate">New rate per student per night (£)</Label>
            <div className="relative">
              <PoundSterling className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="bulk-rate"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={rateText}
                onChange={(e) => setRateText(e.target.value)}
                className="pl-8"
                placeholder="e.g. 29"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Who to change</Label>
            <RadioGroup value={scope} onValueChange={setScope} className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <RadioGroupItem value="all" id="scope-all" />
                Every host ({hosts.length})
              </label>
              {groups.length > 1 && groups.map((g) => (
                <label key={g.rate} className="flex items-center gap-2 text-sm cursor-pointer">
                  <RadioGroupItem value={String(g.rate)} id={`scope-${g.rate}`} />
                  Only hosts on £{g.rate.toFixed(2)} ({g.count})
                </label>
              ))}
            </RadioGroup>
          </div>

          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <Checkbox checked={applyToFuture} onCheckedChange={(v) => setApplyToFuture(v === true)} className="mt-0.5" />
            <span>
              Also use the new rate on upcoming stays they've already said yes to
              <span className="block text-xs text-muted-foreground">Stays that have started, finished or been paid keep their rate.</span>
            </span>
          </label>

          <p className="text-sm rounded-md bg-muted px-3 py-2">
            {!validRate
              ? "Enter the new rate to see who will change."
              : targets.length === 0
              ? "Everyone picked is already on this rate."
              : `${targets.length} host${targets.length === 1 ? "" : "s"} will change to £${newRate.toFixed(2)}.`}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || !validRate || targets.length === 0}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Change {targets.length || ""} rate{targets.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default BulkRateDialog;
