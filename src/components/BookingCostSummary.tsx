import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { calculateBookingCost } from "@/lib/bookingCost";
import { PoundSterling } from "lucide-react";

interface CostHost {
  id: string;
  host_id: string;
  response: "pending" | "accepted" | "declined";
  students_assigned: number;
  /** Rate and bonus saved when the host said yes; used over today's rate. */
  locked_rate?: number | null;
  locked_bonus_per_night?: number | null;
  profiles: {
    full_name: string;
    rate_per_student_per_night?: number;
  };
}

interface HostLocationBonus {
  host_id: string;
  location: string;
  bonus_per_night: number;
}

interface BookingCostSummaryProps {
  nights: number;
  location: string;
  hosts: CostHost[];
  locationBonuses: HostLocationBonus[];
}

const BookingCostSummary = ({ nights, location, hosts, locationBonuses }: BookingCostSummaryProps) => {
  const getBonusPerNight = (hostId: string) => {
    const normalizedLocation = location.trim().toLowerCase();
    const hostBonuses = locationBonuses.filter((bonus) => bonus.host_id === hostId);
    const exactMatch = hostBonuses.find(
      (bonus) => bonus.location.trim().toLowerCase() === normalizedLocation,
    );
    const partialMatch = hostBonuses.find((bonus) => {
      const bonusLocation = bonus.location.trim().toLowerCase();
      return normalizedLocation.includes(bonusLocation) || bonusLocation.includes(normalizedLocation);
    });

    return (exactMatch || partialMatch)?.bonus_per_night || 0;
  };

  const hostCosts = hosts
    .filter((host) => host.response === "accepted" && host.students_assigned > 0)
    .map((host) => {
      const hasLocked = host.locked_rate !== null && host.locked_rate !== undefined;
      const rate = hasLocked ? Number(host.locked_rate) || 0 : host.profiles.rate_per_student_per_night || 0;
      const bonusPerNight = hasLocked ? Number(host.locked_bonus_per_night) || 0 : getBonusPerNight(host.host_id);
      const cost = calculateBookingCost({
        ratePerStudentPerNight: rate,
        students: host.students_assigned,
        nights,
        locationBonusPerNight: bonusPerNight,
      });

      return { host, rate, bonusPerNight, cost };
    });

  const totalStudents = hostCosts.reduce((sum, item) => sum + item.host.students_assigned, 0);
  const totalBonus = hostCosts.reduce((sum, item) => sum + item.cost.locationBonus, 0);
  const totalCost = hostCosts.reduce((sum, item) => sum + item.cost.total, 0);

  return (
    <Card>
      <CardHeader className="p-3 sm:p-6 pb-2 sm:pb-4">
        <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
          <PoundSterling className="h-4 w-4 sm:h-5 sm:w-5" />
          Booking Cost
        </CardTitle>
      </CardHeader>
      <CardContent className="p-3 sm:p-6 pt-0">
        {hostCosts.length === 0 ? (
          <p className="text-xs sm:text-sm text-muted-foreground py-2">
            No cost yet. Assign students to an accepted host to see the booking total.
          </p>
        ) : (
          <div className="space-y-2">
            {hostCosts.map(({ host, rate, bonusPerNight, cost }) => (
              <div
                key={host.id}
                className="flex items-start justify-between gap-3 rounded-lg bg-muted/40 p-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-xs sm:text-sm">{host.profiles.full_name}</p>
                  <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
                    {host.students_assigned} student{host.students_assigned === 1 ? "" : "s"} × {nights} night{nights === 1 ? "" : "s"} × £{rate.toFixed(2)} per student per night
                  </p>
                  {bonusPerNight > 0 && (
                    <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                      + £{bonusPerNight.toFixed(2)} location bonus × {nights} night{nights === 1 ? "" : "s"}
                    </p>
                  )}
                </div>
                <p className="font-semibold text-sm sm:text-base shrink-0">£{cost.total.toFixed(2)}</p>
              </div>
            ))}

            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3 sm:p-4">
              <div>
                <p className="font-semibold text-sm sm:text-base">Total booking cost</p>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                  {totalStudents} student{totalStudents === 1 ? "" : "s"} across {hostCosts.length} host{hostCosts.length === 1 ? "" : "s"}
                  {totalBonus > 0 ? ` · includes £${totalBonus.toFixed(2)} bonuses` : ""}
                </p>
              </div>
              <p className="text-xl sm:text-2xl font-bold text-primary shrink-0">£{totalCost.toFixed(2)}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default BookingCostSummary;
