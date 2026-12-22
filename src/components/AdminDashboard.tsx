import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Users, Calendar, BookOpen, LogOut, Upload, MapPin, Mail, PoundSterling } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { useUrlParam } from '@/hooks/useUrlParam';

const ADMIN_TABS = ['bookings', 'calendar', 'hosts', 'payments', 'locations', 'emails', 'import'] as const;
type AdminTab = (typeof ADMIN_TABS)[number];
import BookingManagement from '@/components/BookingManagement';
import BookingDetailsView from '@/components/BookingDetailsView';
import BookingCalendar from '@/components/BookingCalendar';
import HostManagement from '@/components/HostManagement';
import BulkUserImport from '@/components/BulkUserImport';
import LocationManagement from '@/components/LocationManagement';
import EmailLogsManagement from '@/components/EmailLogsManagement';
import HostPayments from '@/components/HostPayments';
import NotificationDropdown from '@/components/NotificationDropdown';
const AdminDashboard = () => {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { stats } = useDashboardStats();
  // Kept in the page address so Refresh and Back keep your place
  const [activeTab, setTab] = useUrlParam<AdminTab>('tab', 'bookings', ADMIN_TABS);
  const [bookingParam, setBookingParam] = useUrlParam<string>('booking', '');
  const selectedBookingId = activeTab === 'bookings' && bookingParam ? bookingParam : null;
  const bookingView: 'list' | 'details' = selectedBookingId ? 'details' : 'list';
  const setActiveTab = (tab: string) => setTab(tab as AdminTab, ['booking']);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const handleViewBooking = (bookingId: string) => {
    setBookingParam(bookingId);
    window.scrollTo({ top: 0 });
  };

  const handleBackToBookings = () => {
    setBookingParam(null);
  };

  const handleBookingUpdated = () => {
    // Refresh stats when booking is updated
    // The stats hook will automatically refetch
  };

  const dashboardStats = [
    { title: 'Total Bookings', value: stats.loading ? '...' : stats.totalBookings.toString(), icon: BookOpen },
    { title: 'Active Hosts', value: stats.loading ? '...' : stats.activeHosts.toString(), icon: Users },
    { title: 'Pending Responses', value: stats.loading ? '...' : stats.pendingResponses.toString(), icon: Calendar },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-40">
        <div className="container mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-bold text-foreground truncate">Admin Dashboard</h1>
              <p className="text-xs sm:text-sm text-muted-foreground truncate">Welcome, {profile?.full_name}</p>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <NotificationDropdown />
              <Button variant="outline" size="sm" onClick={handleSignOut} className="shrink-0">
                <LogOut className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {/* Stats Overview - Compact on mobile */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 md:gap-6 mb-4 sm:mb-8">
          {dashboardStats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <Card key={index} className="overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-2 sm:p-4 pb-1 sm:pb-2">
                  <CardTitle className="text-[10px] sm:text-sm font-medium text-muted-foreground truncate pr-1">
                    {stat.title}
                  </CardTitle>
                  <Icon className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground shrink-0" />
                </CardHeader>
                <CardContent className="p-2 sm:p-4 pt-0">
                  <div className="text-lg sm:text-2xl font-bold text-foreground">{stat.value}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Main Content Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <TabsList className="inline-flex w-auto min-w-full md:grid md:w-full md:grid-cols-7">
              <TabsTrigger value="bookings" className="whitespace-nowrap text-xs sm:text-sm">Bookings</TabsTrigger>
              <TabsTrigger value="calendar" className="whitespace-nowrap text-xs sm:text-sm">Calendar</TabsTrigger>
              <TabsTrigger value="hosts" className="whitespace-nowrap text-xs sm:text-sm">Hosts</TabsTrigger>
              <TabsTrigger value="payments" className="whitespace-nowrap text-xs sm:text-sm">
                <PoundSterling className="h-3 w-3 mr-1" />
                Payments
              </TabsTrigger>
              <TabsTrigger value="locations" className="whitespace-nowrap text-xs sm:text-sm">
                <MapPin className="h-3 w-3 mr-1" />
                Locations
              </TabsTrigger>
              <TabsTrigger value="emails" className="whitespace-nowrap text-xs sm:text-sm">
                <Mail className="h-3 w-3 mr-1" />
                Emails
              </TabsTrigger>
              <TabsTrigger value="import" className="whitespace-nowrap text-xs sm:text-sm">
                <Upload className="h-3 w-3 mr-1" />
                Import
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="bookings" className="mt-4 sm:mt-6">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Booking Management</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Manage student bookings and host assignments
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                {bookingView === 'list' ? (
                  <BookingManagement onViewBooking={handleViewBooking} />
                ) : selectedBookingId ? (
                  <BookingDetailsView 
                    bookingId={selectedBookingId} 
                    onBack={handleBackToBookings}
                    onBookingUpdated={handleBookingUpdated}
                  />
                ) : null}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="calendar" className="mt-4 sm:mt-6">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Calendar View</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  View bookings by date
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <BookingCalendar />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="hosts" className="mt-4 sm:mt-6">
            <HostManagement />
          </TabsContent>

          <TabsContent value="payments" className="mt-4 sm:mt-6">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Host Payments</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  What each host is owed for approved bookings. Mark them as paid once you've sent the money.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <HostPayments />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="locations" className="mt-4 sm:mt-6">
            <LocationManagement />
          </TabsContent>

          <TabsContent value="emails" className="mt-4 sm:mt-6">
            <EmailLogsManagement />
          </TabsContent>

          <TabsContent value="import" className="mt-4 sm:mt-6">
            <BulkUserImport />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminDashboard;