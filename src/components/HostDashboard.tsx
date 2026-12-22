import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BookOpen, LogOut, HelpCircle, LifeBuoy, LayoutDashboard, CalendarDays, User as UserIcon, AlertTriangle } from 'lucide-react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { useHostStats } from '@/hooks/useHostStats';
import { useUrlParam } from '@/hooks/useUrlParam';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import HostBookings from '@/components/HostBookings';
import HostCalendar from '@/components/HostCalendar';
import ProfileSettings from '@/components/ProfileSettings';
import HostBookingActions from '@/components/HostBookingActions';
import NotificationDropdown from '@/components/NotificationDropdown';
import OnboardingTour from '@/components/OnboardingTour';
import HostHelpCenter from '@/components/HostHelpCenter';
import AddToCalendarButton from '@/components/AddToCalendarButton';

const HOST_TABS = ['overview', 'bookings', 'calendar', 'profile', 'help'] as const;

const money = (n: number) =>
  `£${n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
const shortDate = (d: string) => format(parseISO(d), 'd MMM');
const daysUntil = (d: string) => {
  const days = differenceInCalendarDays(parseISO(d), new Date());
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
};

const StatTile = ({ label, value, hint, loading, highlight }: { label: string; value: number; hint: string; loading: boolean; highlight?: boolean }) => (
  <Card>
    <CardContent className="p-3 sm:p-5">
      <p className="text-xs sm:text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl sm:text-3xl font-bold ${highlight && value > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-foreground'}`}>
        {loading ? '...' : value}
      </p>
      <p className="mt-1 hidden sm:block text-xs text-muted-foreground">{hint}</p>
    </CardContent>
  </Card>
);

const MoneyTile = ({ label, value, hint, loading, className, valueClassName }: { label: string; value: number; hint: string; loading: boolean; className: string; valueClassName: string }) => (
  <div className={`rounded-lg px-3.5 py-3 sm:px-4 sm:py-3.5 flex sm:block items-center justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <p className="text-sm">{label}</p>
      <p className="text-xs opacity-90 sm:hidden">{hint}</p>
    </div>
    <p className={`text-xl sm:text-2xl font-bold sm:mt-1 ${valueClassName}`}>{loading ? '...' : money(value)}</p>
    <p className="hidden sm:block text-xs opacity-90 mt-0.5">{hint}</p>
  </div>
);

const HostDashboard = () => {
  const { user, profile, signOut, refreshProfile, impersonation, stopImpersonation } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  // Kept in the page address so Refresh and Back keep your place
  const [activeTab, setTab] = useUrlParam('tab', 'overview', HOST_TABS);
  const setActiveTab = (tab: string) => setTab(tab as (typeof HOST_TABS)[number]);
  const [locationFilter, setLocationFilter] = useState<string>('preferred');
  const { stats, refetchStats } = useHostStats();
  const confirmedTotal = stats.paymentsReceived + stats.confirmedFutureEarnings;

  const scrollToAvailable = () => {
    document.getElementById('available-bookings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const [showTour, setShowTour] = useState(false);

  // Show tour for first-time users
  useEffect(() => {
    // Don't pop the first-run tour for an admin viewing the account.
    if (profile && !profile.has_completed_tour && !profile.must_reset_password && !impersonation) {
      setShowTour(true);
    }
  }, [profile, impersonation]);

  const handleTourComplete = async (disableTour: boolean) => {
    setShowTour(false);
    
    // An admin replaying the tour shouldn't mark it done for the host.
    if (disableTour && user && !impersonation) {
      try {
        // Same safe RPC as the profile form; a direct update can be
        // rejected by RLS for hosts with an empty phone or rate.
        await supabase.rpc('update_own_profile', { _has_completed_tour: true });
        
        refreshProfile();
      } catch (error) {
        console.error('Error updating tour status:', error);
      }
    }
  };

  const handleRestartTour = () => {
    setShowTour(true);
  };

  const handleSignOut = async () => {
    if (impersonation) {
      // While viewing as a host, this button switches back instead.
      const { error } = await stopImpersonation();
      if (error) {
        toast({ title: 'Signed out', description: error, variant: 'destructive' });
        navigate('/auth');
      }
      return;
    }
    await signOut();
    navigate('/');
  };


  return (
    <div className="min-h-screen bg-background">
      {/* Onboarding Tour */}
      <OnboardingTour isVisible={showTour} onComplete={handleTourComplete} />

      {/* Header */}
      <header className="bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60 border-b border-border sticky top-0 z-40">
        <div className="container mx-auto px-3 sm:px-4 py-2.5 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="text-base sm:text-2xl font-bold text-foreground truncate leading-tight">Host Dashboard</h1>
              <p className="text-[11px] sm:text-sm text-muted-foreground truncate">Welcome, {profile?.full_name}</p>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <div data-tour="notifications">
                <NotificationDropdown />
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleRestartTour}
                title="Take a tour"
                className="h-9 w-9"
              >
                <HelpCircle className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={handleSignOut} className={`h-9 px-2 sm:px-3 ${impersonation ? 'border-amber-500 text-amber-700 hover:bg-amber-50' : ''}`} title={impersonation ? 'Switch back to your admin account' : undefined}>
                <LogOut className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">{impersonation ? 'Back to admin' : 'Sign Out'}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Tabs strip — sticky under the header */}
        <div className="container mx-auto px-3 sm:px-4 pb-2 sm:pb-3">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-5 h-auto p-1 bg-muted/60">
              <TabsTrigger value="overview" data-tour="overview-tab" className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 py-2 sm:py-1.5 text-[11px] sm:text-sm">
                <LayoutDashboard className="h-4 w-4 shrink-0" />
                <span className="leading-none">Overview</span>
              </TabsTrigger>
              <TabsTrigger value="bookings" data-tour="bookings-tab" className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 py-2 sm:py-1.5 text-[11px] sm:text-sm relative">
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="leading-none">Bookings</span>
              </TabsTrigger>
              <TabsTrigger value="calendar" data-tour="calendar-tab" className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 py-2 sm:py-1.5 text-[11px] sm:text-sm">
                <CalendarDays className="h-4 w-4 shrink-0" />
                <span className="leading-none">Calendar</span>
              </TabsTrigger>
              <TabsTrigger value="profile" data-tour="profile-tab" className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 py-2 sm:py-1.5 text-[11px] sm:text-sm">
                <UserIcon className="h-4 w-4 shrink-0" />
                <span className="leading-none">Profile</span>
              </TabsTrigger>
              <TabsTrigger value="help" className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 py-2 sm:py-1.5 text-[11px] sm:text-sm">
                <LifeBuoy className="h-4 w-4 shrink-0" />
                <span className="leading-none">Help</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsContent value="overview" className="mt-0 sm:mt-2">
            <div className="space-y-4 sm:space-y-6">
              {/* Waiting for an answer */}
              {stats.awaitingAnswer > 0 && (
                <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/20">
                  <CardContent className="p-3 sm:p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="hidden sm:flex h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-900/40 items-center justify-center shrink-0">
                        <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-semibold text-amber-900 dark:text-amber-200">
                          {stats.awaitingAnswer} booking{stats.awaitingAnswer !== 1 ? 's are' : ' is'} waiting for your answer
                        </p>
                        {stats.firstAwaitingArrival && (
                          <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 mt-0.5">
                            Tell us if you can host. The first one starts on {shortDate(stats.firstAwaitingArrival)}.
                          </p>
                        )}
                      </div>
                      <Button className="h-11 sm:h-10" onClick={scrollToAvailable}>
                        Respond now
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Booking numbers */}
              <section className="space-y-2 sm:space-y-3" data-tour="quick-stats">
                <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wide text-muted-foreground">Your bookings</h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  <StatTile label="Waiting for your answer" value={stats.awaitingAnswer} loading={stats.loading} hint="In your areas, not on days you're away" highlight />
                  <StatTile label="Confirmed bookings" value={stats.confirmedBookings} loading={stats.loading} hint="Approved by HEHF, not finished yet" />
                  <StatTile label="Upcoming arrivals" value={stats.upcomingArrivals} loading={stats.loading} hint="Confirmed stays that haven't started" />
                  <StatTile label="Students hosted" value={stats.studentsHosted} loading={stats.loading} hint="From stays you've finished" />
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                {/* Earnings */}
                <Card className="lg:col-span-2" data-tour="earnings-widget">
                  <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
                    <CardTitle className="text-base sm:text-lg">Your earnings</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                      <MoneyTile
                        label="Payments received"
                        value={stats.paymentsReceived}
                        loading={stats.loading}
                        hint="Paid into your account"
                        className="bg-green-50 dark:bg-green-950/30 text-green-800 dark:text-green-300"
                        valueClassName="text-green-700 dark:text-green-400"
                      />
                      <MoneyTile
                        label="Confirmed future earnings"
                        value={stats.confirmedFutureEarnings}
                        loading={stats.loading}
                        hint="Approved stays not paid yet"
                        className="bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300"
                        valueClassName="text-primary"
                      />
                      <MoneyTile
                        label="Potential earnings"
                        value={stats.potentialEarnings}
                        loading={stats.loading}
                        hint="From open bookings in your areas"
                        className="border border-dashed border-border bg-muted/30 text-muted-foreground"
                        valueClassName="text-foreground"
                      />
                    </div>
                    {confirmedTotal > 0 && (
                      <div className="space-y-2">
                        <div
                          className="flex h-2.5 sm:h-3 rounded-full overflow-hidden bg-muted"
                          role="img"
                          aria-label={`${money(stats.paymentsReceived)} received out of ${money(confirmedTotal)} confirmed in total`}
                        >
                          <div className="bg-green-600" style={{ width: `${(stats.paymentsReceived / confirmedTotal) * 100}%` }} />
                          <div className="bg-blue-500" style={{ width: `${(stats.confirmedFutureEarnings / confirmedTotal) * 100}%` }} />
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-green-600" />Received {money(stats.paymentsReceived)}</span>
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-500" />Still to come {money(stats.confirmedFutureEarnings)}</span>
                          <span className="font-semibold text-foreground">Total confirmed {money(confirmedTotal)}</span>
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {profile?.rate_per_student_per_night
                        ? `Your rate is £${Number(profile.rate_per_student_per_night).toFixed(2)} per student per night, plus any area bonus. Bookings you've already said yes to keep the rate they were agreed at.`
                        : 'Your nightly rate hasn\'t been set yet. Please contact the HEHF team.'}
                    </p>
                  </CardContent>
                </Card>

                {/* Next arrival */}
                <Card>
                  <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
                    <CardTitle className="text-base sm:text-lg">Next arrival</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
                    {stats.loading ? (
                      <p className="text-sm text-muted-foreground">Loading...</p>
                    ) : stats.nextArrival ? (
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-14 sm:h-16 sm:w-[60px] rounded-lg bg-primary text-primary-foreground flex flex-col items-center justify-center shrink-0">
                            <span className="text-[11px] font-semibold uppercase">{format(parseISO(stats.nextArrival.arrival), 'MMM')}</span>
                            <span className="text-xl sm:text-2xl font-bold leading-none">{format(parseISO(stats.nextArrival.arrival), 'd')}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold">{daysUntil(stats.nextArrival.arrival)}</p>
                            <p className="text-sm text-muted-foreground truncate">Booking {stats.nextArrival.reference}</p>
                          </div>
                        </div>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Where</dt><dd className="font-medium text-right">{stats.nextArrival.location}</dd></div>
                          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Students</dt><dd className="font-medium text-right">{stats.nextArrival.students}{stats.nextArrival.country ? ` from ${stats.nextArrival.country}` : ''}</dd></div>
                          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Stay</dt><dd className="font-medium text-right">{shortDate(stats.nextArrival.arrival)} – {shortDate(stats.nextArrival.departure)}, {stats.nextArrival.nights} night{stats.nextArrival.nights !== 1 ? 's' : ''}</dd></div>
                          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">You'll earn</dt><dd className="font-bold text-green-700 dark:text-green-400">{money(stats.nextArrival.earnings)}</dd></div>
                        </dl>
                        <div className="grid grid-cols-2 gap-2">
                          <AddToCalendarButton
                            className="w-full"
                            stay={{
                              reference: stats.nextArrival.reference,
                              arrival: stats.nextArrival.arrival,
                              departure: stats.nextArrival.departure,
                              location: stats.nextArrival.location,
                              students: stats.nextArrival.students,
                              country: stats.nextArrival.country,
                              nights: stats.nextArrival.nights,
                            }}
                          />
                          <Button variant="outline" className="w-full" onClick={() => setActiveTab('calendar')}>
                            View calendar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No confirmed stays coming up yet. Say yes to a booking below and we'll confirm it.</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Available Bookings */}
              <div id="available-bookings" className="scroll-mt-32" data-tour="available-bookings">
                <Card>
                  <CardHeader className="p-3 sm:p-6">
                    <CardTitle className="text-base sm:text-lg">Available Bookings</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      Review and respond to assignments
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6 pt-0">
                    <HostBookingActions
                      locationFilter={locationFilter}
                      onLocationFilterChange={setLocationFilter}
                      onResponseUpdate={refetchStats}
                    />
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="bookings" className="mt-0 sm:mt-2">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">My Bookings</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  View and respond to assignments
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <HostBookings onResponseUpdate={refetchStats} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="calendar" className="mt-0 sm:mt-2">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">My Calendar</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Your bookings and the days you're away
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <HostCalendar />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="profile" className="mt-0 sm:mt-2">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Profile Settings</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Manage your account
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <ProfileSettings />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="help" className="mt-0 sm:mt-2">
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                  <LifeBuoy className="h-5 w-5 text-primary" />
                  Help & FAQ
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Understand your dashboard and get support
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 sm:p-6 pt-0">
                <HostHelpCenter />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default HostDashboard;