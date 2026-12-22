import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, Edit, Trash2, Mail, Phone, MapPin, Filter, Search, Power, Users, PoundSterling, KeyRound, BookOpen, RefreshCw, ArrowUp, ArrowDown, ArrowUpDown, LogIn, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { useLocations } from '@/hooks/useLocations';
import { functionErrorMessage } from '@/lib/impersonation';
import HostLocationBonuses from './HostLocationBonuses';
import { HostAwayDatesForHost } from './HostAwayDates';
import HostBookingHistory from './HostBookingHistory';
import BulkRateDialog from './BulkRateDialog';

interface Host {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone?: string;
  address?: string;
  pets?: string;
  preferred_locations?: string[];
  preferred_gender?: 'boys' | 'girls' | 'either';
  is_active: boolean;
  handbook_downloaded: boolean;
  rate_per_student_per_night: number;
  max_students_capacity: number;
  shared_bed_capacity: number;
  single_bed_capacity: number;
  created_at: string;
  updated_at: string;
}

const HostManagement = () => {
  const [hosts, setHosts] = useState<Host[]>([]);
  const { names: AVAILABLE_LOCATIONS } = useLocations();
  const [lastSignIns, setLastSignIns] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [selectedHost, setSelectedHost] = useState<Host | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bookingHistoryHost, setBookingHistoryHost] = useState<Host | null>(null);
  const [loginAsHost, setLoginAsHost] = useState<Host | null>(null);
  const [loggingInAs, setLoggingInAs] = useState(false);
  // Shown in a dialog (not a toast) so the admin has time to copy it.
  const [signInResult, setSignInResult] = useState<{ name: string; email: string; sent: boolean; link: string | null; error: string | null; isNew: boolean } | null>(null);
  const { startImpersonation } = useAuth();
  const navigate = useNavigate();
  const [syncingEmails, setSyncingEmails] = useState(false);
  const [bulkRateOpen, setBulkRateOpen] = useState(false);
  const [sortField, setSortField] = useState<string>('full_name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [formData, setFormData] = useState({
    email: '',
    first_name: '',
    last_name: '',
    phone: '',
    address: '',
    pets: '',
    preferred_locations: [] as string[],
    preferred_gender: 'either' as 'boys' | 'girls' | 'either',
    is_active: true,
    rate_per_student_per_night: 0,
    shared_bed_capacity: 0,
    single_bed_capacity: 0,
  });
  const { toast } = useToast();

  const filteredHosts = useMemo(() => {
    let result = hosts;
    
    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(h => 
        h.full_name.toLowerCase().includes(query) || 
        h.email.toLowerCase().includes(query)
      );
    }
    
    // Filter by location
    if (locationFilter === 'not_set') {
      result = result.filter(h => !h.preferred_locations || h.preferred_locations.length === 0);
    } else if (locationFilter !== 'all') {
      result = result.filter(h => h.preferred_locations?.includes(locationFilter));
    }
    
    // Filter by status
    if (statusFilter === 'active') {
      result = result.filter(h => h.is_active);
    } else if (statusFilter === 'disabled') {
      result = result.filter(h => !h.is_active);
    }
    
    // Sort
    result = [...result].sort((a, b) => {
      let valA: any, valB: any;
      switch (sortField) {
        case 'full_name':
          valA = a.full_name.toLowerCase();
          valB = b.full_name.toLowerCase();
          break;
        case 'email':
          valA = a.email.toLowerCase();
          valB = b.email.toLowerCase();
          break;
        case 'locations':
          valA = (a.preferred_locations || []).join(', ').toLowerCase();
          valB = (b.preferred_locations || []).join(', ').toLowerCase();
          break;
        case 'bed_capacity':
          valA = (a.single_bed_capacity || 0) + (a.shared_bed_capacity || 0);
          valB = (b.single_bed_capacity || 0) + (b.shared_bed_capacity || 0);
          break;
        case 'status':
          valA = a.is_active ? 1 : 0;
          valB = b.is_active ? 1 : 0;
          break;
        case 'last_sign_in':
          valA = lastSignIns[a.user_id] ? new Date(lastSignIns[a.user_id] as string).getTime() : 0;
          valB = lastSignIns[b.user_id] ? new Date(lastSignIns[b.user_id] as string).getTime() : 0;
          break;
        default:
          valA = a.full_name.toLowerCase();
          valB = b.full_name.toLowerCase();
      }
      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [hosts, locationFilter, statusFilter, searchQuery, sortField, sortDirection, lastSignIns]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return <ArrowUpDown className="ml-1 h-3 w-3 opacity-40" />;
    return sortDirection === 'asc' 
      ? <ArrowUp className="ml-1 h-3 w-3" /> 
      : <ArrowDown className="ml-1 h-3 w-3" />;
  };

  const toggleLocation = (location: string) => {
    setFormData(prev => ({
      ...prev,
      preferred_locations: prev.preferred_locations.includes(location)
        ? prev.preferred_locations.filter(l => l !== location)
        : [...prev.preferred_locations, location]
    }));
  };

  const fetchHosts = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'host')
        .order('full_name', { ascending: true });

      if (error) throw error;
      setHosts(data || []);

      // Fetch last sign-in times (admin-only RPC)
      const { data: signIns, error: siError } = await (supabase as any).rpc('get_hosts_last_sign_in');
      if (!siError && Array.isArray(signIns)) {
        const map: Record<string, string | null> = {};
        signIns.forEach((row: any) => { map[row.user_id] = row.last_sign_in_at; });
        setLastSignIns(map);
      }
    } catch (error) {
      console.error('Error fetching hosts:', error);
      toast({
        title: "Error",
        description: "Failed to fetch hosts",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHosts();
  }, []);

  const handleCreateHost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fullName = `${formData.first_name} ${formData.last_name}`.trim();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('No authentication token');

      const response = await supabase.functions.invoke('create-host', {
        body: {
          email: formData.email,
          full_name: fullName,
          phone: formData.phone,
          address: formData.address,
          pets: formData.pets,
          preferred_locations: formData.preferred_locations,
          preferred_gender: formData.preferred_gender,
          is_active: formData.is_active,
          rate_per_student_per_night: formData.rate_per_student_per_night,
          single_bed_capacity: formData.single_bed_capacity,
          shared_bed_capacity: formData.shared_bed_capacity,
        },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.error) {
        // supabase-js hides the real error body in error.context for non-2xx
        let detail = response.error.message;
        try {
          const ctx: any = (response.error as any).context;
          if (ctx && typeof ctx.json === 'function') {
            const body = await ctx.json();
            if (body?.error) detail = body.error;
          } else if (ctx && typeof ctx.text === 'function') {
            const txt = await ctx.text();
            if (txt) detail = txt;
          }
        } catch { /* keep generic message */ }
        if (/already|exists|registered|duplicate/i.test(detail)) {
          detail = `This email is already registered. If you previously deleted this host, the login account may still exist — please use a different email.`;
        }
        throw new Error(detail);
      }
      const result = response.data as { error?: string; email?: string; email_sent?: boolean; email_error?: string | null; sign_in_link?: string | null };
      if (result?.error) throw new Error(result.error);

      setSignInResult({
        name: fullName,
        email: result?.email || formData.email.trim().toLowerCase(),
        sent: !!result?.email_sent,
        link: result?.sign_in_link ?? null,
        error: result?.email_error ?? null,
        isNew: true,
      });

      setIsDialogOpen(false);
      setFormData({ email: '', first_name: '', last_name: '', phone: '', address: '', pets: '', preferred_locations: [], preferred_gender: 'either', is_active: true, rate_per_student_per_night: 0, shared_bed_capacity: 0, single_bed_capacity: 0 });
      fetchHosts();
    } catch (error: any) {
      console.error('Error creating host:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create host",
        variant: "destructive",
      });
    }
  };

  const handleUpdateHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHost) return;

    try {
      const fullName = `${formData.first_name} ${formData.last_name}`.trim();
      // Auth keeps emails in lower case; store the profile the same way so
      // sign in and the email sync always agree.
      const email = formData.email.trim().toLowerCase();
      
      // Check if email has changed - if so, update auth user first
      if (email !== (selectedHost.email || '').trim().toLowerCase()) {
        const { data: sessionData } = await supabase.auth.getSession();
        const response = await supabase.functions.invoke('update-host-auth', {
          body: {
            host_user_id: selectedHost.user_id,
            email,
          },
          headers: {
            Authorization: `Bearer ${sessionData.session?.access_token}`,
          },
        });

        if (response.error) {
          throw new Error(await functionErrorMessage(response.error));
        }
        
        const responseData = response.data as { error?: string };
        if (responseData?.error) {
          throw new Error(responseData.error);
        }
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({
          email,
          full_name: fullName,
          phone: formData.phone || null,
          address: formData.address || null,
          pets: formData.pets || null,
          preferred_locations: formData.preferred_locations,
          preferred_gender: formData.preferred_gender,
          is_active: formData.is_active,
          rate_per_student_per_night: formData.rate_per_student_per_night,
          shared_bed_capacity: formData.shared_bed_capacity,
          single_bed_capacity: formData.single_bed_capacity,
        })
        .eq('id', selectedHost.id)
        .select('id');

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Update blocked (no rows updated). Check admin RLS permissions.');
      }

      toast({
        title: "Success",
        description: "Host updated successfully",
      });

      setIsDialogOpen(false);
      setSelectedHost(null);
      fetchHosts();
    } catch (error: any) {
      console.error('Error updating host:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update host",
        variant: "destructive",
      });
    }
  };

  const handleToggleHostStatus = async (host: Host) => {
    try {
      const newStatus = !host.is_active;
      const { data, error } = await supabase
        .from('profiles')
        .update({ is_active: newStatus })
        .eq('id', host.id)
        .select('id');

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Update blocked (no rows affected). Check admin permissions.');
      }

      toast({
        title: "Success",
        description: `Host ${newStatus ? 'enabled' : 'disabled'} successfully`,
      });

      fetchHosts();
    } catch (error: any) {
      console.error('Error toggling host status:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update host status",
        variant: "destructive",
      });
    }
  };

  const handleDeleteHost = async (hostId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('delete-host', {
        body: { profile_id: hostId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);

      toast({
        title: "Success",
        description: "Host and login account deleted",
      });

      fetchHosts();
    } catch (error: any) {
      console.error('Error deleting host:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete host",
        variant: "destructive",
      });
    }
  };

  const handleLoginAsHost = async () => {
    if (!loginAsHost) return;
    setLoggingInAs(true);
    const { error } = await startImpersonation(loginAsHost.user_id);
    setLoggingInAs(false);
    if (error) {
      toast({ title: "Couldn't sign in as host", description: error, variant: "destructive" });
      return;
    }
    setLoginAsHost(null);
    navigate('/dashboard');
  };

  const handleResetPassword = async (host: Host) => {
    try {
      // Get first name from full_name
      const firstName = host.full_name.split(' ')[0] || host.full_name;
      
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      
      if (!token) {
        throw new Error('No authentication token');
      }

      const response = await fetch(
        `https://rivswwdjhwgnnqqlysjh.supabase.co/functions/v1/reset-host-password`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({
            host_user_id: host.user_id,
            first_name: firstName,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to send sign-in link');
      }

      setSignInResult({
        name: host.full_name,
        email: result.email || host.email,
        sent: !!result.email_sent,
        link: result.sign_in_link ?? null,
        error: result.email_error ?? null,
        isNew: false,
      });
    } catch (error: any) {
      console.error('Error resetting password:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to send sign-in link",
        variant: "destructive",
      });
    }
  };

  const handleSyncAllEmails = async () => {
    setSyncingEmails(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      
      if (!token) {
        throw new Error('No authentication token');
      }

      const response = await fetch(
        `https://rivswwdjhwgnnqqlysjh.supabase.co/functions/v1/sync-all-auth-emails`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to sync emails');
      }

      const { summary, results } = result;
      
      // Show detailed results
      if (summary.synced > 0) {
        toast({
          title: "Emails Synced",
          description: `Synced ${summary.synced} emails, ${summary.skipped} already matched, ${summary.failed} failed`,
        });
        
        // Log synced details for admin visibility
        console.log('Synced emails:', results.synced);
      } else if (summary.failed > 0) {
        toast({
          title: "Sync Issues",
          description: `${summary.failed} failed to sync. Check console for details.`,
          variant: "destructive",
        });
        console.log('Failed syncs:', results.failed);
      } else {
        toast({
          title: "All Emails Match",
          description: `All ${summary.skipped} host emails are already synced with Auth`,
        });
      }
    } catch (error: any) {
      console.error('Error syncing emails:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to sync emails",
        variant: "destructive",
      });
    } finally {
      setSyncingEmails(false);
    }
  };

  const openCreateDialog = () => {
    setSelectedHost(null);
    setFormData({ email: '', first_name: '', last_name: '', phone: '', address: '', pets: '', preferred_locations: [], preferred_gender: 'either', is_active: true, rate_per_student_per_night: 0, shared_bed_capacity: 0, single_bed_capacity: 0 });
    setIsDialogOpen(true);
  };

  const openEditDialog = (host: Host) => {
    setSelectedHost(host);
    // Split full_name into first and last name
    const nameParts = host.full_name.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';
    setFormData({
      email: host.email,
      first_name: firstName,
      last_name: lastName,
      phone: host.phone || '',
      address: host.address || '',
      pets: host.pets || '',
      preferred_locations: host.preferred_locations || [],
      preferred_gender: host.preferred_gender || 'either',
      is_active: host.is_active,
      rate_per_student_per_night: host.rate_per_student_per_night || 0,
      shared_bed_capacity: host.shared_bed_capacity || 0,
      single_bed_capacity: host.single_bed_capacity || 0,
    });
    setIsDialogOpen(true);
  };

  if (loading) {
    return <div>Loading hosts...</div>;
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-2xl font-bold text-foreground">Host Management</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">Manage all hosts</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            onClick={() => setBulkRateOpen(true)}
            size="sm"
            variant="outline"
            className="w-full sm:w-auto"
          >
            <PoundSterling className="mr-2 h-4 w-4" />
            Change all rates
          </Button>
          <BulkRateDialog open={bulkRateOpen} onOpenChange={setBulkRateOpen} hosts={hosts} onDone={fetchHosts} />
          <Button 
            onClick={handleSyncAllEmails} 
            size="sm" 
            variant="outline"
            disabled={syncingEmails}
            className="w-full sm:w-auto"
          >
            {syncingEmails ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Syncing...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Sync Auth Emails
              </>
            )}
          </Button>
          
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreateDialog} size="sm" className="w-full sm:w-auto">
                <Plus className="mr-2 h-4 w-4" />
                Add Host
              </Button>
            </DialogTrigger>
          <DialogContent className="w-[95vw] sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedHost ? 'Edit Host' : 'Create New Host'}</DialogTitle>
              <DialogDescription>
                {selectedHost ? 'Update host information and manage location bonuses' : 'Add a new host to the system'}
              </DialogDescription>
            </DialogHeader>

            {selectedHost ? (
              <Tabs defaultValue="details" className="w-full">
                <TabsList className="grid w-full grid-cols-3 text-xs sm:text-sm">
                  <TabsTrigger value="details">Host Details</TabsTrigger>
                  <TabsTrigger value="bonuses">
                    <PoundSterling className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                    Bonuses
                  </TabsTrigger>
                  <TabsTrigger value="away">Away dates</TabsTrigger>
                </TabsList>
                
                <TabsContent value="details" className="mt-3 sm:mt-4">
                  <form onSubmit={handleUpdateHost} className="space-y-3 sm:space-y-4">
                    <div className="grid grid-cols-2 gap-2 sm:gap-4">
                      <div className="space-y-1 sm:space-y-2">
                        <Label htmlFor="first_name" className="text-xs sm:text-sm">First Name</Label>
                        <Input
                          id="first_name"
                          value={formData.first_name}
                          onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1 sm:space-y-2">
                        <Label htmlFor="last_name" className="text-xs sm:text-sm">Last Name</Label>
                        <Input
                          id="last_name"
                          value={formData.last_name}
                          onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1 sm:space-y-2">
                      <Label htmlFor="email" className="text-xs sm:text-sm">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:gap-4">
                      <div className="space-y-1 sm:space-y-2">
                        <Label htmlFor="phone" className="text-xs sm:text-sm">Phone</Label>
                        <Input
                          id="phone"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        />
                      </div>
                      <div className="flex items-center justify-end sm:justify-start pt-4 sm:pt-6">
                        <div className="flex items-center space-x-2">
                          <Switch
                            id="is_active"
                            checked={formData.is_active}
                            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                          />
                          <Label htmlFor="is_active" className="text-xs sm:text-sm">Active</Label>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="address">Address</Label>
                      <Textarea
                        id="address"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        rows={2}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="pets">Pets</Label>
                      <Input
                        id="pets"
                        value={formData.pets}
                        onChange={(e) => setFormData({ ...formData, pets: e.target.value })}
                        placeholder="e.g., 2 cats, 1 dog"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="rate_per_student_per_night">Rate per Student per Night (£)</Label>
                      <Input
                        id="rate_per_student_per_night"
                        type="number"
                        min="0"
                        step="0.01"
                        value={formData.rate_per_student_per_night || ''}
                        onChange={(e) => setFormData({ ...formData, rate_per_student_per_night: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        placeholder="0"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="shared_bed_capacity">Shared Bed Capacity</Label>
                        <Input
                          id="shared_bed_capacity"
                          type="number"
                          min="0"
                          value={formData.shared_bed_capacity || ''}
                          onChange={(e) => setFormData({ ...formData, shared_bed_capacity: parseInt(e.target.value) || 0 })}
                          onFocus={(e) => e.target.select()}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="single_bed_capacity">Single Bed Capacity</Label>
                        <Input
                          id="single_bed_capacity"
                          type="number"
                          min="0"
                          value={formData.single_bed_capacity || ''}
                          onChange={(e) => setFormData({ ...formData, single_bed_capacity: parseInt(e.target.value) || 0 })}
                          onFocus={(e) => e.target.select()}
                          placeholder="0"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Preferred Locations</Label>
                      <div className="grid grid-cols-2 gap-2 border rounded-md p-3 max-h-48 overflow-y-auto">
                        {AVAILABLE_LOCATIONS.map((location) => (
                          <div key={location} className="flex items-center space-x-2">
                            <Checkbox
                              id={`location-${location}`}
                              checked={formData.preferred_locations.includes(location)}
                              onCheckedChange={() => toggleLocation(location)}
                            />
                            <Label htmlFor={`location-${location}`} className="text-sm font-normal cursor-pointer">
                              {location}
                            </Label>
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Select one or more locations
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="preferred_gender_edit">Preferred Student Gender</Label>
                      <Select
                        value={formData.preferred_gender}
                        onValueChange={(v) => setFormData({ ...formData, preferred_gender: v as 'boys' | 'girls' | 'either' })}
                      >
                        <SelectTrigger id="preferred_gender_edit">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="boys">Boys</SelectItem>
                          <SelectItem value="girls">Girls</SelectItem>
                          <SelectItem value="either">Either</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex justify-between">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button type="button" variant="outline" className="text-orange-600 border-orange-300 hover:bg-orange-50">
                            <KeyRound className="h-4 w-4 mr-2" />
                            Send sign-in link
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Send sign-in link</AlertDialogTitle>
                            <AlertDialogDescription>
                              Email this host a one-time link to sign in and choose a new password? Their current password will stop working.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => selectedHost && handleResetPassword(selectedHost)}>
                              Send link
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      <div className="flex space-x-2">
                        <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit">Update Host</Button>
                      </div>
                    </div>
                  </form>
                </TabsContent>
                
                <TabsContent value="bonuses" className="mt-4">
                  <HostLocationBonuses 
                    hostId={selectedHost.user_id} 
                    hostName={selectedHost.full_name} 
                  />
                  <div className="flex justify-end mt-4">
                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                      Close
                    </Button>
                  </div>
                </TabsContent>

                <TabsContent value="away" className="mt-4">
                  <HostAwayDatesForHost hostId={selectedHost.user_id} />
                  <div className="flex justify-end mt-4">
                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                      Close
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            ) : (
              <form onSubmit={handleCreateHost} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="create-first_name">First Name</Label>
                    <Input
                      id="create-first_name"
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="create-last_name">Last Name</Label>
                    <Input
                      id="create-last_name"
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="create-email">Email</Label>
                    <Input
                      id="create-email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    id="is_active_create"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                  <Label htmlFor="is_active_create">Active</Label>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Textarea
                    id="address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pets">Pets</Label>
                  <Input
                    id="pets"
                    value={formData.pets}
                    onChange={(e) => setFormData({ ...formData, pets: e.target.value })}
                    placeholder="e.g., 2 cats, 1 dog"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="rate_per_student_per_night">Rate per Student per Night (£)</Label>
                  <Input
                    id="rate_per_student_per_night"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.rate_per_student_per_night || ''}
                    onChange={(e) => setFormData({ ...formData, rate_per_student_per_night: parseFloat(e.target.value) || 0 })}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="shared_bed_capacity">Shared Bed Capacity</Label>
                    <Input
                      id="shared_bed_capacity"
                      type="number"
                      min="0"
                      value={formData.shared_bed_capacity || ''}
                      onChange={(e) => setFormData({ ...formData, shared_bed_capacity: parseInt(e.target.value) || 0 })}
                      onFocus={(e) => e.target.select()}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="single_bed_capacity">Single Bed Capacity</Label>
                    <Input
                      id="single_bed_capacity"
                      type="number"
                      min="0"
                      value={formData.single_bed_capacity || ''}
                      onChange={(e) => setFormData({ ...formData, single_bed_capacity: parseInt(e.target.value) || 0 })}
                      onFocus={(e) => e.target.select()}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Preferred Locations</Label>
                  <div className="grid grid-cols-2 gap-2 border rounded-md p-3 max-h-48 overflow-y-auto">
                    {AVAILABLE_LOCATIONS.map((location) => (
                      <div key={location} className="flex items-center space-x-2">
                        <Checkbox
                          id={`location-create-${location}`}
                          checked={formData.preferred_locations.includes(location)}
                          onCheckedChange={() => toggleLocation(location)}
                        />
                        <Label htmlFor={`location-create-${location}`} className="text-sm font-normal cursor-pointer">
                          {location}
                        </Label>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Select one or more locations
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="preferred_gender_create">Preferred Student Gender</Label>
                  <Select
                    value={formData.preferred_gender}
                    onValueChange={(v) => setFormData({ ...formData, preferred_gender: v as 'boys' | 'girls' | 'either' })}
                  >
                    <SelectTrigger id="preferred_gender_create">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="boys">Boys</SelectItem>
                      <SelectItem value="girls">Girls</SelectItem>
                      <SelectItem value="either">Either</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create Host</Button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader className="p-3 sm:p-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base sm:text-lg">All Hosts ({filteredHosts.length})</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  {locationFilter === 'all' && !searchQuery
                    ? 'Complete list' 
                    : locationFilter === 'not_set'
                      ? 'Without locations'
                      : searchQuery
                        ? `"${searchQuery}"`
                        : `In ${locationFilter}`}
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-4">
              <div className="relative flex-1 sm:min-w-[200px] sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full sm:w-[120px] h-9 text-sm">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                <Select value={locationFilter} onValueChange={setLocationFilter}>
                  <SelectTrigger className="w-full sm:w-[150px] h-9 text-sm">
                    <SelectValue placeholder="Location" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="not_set">Not Set</SelectItem>
                    {AVAILABLE_LOCATIONS.map((location) => (
                      <SelectItem key={location} value={location}>
                        {location}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-6 pt-0">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="cursor-pointer select-none hover:bg-muted/50" onClick={() => handleSort('full_name')}>
                    <span className="flex items-center">Host<SortIcon field="full_name" /></span>
                  </TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="cursor-pointer select-none hover:bg-muted/50" onClick={() => handleSort('locations')}>
                    <span className="flex items-center">Locations<SortIcon field="locations" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer select-none hover:bg-muted/50" onClick={() => handleSort('bed_capacity')}>
                    <span className="flex items-center">Bed Capacity<SortIcon field="bed_capacity" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer select-none hover:bg-muted/50" onClick={() => handleSort('status')}>
                    <span className="flex items-center">Status<SortIcon field="status" /></span>
                  </TableHead>
                  <TableHead className="cursor-pointer select-none hover:bg-muted/50" onClick={() => handleSort('last_sign_in')}>
                    <span className="flex items-center">Last Login<SortIcon field="last_sign_in" /></span>
                  </TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredHosts.map((host) => (
                  <TableRow key={host.id}>
                    <TableCell>
                      <div>
                        <button
                          onClick={() => setBookingHistoryHost(host)}
                          className="font-medium text-foreground hover:text-primary hover:underline text-left cursor-pointer"
                        >
                          {host.full_name}
                        </button>
                        <p className="text-sm text-muted-foreground flex items-center">
                          <Mail className="mr-1 h-3 w-3" />
                          {host.email}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {host.phone && (
                          <p className="text-sm flex items-center">
                            <Phone className="mr-1 h-3 w-3" />
                            {host.phone}
                          </p>
                        )}
                        {host.address && (
                          <p className="text-sm flex items-center">
                            <MapPin className="mr-1 h-3 w-3" />
                            {host.address}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {host.preferred_locations && host.preferred_locations.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {host.preferred_locations.slice(0, 2).map((loc) => (
                            <Badge key={loc} variant="outline" className="text-xs">{loc}</Badge>
                          ))}
                          {host.preferred_locations.length > 2 && (
                            <Badge variant="outline" className="text-xs">+{host.preferred_locations.length - 2}</Badge>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">Not set</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 text-sm">
                        <div className="flex items-center">
                          <span className="text-muted-foreground mr-1">Single:</span>
                          <span className="font-medium">{host.single_bed_capacity || 0}</span>
                        </div>
                        <div className="flex items-center">
                          <span className="text-muted-foreground mr-1">Shared:</span>
                          <span className="font-medium">{host.shared_bed_capacity || 0}</span>
                        </div>
                        <div className="flex items-center">
                          <span className="text-muted-foreground mr-1">Gender:</span>
                          <span className="font-medium capitalize">{host.preferred_gender || 'either'}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={host.is_active ? "default" : "secondary"}>
                        {host.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {lastSignIns[host.user_id] ? (
                        <span className="text-sm" title={new Date(lastSignIns[host.user_id] as string).toLocaleString()}>
                          {new Date(lastSignIns[host.user_id] as string).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">Never</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button variant="outline" size="sm" onClick={() => setBookingHistoryHost(host)} title="View Bookings">
                          <BookOpen className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEditDialog(host)} title="Edit">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setLoginAsHost(host)} title="Log in as this host">
                          <LogIn className="h-4 w-4" />
                        </Button>
                        
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant={host.is_active ? "outline" : "default"} size="sm" title={host.is_active ? "Disable" : "Enable"}>
                              <Power className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>{host.is_active ? 'Disable Host' : 'Enable Host'}</AlertDialogTitle>
                              <AlertDialogDescription>
                                {host.is_active ? `Disable ${host.full_name}? They won't receive bookings.` : `Enable ${host.full_name}? They'll receive bookings again.`}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleToggleHostStatus(host)}>
                                {host.is_active ? 'Disable' : 'Enable'}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="sm" title="Delete">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Host</AlertDialogTitle>
                              <AlertDialogDescription>
                                Delete {host.full_name}? This cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteHost(host.id)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filteredHosts.map((host) => (
              <Card key={host.id} className="overflow-hidden">
                <CardContent className="p-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0 flex-1">
                      <button
                        onClick={() => setBookingHistoryHost(host)}
                        className="font-medium text-sm truncate hover:text-primary hover:underline text-left cursor-pointer"
                      >
                        {host.full_name}
                      </button>
                      <p className="text-xs text-muted-foreground truncate">{host.email}</p>
                    </div>
                    <Badge variant={host.is_active ? "default" : "secondary"} className="text-xs shrink-0">
                      {host.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <span>Single: {host.single_bed_capacity || 0}</span>
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <span>Shared: {host.shared_bed_capacity || 0}</span>
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground col-span-2">
                      <span className="capitalize">Prefers: {host.preferred_gender || 'either'}</span>
                    </div>
                    {host.phone && (
                      <div className="flex items-center gap-1 text-muted-foreground col-span-2">
                        <Phone className="h-3 w-3" />
                        <span className="truncate">{host.phone}</span>
                      </div>
                    )}
                  </div>

                  {host.preferred_locations && host.preferred_locations.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {host.preferred_locations.slice(0, 3).map((loc) => (
                        <Badge key={loc} variant="outline" className="text-[10px]">{loc}</Badge>
                      ))}
                      {host.preferred_locations.length > 3 && (
                        <Badge variant="outline" className="text-[10px]">+{host.preferred_locations.length - 3}</Badge>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setBookingHistoryHost(host)}>
                      <BookOpen className="h-3 w-3" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEditDialog(host)} className="flex-1">
                      <Edit className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLoginAsHost(host)} title="Log in as this host">
                      <LogIn className="h-3 w-3" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant={host.is_active ? "outline" : "default"} size="sm">
                          <Power className="h-3 w-3" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{host.is_active ? 'Disable' : 'Enable'}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {host.is_active ? `Disable ${host.full_name}?` : `Enable ${host.full_name}?`}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleToggleHostStatus(host)}>{host.is_active ? 'Disable' : 'Enable'}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {filteredHosts.length === 0 && (
            <div className="text-center py-6 sm:py-8 text-muted-foreground text-sm">
              {hosts.length === 0 
                ? 'No hosts found. Add one to get started.'
                : 'No hosts match the filter.'}
            </div>
          )}
        </CardContent>
      </Card>
      {/* Log in as host confirmation */}
      <AlertDialog open={!!loginAsHost} onOpenChange={(open) => { if (!open && !loggingInAs) setLoginAsHost(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log in as {loginAsHost?.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You'll see their dashboard exactly as they do, and anything you change is saved to their account.
              A banner stays at the top with a button to switch back to admin. This is recorded in the audit log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loggingInAs}>Cancel</AlertDialogCancel>
            <Button onClick={handleLoginAsHost} disabled={loggingInAs}>
              {loggingInAs ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <LogIn className="h-4 w-4 mr-2" />}
              Log in as host
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Sign-in link result: stays open until the admin closes it */}
      <Dialog open={!!signInResult} onOpenChange={(open) => { if (!open) setSignInResult(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{signInResult?.isNew ? 'Host created' : 'Sign-in link'}</DialogTitle>
            <DialogDescription>
              {signInResult?.sent
                ? `We've emailed ${signInResult?.name} a link to sign in and choose their own password. It went to ${signInResult?.email}.`
                : `The email to ${signInResult?.name} (${signInResult?.email}) couldn't be sent${signInResult?.error ? `: ${signInResult.error}` : ''}.`}
            </DialogDescription>
          </DialogHeader>
          {!signInResult?.sent && signInResult?.link && (
            <div className="space-y-2">
              <Label>Send them this link another way (it works once)</Label>
              <p className="font-mono text-xs select-all break-all bg-muted p-2 rounded">{signInResult.link}</p>
            </div>
          )}
          {!signInResult?.sent && !signInResult?.link && (
            <p className="text-sm text-muted-foreground">
              Try "Send sign-in link" again from the host's details, or ask them to use "Forgot password" on the sign-in page.
            </p>
          )}
          <div className="flex justify-end gap-2">
            {!signInResult?.sent && signInResult?.link && (
              <Button
                variant="outline"
                onClick={async () => {
                  if (!signInResult?.link) return;
                  try {
                    await navigator.clipboard.writeText(signInResult.link);
                    toast({ title: "Copied", description: "Link copied to clipboard" });
                  } catch {
                    toast({ title: "Couldn't copy", description: "Please select the link and copy it", variant: "destructive" });
                  }
                }}
              >
                Copy link
              </Button>
            )}
            <Button onClick={() => setSignInResult(null)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Booking History Dialog */}
      <HostBookingHistory
        hostId={bookingHistoryHost?.user_id || ''}
        hostName={bookingHistoryHost?.full_name || ''}
        isOpen={!!bookingHistoryHost}
        onClose={() => setBookingHistoryHost(null)}
      />
    </div>
  );
};

export default HostManagement;