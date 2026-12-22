import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Plane, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { localToday } from "@/lib/locationFilter";
import { awayClashes, type AwayDate } from "@/lib/awayDates";
import { useAwayDates } from "@/hooks/useAwayDates";

interface AcceptedStay {
  reference: string;
  arrival_date: string;
  departure_date: string;
}

interface HostAwayDatesProps {
  hostId: string;
  awayDates: AwayDate[];
  onChange: () => void;
  /** Stays the host has already said yes to, to warn about clashes. */
  acceptedStays?: AcceptedStay[];
  /** Wording for admins looking at a host. */
  forAdmin?: boolean;
}

const showDate = (d: string) => format(parseISO(d), "d MMM yyyy");

const HostAwayDates = ({ hostId, awayDates, onChange, acceptedStays = [], forAdmin = false }: HostAwayDatesProps) => {
  const today = localToday();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const upcoming = awayDates.filter((a) => a.end_date >= today);

  const handleAdd = async () => {
    if (!start || !end) {
      toast({ variant: "destructive", title: "Pick both dates", description: "Choose the first and last day away." });
      return;
    }
    if (end < start) {
      toast({ variant: "destructive", title: "Check the dates", description: "The last day must be on or after the first day." });
      return;
    }
    if (end < today) {
      toast({ variant: "destructive", title: "Those dates have passed", description: "Pick dates from today onwards." });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("host_away_dates").insert({
      host_id: hostId,
      start_date: start,
      end_date: end,
      note: note.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast({ variant: "destructive", title: "Couldn't save", description: error.message });
      return;
    }

    const clashes = acceptedStays.filter(
      (s) => awayClashes([{ start_date: start, end_date: end }], s.arrival_date, s.departure_date).length > 0,
    );
    if (clashes.length > 0) {
      toast({
        title: "Saved, but please check",
        description: `${forAdmin ? "This host has" : "You've"} already said yes to ${clashes
          .map((c) => c.reference)
          .join(", ")} on these dates. ${forAdmin ? "" : "Please contact the HEHF team."}`.trim(),
      });
    } else {
      toast({ title: "Away dates saved" });
    }
    setStart("");
    setEnd("");
    setNote("");
    onChange();
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const { error } = await supabase.from("host_away_dates").delete().eq("id", id);
    setDeletingId(null);
    if (error) {
      toast({ variant: "destructive", title: "Couldn't remove", description: error.message });
      return;
    }
    toast({ title: "Away dates removed" });
    onChange();
  };

  return (
    <Card>
      <CardHeader className="p-3 sm:p-6 pb-2 sm:pb-3">
        <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
          <Plane className="h-4 w-4 sm:h-5 sm:w-5" />
          {forAdmin ? "Away dates" : "Dates I'm away"}
        </CardTitle>
        <CardDescription className="text-[11px] sm:text-xs">
          {forAdmin
            ? "This host won't see or be told about new bookings on these days."
            : "You won't see or be told about new bookings on these days. Bookings you've already said yes to stay as they are."}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0 space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div className="space-y-1">
            <Label htmlFor={`away-start-${hostId}`} className="text-xs">First day away</Label>
            <Input
              id={`away-start-${hostId}`}
              type="date"
              min={today}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (!end || end < e.target.value) setEnd(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`away-end-${hostId}`} className="text-xs">Last day away</Label>
            <Input
              id={`away-end-${hostId}`}
              type="date"
              min={start || today}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
          <div className="space-y-1 col-span-2">
            <Label htmlFor={`away-note-${hostId}`} className="text-xs">Note (optional)</Label>
            <Input
              id={`away-note-${hostId}`}
              placeholder="e.g. Family holiday"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        <Button size="sm" onClick={handleAdd} disabled={saving} className="w-full sm:w-auto">
          {saving ? "Saving..." : "Add away dates"}
        </Button>

        {upcoming.length > 0 ? (
          <ul className="space-y-2">
            {upcoming.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border p-2 sm:p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {a.start_date === a.end_date
                      ? showDate(a.start_date)
                      : `${showDate(a.start_date)} – ${showDate(a.end_date)}`}
                  </p>
                  {a.note && <p className="text-xs text-muted-foreground truncate">{a.note}</p>}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                  aria-label="Remove away dates"
                  disabled={deletingId === a.id}
                  onClick={() => a.id && handleDelete(a.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No away dates coming up.</p>
        )}
      </CardContent>
    </Card>
  );
};

export default HostAwayDates;

/** Loads and edits one host's away dates (used by admins in Edit Host). */
export const HostAwayDatesForHost = ({ hostId }: { hostId: string }) => {
  const { awayDates, refresh } = useAwayDates(hostId);
  return <HostAwayDates hostId={hostId} awayDates={awayDates} onChange={refresh} forAdmin />;
};
