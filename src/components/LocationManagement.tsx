import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Trash2, Plus, MapPin, Loader2, Pencil, Check, X } from 'lucide-react';
import { cleanLocationCode, locationCodeProblem, suggestLocationCode } from '@/lib/bookingRules';
import { useLocations } from '@/hooks/useLocations';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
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

const LocationManagement = () => {
  const { rows, loading, refetch } = useLocations();
  const { toast } = useToast();
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string; code: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const codesExcept = (id?: string) =>
    rows.filter((r) => r.id !== id && r.code).map((r) => r.code as string);

  const suggested = suggestLocationCode(newName, codesExcept());
  const codeToAdd = codeTouched ? newCode : suggested;

  const startEdit = (loc: { id: string; name: string; code?: string | null }) =>
    setEditing({ id: loc.id, name: loc.name, code: loc.code ?? '' });

  const saveEdit = async () => {
    if (!editing) return;
    const current = rows.find((r) => r.id === editing.id);
    if (!current) return;
    const name = editing.name.trim();
    const code = editing.code;
    if (!name) {
      toast({ variant: 'destructive', title: 'Name needed', description: 'Please enter a name.' });
      return;
    }
    if (code) {
      const problem = locationCodeProblem(code, codesExcept(editing.id));
      if (problem) {
        toast({ variant: 'destructive', title: 'Check the code', description: problem });
        return;
      }
    }

    setSaving(true);
    if (name !== current.name) {
      const { error } = await supabase.rpc('rename_location', { _id: editing.id, _new_name: name });
      if (error) {
        setSaving(false);
        toast({ variant: 'destructive', title: 'Could not rename', description: error.message });
        return;
      }
    }
    if ((code || null) !== (current.code ?? null)) {
      const { error } = await supabase.from('locations').update({ code: code || null }).eq('id', editing.id);
      if (error) {
        setSaving(false);
        toast({ variant: 'destructive', title: 'Could not save the code', description: error.message });
        refetch();
        return;
      }
    }
    setSaving(false);
    toast({
      title: 'Location saved',
      description: name !== current.name
        ? `"${current.name}" is now "${name}" everywhere, including bookings and host areas.`
        : `"${name}" saved.`,
    });
    setEditing(null);
    refetch();
  };
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const problem = locationCodeProblem(codeToAdd, codesExcept());
    if (problem) {
      toast({ variant: 'destructive', title: 'Check the code', description: problem });
      return;
    }

    setAdding(true);
    const { error } = await supabase.from('locations').insert({ name, code: codeToAdd });
    setAdding(false);

    if (error) {
      toast({
        variant: 'destructive',
        title: 'Could not add location',
        description: error.message.includes('duplicate')
          ? 'A location with that name or code already exists.'
          : error.message,
      });
      return;
    }

    toast({ title: 'Location added', description: `"${name}" (${codeToAdd}) is now available.` });
    setNewName('');
    setNewCode('');
    setCodeTouched(false);
    refetch();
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
    <Card>
      <CardHeader className="p-3 sm:p-6">
        <CardTitle className="text-base sm:text-lg flex items-center gap-2">
          <MapPin className="h-4 w-4" />
          Locations
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm">
          Add, rename or remove the centres used across the platform
          (booking forms, host preferences, filters). Each location has a
          short code that new booking references start with, e.g. HAR2027-7QK2MD.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6 pt-0 space-y-6">
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2 sm:items-end">
          <div className="flex-1">
            <Label htmlFor="new-location">New location name</Label>
            <Input
              id="new-location"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. St Albans"
              maxLength={80}
            />
          </div>
          <div className="sm:w-32">
            <Label htmlFor="new-location-code">Reference code</Label>
            <Input
              id="new-location-code"
              value={codeToAdd}
              onChange={(e) => { setCodeTouched(true); setNewCode(cleanLocationCode(e.target.value)); }}
              placeholder="e.g. STA"
              maxLength={5}
              className="uppercase"
            />
          </div>
          <Button type="submit" disabled={adding || !newName.trim() || codeToAdd.length < 2} className="sm:w-auto">
            {adding ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
            Add location
          </Button>
        </form>

        <div className="border rounded-md divide-y">
          {loading ? (
            <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading locations…
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">No locations yet. Add your first one above.</div>
          ) : (
            rows.map((loc) => editing?.id === loc.id ? (
              <div key={loc.id} className="flex flex-col sm:flex-row sm:items-end gap-2 p-3 bg-muted/30">
                <div className="flex-1">
                  <Label htmlFor={`name-${loc.id}`} className="text-xs">Name</Label>
                  <Input
                    id={`name-${loc.id}`}
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    maxLength={80}
                    autoFocus
                  />
                </div>
                <div className="sm:w-32">
                  <Label htmlFor={`code-${loc.id}`} className="text-xs">Reference code</Label>
                  <Input
                    id={`code-${loc.id}`}
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: cleanLocationCode(e.target.value) })}
                    placeholder={suggestLocationCode(editing.name, codesExcept(loc.id)) || 'e.g. HAR'}
                    maxLength={5}
                    className="uppercase"
                  />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveEdit} disabled={saving} className="h-10">
                    {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                    Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(null)} disabled={saving} className="h-10">
                    <X className="h-4 w-4 mr-1" />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div
                key={loc.id}
                className="flex items-center justify-between p-3 gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium truncate">{loc.name}</span>
                  {loc.code ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono text-muted-foreground">{loc.code}</span>
                  ) : (
                    <span className="text-xs text-amber-600">No code yet</span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => startEdit(loc)}
                    aria-label={`Edit ${loc.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDelete({ id: loc.id, name: loc.name })}
                    aria-label={`Remove ${loc.name}`}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Renaming a location also updates its bookings, host areas and area
          bonuses. Changing a code only affects new booking references.
          Removing a location only hides it from new selections. Existing
          bookings and host preferences referencing it are not modified.
        </p>
      </CardContent>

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
    </Card>
  );
};

export default LocationManagement;