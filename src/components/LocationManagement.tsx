import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Loader2, Search } from 'lucide-react';
import { useLocations, type LocationRow } from '@/hooks/useLocations';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cleanLocationCode, locationCodeProblem, suggestLocationCode } from '@/lib/bookingRules';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const PAGE = 1000;

/** Load every row, a page at a time (Supabase stops at 1,000 per request). */
async function loadAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return all;
}

type Form = { id: string | null; name: string; code: string; codeTouched: boolean };

const sampleRef = (code?: string | null) => `${code || 'BK'}${new Date().getFullYear()}-7QK2MD`;

const LocationManagement = () => {
  const { rows, loading, refetch } = useLocations();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [hostCounts, setHostCounts] = useState<Record<string, number>>({});

  const loadCounts = async () => {
    try {
      const [bookings, hosts] = await Promise.all([
        loadAll<{ location: string }>((from, to) =>
          supabase.from('bookings').select('location').range(from, to)),
        loadAll<{ preferred_locations: string[] | null }>((from, to) =>
          supabase.from('profiles').select('preferred_locations').eq('role', 'host').range(from, to)),
      ]);
      const b: Record<string, number> = {};
      bookings.forEach((r) => { b[r.location] = (b[r.location] || 0) + 1; });
      const h: Record<string, number> = {};
      hosts.forEach((r) => (r.preferred_locations || []).forEach((l) => { h[l] = (h[l] || 0) + 1; }));
      setBookingCounts(b);
      setHostCounts(h);
    } catch (e) {
      console.error('Could not count bookings and hosts per location', e);
    }
  };

  useEffect(() => { loadCounts(); }, []);

  const codesExcept = (id?: string | null) =>
    rows.filter((r) => r.id !== id && r.code).map((r) => r.code as string);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q) || (r.code || '').toLowerCase().includes(q));
  }, [rows, search]);

  const missingCodes = rows.filter((r) => !r.code).length;

  const openAdd = () => setForm({ id: null, name: '', code: '', codeTouched: false });
  const openEdit = (loc: LocationRow) =>
    setForm({ id: loc.id, name: loc.name, code: loc.code ?? '', codeTouched: true });

  const formCode = form ? (form.codeTouched ? form.code : suggestLocationCode(form.name, codesExcept(form.id))) : '';
  const editingRow = form?.id ? rows.find((r) => r.id === form.id) : undefined;
  const renaming = !!editingRow && form!.name.trim() !== editingRow.name;

  const save = async () => {
    if (!form) return;
    const name = form.name.trim();
    if (!name) {
      toast({ variant: 'destructive', title: 'Name needed', description: 'Please enter a name.' });
      return;
    }
    // A code is required for new locations; existing ones may stay empty until one is chosen
    if (formCode || !form.id) {
      const problem = locationCodeProblem(formCode, codesExcept(form.id));
      if (problem) {
        toast({ variant: 'destructive', title: 'Check the code', description: problem });
        return;
      }
    }

    setSaving(true);
    try {
      if (!form.id) {
        const { error } = await supabase.from('locations').insert({ name, code: formCode });
        if (error) {
          throw new Error(error.message.includes('duplicate')
            ? 'A location with that name or code already exists.'
            : error.message);
        }
        toast({ title: 'Location added', description: `"${name}" (${formCode}) is now available.` });
      } else {
        const current = editingRow!;
        if (name !== current.name) {
          const { error } = await supabase.rpc('rename_location', { _id: form.id, _new_name: name });
          if (error) throw new Error(error.message);
        }
        if ((formCode || null) !== (current.code ?? null)) {
          const { error } = await supabase.from('locations').update({ code: formCode || null }).eq('id', form.id);
          if (error) throw new Error(error.message);
        }
        toast({
          title: 'Location saved',
          description: name !== current.name
            ? `"${current.name}" is now "${name}" everywhere, including bookings and host areas.`
            : `"${name}" saved.`,
        });
      }
      setForm(null);
      refetch();
      loadCounts();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Could not save', description: e instanceof Error ? e.message : String(e) });
      refetch();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    const { error } = await supabase.from('locations').delete().eq('id', pendingDelete.id);

    if (error) {
      toast({
        variant: 'destructive',
        title: 'Could not remove location',
        description: error.message,
      });
    } else {
      toast({ title: 'Location removed', description: `"${pendingDelete.name}" was removed.` });
      refetch();
    }
    setPendingDelete(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-2xl font-bold text-foreground">Locations</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">The centres used in booking forms, host areas and filters.</p>
        </div>
        <Button onClick={openAdd} size="sm" className="w-full sm:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Add location
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 sm:p-4 border-b">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search locations"
                className="pl-8"
              />
            </div>
            <span className="text-xs sm:text-sm text-muted-foreground">
              {rows.length} location{rows.length === 1 ? '' : 's'}
              {missingCodes > 0 && <> · <span className="text-amber-600">{missingCodes} need{missingCodes === 1 ? 's' : ''} a code</span></>}
            </span>
          </div>

          {loading ? (
            <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading locations…
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">No locations yet. Press "Add location" to add your first one.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="hidden md:table-cell">Next reference looks like</TableHead>
                  <TableHead className="hidden sm:table-cell">Bookings</TableHead>
                  <TableHead className="hidden sm:table-cell">Hosts</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((loc) => (
                  <TableRow key={loc.id}>
                    <TableCell className="font-medium">{loc.name}</TableCell>
                    <TableCell>
                      {loc.code ? (
                        <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold">{loc.code}</span>
                      ) : (
                        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-700 whitespace-nowrap">No code yet</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{sampleRef(loc.code)}</TableCell>
                    <TableCell className="hidden sm:table-cell">{bookingCounts[loc.name] ?? 0}</TableCell>
                    <TableCell className="hidden sm:table-cell">{hostCounts[loc.name] ?? 0}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => openEdit(loc)} className="mr-2">Edit</Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPendingDelete({ id: loc.id, name: loc.name })}
                        className="text-destructive hover:text-destructive"
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-sm text-muted-foreground">No locations match "{search}".</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Renaming updates bookings, host areas and area bonuses. Changing a code only affects new booking
        references. Removing a location only hides it from new selections; existing bookings keep their location.
      </p>

      {/* Add / edit */}
      <Dialog open={!!form} onOpenChange={(open) => { if (!open && !saving) setForm(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Edit location' : 'Add location'}</DialogTitle>
            <DialogDescription>
              New booking references start with the code, e.g. {sampleRef(formCode || 'HAR')}.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="location-name">Name</Label>
                <Input
                  id="location-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. St Albans"
                  maxLength={80}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="location-code">Reference code</Label>
                <Input
                  id="location-code"
                  value={formCode}
                  onChange={(e) => setForm({ ...form, code: cleanLocationCode(e.target.value), codeTouched: true })}
                  placeholder={suggestLocationCode(form.name, codesExcept(form.id)) || 'e.g. STA'}
                  maxLength={5}
                  className="w-32 font-mono font-semibold uppercase"
                />
                <p className="text-xs text-muted-foreground">2 to 5 letters or numbers. Old booking references stay the same.</p>
              </div>
              {renaming && (
                <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                  "{editingRow!.name}" will become "{form.name.trim()}" on {bookingCounts[editingRow!.name] ?? 0} booking(s),
                  {' '}{hostCounts[editingRow!.name] ?? 0} host area(s) and any area bonuses. Hosts aren't sent an alert.
                </p>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving || !form?.name.trim() || (!form?.id && formCode.length < 2)}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {form?.id ? 'Save changes' : 'Add location'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this location?</AlertDialogTitle>
            <AlertDialogDescription>
              "{pendingDelete?.name}" will no longer appear in dropdowns
              across the platform. Existing bookings keep their current
              location text.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default LocationManagement;
