import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CalendarIcon, Edit, Trash2, ArrowLeft, Users, MapPin, Globe, Bed, Filter, ArrowUpDown, ArrowUp, ArrowDown, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { fetchAwayDatesForHosts } from "@/hooks/useAwayDates";
import { isAwayDuring } from "@/lib/awayDates";
import { toast } from "@/hooks/use-toast";
import { useLocations } from "@/hooks/useLocations";
import { preserveScrollPosition } from "@/lib/preserveScroll";
import { datesProblem } from "@/lib/bookingRules";
import { cancelAndEmailBeforeDelete, confirmNoDateClash } from "@/lib/bookingNotify";
import BookingHostAuditLog from "@/components/BookingHostAuditLog";
import BookingCostSummary from "@/components/BookingCostSummary";

interface Booking {
  id: string;
  booking_reference: string;
  arrival_date: string;
  departure_date: string;
  number_of_nights: number;
  location: string;
  country_of_students: string;
  number_of_students: number;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  bed_type: "single_beds_only" | "shared_beds";
  notes?: string;
  created_at: string;
  updated_at: string;
}

interface BookingHost {
  id: string;
  host_id: string;
  response: "pending" | "accepted" | "declined";
  students_assigned: number;
  responded_at: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  paid_at?: string | null;
  paid_amount?: number | null;
  locked_rate?: number | null;
  locked_bonus_per_night?: number | null;
  profiles: {
    full_name: string;
    email: string;
    phone?: string;
    rate_per_student_per_night?: number;
    single_bed_capacity?: number;
    shared_bed_capacity?: number;
  };
}

interface BookingDetailsViewProps {
  bookingId: string;
  onBack: () => void;
  onBookingUpdated?: () => void;
}

const BookingDetailsView = ({ bookingId, onBack, onBookingUpdated }: BookingDetailsViewProps) => {
  const [booking, setBooking] = useState<Booking | null>(null);
  const { names: AVAILABLE_LOCATIONS } = useLocations();
  const [bookingHosts, setBookingHosts] = useState<BookingHost[]>([]);
  const [hostLocationBonuses, setHostLocationBonuses] = useState<Array<{ host_id: string; location: string; bonus_per_night: number }>>([]);
  const [auditKey, setAuditKey] = useState(0);
  const [awayHostIds, setAwayHostIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [showAcceptedOnly, setShowAcceptedOnly] = useState(false);
  const [timestampSort, setTimestampSort] = useState<"asc" | "desc" | null>(null);
  const [editLoading, setEditLoading] = useState(false);

  const [editBooking, setEditBooking] = useState({
    arrival_date: undefined as Date | undefined,
    departure_date: undefined as Date | undefined,
    location: "",
    country_of_students: "",
    number_of_students: 1,
    bed_type: "single_beds_only" as "single_beds_only" | "shared_beds",
    notes: "",
  });

  // Calculate nights automatically for edit form
  const calculateNights = (arrival: Date | undefined, departure: Date | undefined): number => {
    if (!arrival || !departure) return 0;
    const diffTime = Math.abs(departure.getTime() - arrival.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const editNights = calculateNights(editBooking.arrival_date, editBooking.departure_date);

  useEffect(() => {
    if (bookingId) {
      fetchBookingDetails();
    }
  }, [bookingId]);

  const fetchBookingDetails = async (preserveScroll = false) => {
    if (!bookingId) return;
    const restoreScroll = preserveScroll ? preserveScrollPosition() : undefined;
    if (!preserveScroll) setLoading(true);
    try {
      // Fetch booking details
      const { data: bookingData, error: bookingError } = await supabase
        .from("bookings")
        .select("*")
        .eq("id", bookingId)
        .single();

      if (bookingError) throw bookingError;
      setBooking(bookingData);

      // Initialize edit form with current data
      setEditBooking({
        arrival_date: new Date(bookingData.arrival_date),
        departure_date: new Date(bookingData.departure_date),
        location: bookingData.location,
        country_of_students: bookingData.country_of_students,
        number_of_students: bookingData.number_of_students,
        bed_type: bookingData.bed_type || "single_beds_only",
        notes: bookingData.notes || "",
      });

      // Fetch assigned hosts
      const { data: hostsData, error: hostsError } = await supabase
        .from("booking_hosts")
        .select(
          `
          *,
          profiles (
            full_name,
            email,
            phone,
            rate_per_student_per_night,
            single_bed_capacity,
            shared_bed_capacity
          )
        `,
        )
        .eq("booking_id", bookingId);

      if (hostsError) throw hostsError;

      const hostIds = (hostsData || []).map((host) => host.host_id);
      if (hostIds.length > 0) {
        const { data: bonusData, error: bonusError } = await supabase
          .from("host_location_bonuses")
          .select("host_id, location, bonus_per_night")
          .in("host_id", hostIds);
        if (bonusError) throw bonusError;
        setHostLocationBonuses(bonusData || []);
        const away = await fetchAwayDatesForHosts(hostIds);
        setAwayHostIds(
          new Set(
            hostIds.filter((id) =>
              isAwayDuring(away.get(id) || [], bookingData.arrival_date, bookingData.departure_date),
            ),
          ),
        );
      } else {
        setHostLocationBonuses([]);
        setAwayHostIds(new Set());
      }
      
      // Sort hosts: accepted first (by responded_at), then pending, then declined
      const sortedHosts = (hostsData || []).sort((a, b) => {
        // Priority: accepted > pending > declined
        const responsePriority = { accepted: 0, pending: 1, declined: 2 };
        const aPriority = responsePriority[a.response as keyof typeof responsePriority] ?? 3;
        const bPriority = responsePriority[b.response as keyof typeof responsePriority] ?? 3;
        
        if (aPriority !== bPriority) return aPriority - bPriority;
        
        // For same response type, sort by responded_at (earliest first)
        if (a.responded_at && b.responded_at) {
          return new Date(a.responded_at).getTime() - new Date(b.responded_at).getTime();
        }
        if (a.responded_at) return -1;
        if (b.responded_at) return 1;
        return 0;
      });
      
      setBookingHosts(sortedHosts);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to fetch booking details",
      });
      onBack();
    } finally {
      setLoading(false);
      restoreScroll?.();
    }
  };

  const handleApprove = async (assignmentId: string) => {
    const restoreScroll = preserveScrollPosition();
    try {
      const { data: userData } = await supabase.auth.getUser();
      const approvedAt = new Date().toISOString();
      const { error } = await supabase
        .from("booking_hosts")
        .update({ approved_at: approvedAt, approved_by: userData.user?.id })
        .eq("id", assignmentId);
      if (error) throw error;
      toast({ title: "Approved", description: "Host acceptance approved. The host will be notified." });
      setAuditKey((k) => k + 1);
      setBookingHosts((prev) =>
        prev.map((h) => (h.id === assignmentId ? { ...h, approved_at: approvedAt, approved_by: userData.user?.id } : h)),
      );
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.message });
    } finally {
      restoreScroll();
    }
  };

  const handleRemoveHost = async (assignmentId: string, hostName: string) => {
    const restoreScroll = preserveScrollPosition();
    try {
      const respondedAt = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from("booking_hosts")
        .update({
          response: "declined",
          responded_at: respondedAt,
          students_assigned: 0,
          approved_at: null,
          approved_by: null,
        })
        .eq("id", assignmentId)
        .select("host_id")
        .single();
      if (error) throw error;

      if (updated?.host_id && bookingId) {
        const { data: userData } = await supabase.auth.getUser();
        await supabase.from("booking_host_audit").insert({
          booking_id: bookingId,
          host_id: updated.host_id,
          action: "removed_by_admin",
          details: `${hostName} was removed from this booking by an admin and marked as "Can't host"`,
          performed_by: userData.user?.id ?? null,
        });
      }

      toast({
        title: "Removed",
        description: `${hostName} has been removed from this booking. It will show on their dashboard as "Can't host".`,
      });
      setAuditKey((k) => k + 1);
      setBookingHosts((prev) =>
        prev.map((h) =>
          h.id === assignmentId
            ? { ...h, response: "declined", responded_at: respondedAt, students_assigned: 0, approved_at: null, approved_by: null }
            : h,
        ),
      );
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.message });
    } finally {
      restoreScroll();
    }
  };

  const handleUpdateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBooking.arrival_date || !editBooking.departure_date || !booking) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select both arrival and departure dates",
      });
      return;
    }
    const detailsDatesProblem = datesProblem(editBooking.arrival_date, editBooking.departure_date);
    if (detailsDatesProblem) {
      toast({ variant: "destructive", title: "Error", description: detailsDatesProblem });
      return;
    }

    const newArrival = editBooking.arrival_date.toISOString().split("T")[0];
    const newDeparture = editBooking.departure_date.toISOString().split("T")[0];
    const datesMoved = newArrival !== booking.arrival_date || newDeparture !== booking.departure_date;
    if (datesMoved && booking.status !== "cancelled" && !(await confirmNoDateClash(booking.id, newArrival, newDeparture))) {
      return;
    }

    setEditLoading(true);
    try {
      const updateData = {
        arrival_date: editBooking.arrival_date.toISOString().split("T")[0],
        departure_date: editBooking.departure_date.toISOString().split("T")[0],
        location: editBooking.location,
        country_of_students: editBooking.country_of_students,
        number_of_students: editBooking.number_of_students,
        bed_type: editBooking.bed_type,
        notes: editBooking.notes,
      };

      const { error } = await supabase.from("bookings").update(updateData).eq("id", booking.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Booking updated successfully",
      });

      setIsEditOpen(false);
      fetchBookingDetails(true);
      onBookingUpdated?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message,
      });
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteBooking = async () => {
    if (!booking) return;

    const restoreScroll = preserveScrollPosition();
    try {
      // Tell accepted hosts first, while the booking still exists.
      await cancelAndEmailBeforeDelete(booking.id, booking.status);
      const { error } = await supabase.from("bookings").delete().eq("id", booking.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Booking deleted successfully",
      });

      onBack();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message,
      });
    } finally {
      restoreScroll();
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "confirmed":
        return "default";
      case "pending":
        return "secondary";
      case "cancelled":
        return "destructive";
      case "completed":
        return "outline";
      default:
        return "secondary";
    }
  };

  const getResponseBadgeVariant = (response: string) => {
    switch (response) {
      case "accepted":
        return "default";
      case "declined":
        return "destructive";
      case "pending":
        return "secondary";
      default:
        return "secondary";
    }
  };

  if (loading) {
    return <div className="text-center py-8">Loading booking details...</div>;
  }

  if (!booking) {
    return <div className="text-center py-8">Booking not found</div>;
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <Button variant="outline" size="sm" onClick={onBack} className="w-fit">
            <ArrowLeft className="mr-1 sm:mr-2 h-4 w-4" />
            <span className="text-xs sm:text-sm">Back to Bookings</span>
          </Button>
          <div>
            <h2 className="text-lg sm:text-2xl font-bold">Booking Details</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">{booking.booking_reference}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Edit className="mr-1 sm:mr-2 h-4 w-4" />
                <span className="text-xs sm:text-sm">Edit</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-base sm:text-lg">Edit Booking</DialogTitle>
                <DialogDescription className="text-xs sm:text-sm">Update the booking details</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleUpdateBooking} className="space-y-3 sm:space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="edit-location" className="text-xs sm:text-sm">Location</Label>
                    <Select
                      value={editBooking.location}
                      onValueChange={(value) => setEditBooking({ ...editBooking, location: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select location" />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABLE_LOCATIONS.map((location) => (
                          <SelectItem key={location} value={location}>
                            {location}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="edit-country" className="text-xs sm:text-sm">Country of Students</Label>
                    <Input
                      id="edit-country"
                      value={editBooking.country_of_students}
                      onChange={(e) => setEditBooking({ ...editBooking, country_of_students: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label className="text-xs sm:text-sm">Arrival Date</Label>
                    <Input
                      type="date"
                      value={editBooking.arrival_date ? editBooking.arrival_date.toISOString().split("T")[0] : ""}
                      onChange={(e) => setEditBooking({ ...editBooking, arrival_date: e.target.value ? new Date(e.target.value) : undefined })}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1 sm:space-y-2">
                    <Label className="text-xs sm:text-sm">Departure Date</Label>
                    <Input
                      type="date"
                      value={editBooking.departure_date ? editBooking.departure_date.toISOString().split("T")[0] : ""}
                      onChange={(e) => setEditBooking({ ...editBooking, departure_date: e.target.value ? new Date(e.target.value) : undefined })}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label htmlFor="edit-students" className="text-xs sm:text-sm">Students</Label>
                    <Input
                      id="edit-students"
                      type="number"
                      min="1"
                      value={editBooking.number_of_students}
                      onChange={(e) =>
                        setEditBooking({ ...editBooking, number_of_students: parseInt(e.target.value) || 1 })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:space-y-2">
                    <Label className="text-xs sm:text-sm">Bed Type</Label>
                    <Select
                      value={editBooking.bed_type}
                      onValueChange={(value: "single_beds_only" | "shared_beds") =>
                        setEditBooking({ ...editBooking, bed_type: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select bed type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single_beds_only">Single Beds</SelectItem>
                        <SelectItem value="shared_beds">Shared Beds</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:space-y-2 col-span-2 sm:col-span-1">
                    <Label className="text-xs sm:text-sm">Nights</Label>
                    <Input type="number" value={editNights} disabled className="bg-muted" />
                  </div>
                </div>

                <div className="space-y-1 sm:space-y-2">
                  <Label htmlFor="edit-notes" className="text-xs sm:text-sm">Notes</Label>
                  <Textarea
                    id="edit-notes"
                    value={editBooking.notes}
                    onChange={(e) => setEditBooking({ ...editBooking, notes: e.target.value })}
                    rows={2}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsEditOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={editLoading}>
                    {editLoading ? "Updating..." : "Update Booking"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Trash2 className="mr-1 sm:mr-2 h-4 w-4" />
                <span className="text-xs sm:text-sm">Delete</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="w-[90vw] max-w-md">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-base">Delete Booking</AlertDialogTitle>
                <AlertDialogDescription className="text-sm">
                  Are you sure you want to delete this booking? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-row gap-2">
                <AlertDialogCancel className="flex-1 m-0">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteBooking}
                  className="flex-1 m-0 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Booking Information */}
      <Card>
        <CardHeader className="p-3 sm:p-6 pb-2 sm:pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm sm:text-base">Booking Information</CardTitle>
            <Badge variant={getStatusBadgeVariant(booking.status)} className="text-xs">{booking.status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-6 pt-0">
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            <div className="flex items-start gap-2 sm:gap-3">
              <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Location</Label>
                <p className="text-xs sm:text-sm font-medium truncate">{booking.location}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 sm:gap-3">
              <Globe className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Country</Label>
                <p className="text-xs sm:text-sm font-medium truncate">{booking.country_of_students}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 sm:gap-3">
              <Users className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Students</Label>
                <p className="text-xs sm:text-sm font-medium">
                  {booking.number_of_students}
                  {(() => {
                    const totalCapacity = bookingHosts
                      .filter((h) => h.response === "accepted")
                      .reduce((sum, h) => {
                        const capacity = booking.bed_type === "shared_beds"
                          ? h.profiles.shared_bed_capacity || 0
                          : h.profiles.single_bed_capacity || 0;
                        return sum + capacity;
                      }, 0);
                    return totalCapacity > 0 ? (
                      <span className="text-muted-foreground text-[10px] sm:text-xs"> ({totalCapacity} hosted)</span>
                    ) : null;
                  })()}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 sm:gap-3">
              <Bed className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Bed Type</Label>
                <p className="text-xs sm:text-sm font-medium">
                  {booking.bed_type === "shared_beds" ? "Shared" : "Single"}
                </p>
              </div>
            </div>
            <div>
              <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Arrival</Label>
              <p className="text-xs sm:text-sm font-medium">{format(new Date(booking.arrival_date), "MMM d, yyyy")}</p>
            </div>
            <div>
              <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Departure</Label>
              <p className="text-xs sm:text-sm font-medium">{format(new Date(booking.departure_date), "MMM d, yyyy")}</p>
            </div>
            <div>
              <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Duration</Label>
              <p className="text-xs sm:text-sm font-medium">{booking.number_of_nights} nights</p>
            </div>
            {booking.notes && (
              <div className="col-span-2 sm:col-span-full">
                <Label className="text-[10px] sm:text-sm font-medium text-muted-foreground">Notes</Label>
                <p className="text-xs sm:text-sm mt-1">{booking.notes}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <BookingCostSummary
        nights={booking.number_of_nights || calculateNights(new Date(booking.arrival_date), new Date(booking.departure_date))}
        location={booking.location}
        hosts={bookingHosts}
        locationBonuses={hostLocationBonuses}
      />

      {/* Host Assignments */}
      <Card>
        <CardHeader className="p-3 sm:p-6 pb-2 sm:pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
              <Users className="h-4 w-4 sm:h-5 sm:w-5" />
              Host Assignments ({showAcceptedOnly ? bookingHosts.filter(h => h.response === "accepted").length : bookingHosts.length})
            </CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="accepted-filter" className="text-xs text-muted-foreground flex items-center gap-1">
                <Filter className="h-3 w-3" />
                Accepted only
              </Label>
              <Switch
                id="accepted-filter"
                checked={showAcceptedOnly}
                onCheckedChange={setShowAcceptedOnly}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-6 pt-0">
          {(() => {
            let filteredHosts = showAcceptedOnly 
              ? bookingHosts.filter(h => h.response === "accepted")
              : bookingHosts;
            
            // Apply timestamp sorting if set
            if (timestampSort) {
              filteredHosts = [...filteredHosts].sort((a, b) => {
                if (!a.responded_at && !b.responded_at) return 0;
                if (!a.responded_at) return timestampSort === "asc" ? 1 : -1;
                if (!b.responded_at) return timestampSort === "asc" ? -1 : 1;
                const diff = new Date(a.responded_at).getTime() - new Date(b.responded_at).getTime();
                return timestampSort === "asc" ? diff : -diff;
              });
            }

            const toggleTimestampSort = () => {
              if (timestampSort === null) setTimestampSort("asc");
              else if (timestampSort === "asc") setTimestampSort("desc");
              else setTimestampSort(null);
            };
            
            return filteredHosts.length > 0 ? (
              <div className="overflow-x-auto -mx-3 sm:mx-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Host</TableHead>
                      <TableHead className="text-xs hidden sm:table-cell">Contact</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead 
                        className="text-xs cursor-pointer hover:bg-muted/50 transition-colors"
                        onClick={toggleTimestampSort}
                      >
                        <div className="flex items-center gap-1">
                          Responded
                          {timestampSort === null && <ArrowUpDown className="h-3 w-3 text-muted-foreground" />}
                          {timestampSort === "asc" && <ArrowUp className="h-3 w-3" />}
                          {timestampSort === "desc" && <ArrowDown className="h-3 w-3" />}
                        </div>
                      </TableHead>
                      <TableHead className="text-xs text-right">Can Host</TableHead>
                      <TableHead className="text-xs text-right">Approval</TableHead>
                      <TableHead className="text-xs text-right">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredHosts.map((hostAssignment, index) => (
                      <TableRow key={hostAssignment.id}>
                        <TableCell className="py-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-xs sm:text-sm">{hostAssignment.profiles.full_name}</span>
                            {hostAssignment.response === "accepted" && index === 0 && !timestampSort && (
                              <Badge variant="secondary" className="text-[10px] shrink-0">1st</Badge>
                            )}
                            {awayHostIds.has(hostAssignment.host_id) && (
                              <Badge
                                variant="outline"
                                className="text-[10px] shrink-0 border-muted-foreground/40 text-muted-foreground"
                                title="This host has marked themselves as away during this booking"
                              >
                                Away
                              </Badge>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground sm:hidden">{hostAssignment.profiles.email}</p>
                        </TableCell>
                        <TableCell className="py-2 hidden sm:table-cell">
                          <p className="text-xs text-muted-foreground">{hostAssignment.profiles.email}</p>
                          {hostAssignment.profiles.phone && (
                            <p className="text-xs text-muted-foreground">{hostAssignment.profiles.phone}</p>
                          )}
                        </TableCell>
                        <TableCell className="py-2">
                          <Badge variant={getResponseBadgeVariant(hostAssignment.response)} className="text-[10px] sm:text-xs">
                            {hostAssignment.response}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2 text-xs text-muted-foreground">
                          {hostAssignment.responded_at && hostAssignment.response !== "pending" 
                            ? format(new Date(hostAssignment.responded_at), "MMM d, yyyy h:mm a")
                            : "-"
                          }
                        </TableCell>
                        <TableCell className="py-2 text-right">
                          {hostAssignment.response === "accepted" && hostAssignment.students_assigned > 0 ? (
                            <Badge variant="outline" className="text-[10px] sm:text-xs">
                              {hostAssignment.students_assigned} student{hostAssignment.students_assigned !== 1 ? 's' : ''}
                            </Badge>
                          ) : hostAssignment.response === "accepted" ? (
                            <span className="text-xs text-muted-foreground">-</span>
                          ) : "-"}
                        </TableCell>
                        <TableCell className="py-2 text-right">
                          {hostAssignment.response === "accepted" ? (
                            hostAssignment.approved_at ? (
                              <div className="flex flex-col items-end gap-1">
                                <Badge className="bg-green-600 text-white text-[10px] sm:text-xs">
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                  Approved
                                </Badge>
                                {hostAssignment.paid_at && (
                                  <Badge variant="outline" className="border-green-600 text-green-700 text-[10px]">
                                    Paid{hostAssignment.paid_amount != null ? ` £${Number(hostAssignment.paid_amount).toFixed(2)}` : ""}
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[10px] sm:text-xs border-green-600 text-green-700 hover:bg-green-50 dark:hover:bg-green-950/30"
                                onClick={() => handleApprove(hostAssignment.id)}
                              >
                                <ShieldCheck className="h-3 w-3 mr-1" />
                                Approve
                              </Button>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 text-right">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                aria-label={`Remove ${hostAssignment.profiles.full_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="max-w-[95vw] sm:max-w-md">
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove host from booking?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will remove {hostAssignment.profiles.full_name} from this booking. The booking will still appear on their dashboard, marked as "Can't host". Any approval will be revoked.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => handleRemoveHost(hostAssignment.id, hostAssignment.profiles.full_name)}
                                >
                                  Remove
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-4 sm:py-8 text-xs sm:text-sm">
                {showAcceptedOnly ? "No accepted hosts yet" : "No hosts assigned yet"}
              </p>
            );
          })()}
        </CardContent>
      </Card>

      <BookingHostAuditLog bookingId={bookingId} refreshKey={auditKey} />
    </div>
  );
};

export default BookingDetailsView;
