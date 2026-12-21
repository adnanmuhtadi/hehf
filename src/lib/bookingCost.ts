export interface BookingCostInput {
  ratePerStudentPerNight: number;
  students: number;
  nights: number;
  locationBonusPerNight?: number;
}

export interface BookingCost {
  baseCost: number;
  locationBonus: number;
  total: number;
}

/** Calculate one host's booking cost using their saved nightly student rate. */
export function calculateBookingCost({
  ratePerStudentPerNight,
  students,
  nights,
  locationBonusPerNight = 0,
}: BookingCostInput): BookingCost {
  const baseCost = ratePerStudentPerNight * students * nights;
  const locationBonus = locationBonusPerNight * nights;

  return {
    baseCost,
    locationBonus,
    total: baseCost + locationBonus,
  };
}
