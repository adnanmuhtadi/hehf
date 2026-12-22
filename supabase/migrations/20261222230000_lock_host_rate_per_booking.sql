-- Save the host's rate (and area bonus) on each booking they accept, so a
-- later rate change never alters bookings that already exist.
-- Safe to run more than once.

ALTER TABLE public.booking_hosts
  ADD COLUMN IF NOT EXISTS locked_rate numeric(10, 2),
  ADD COLUMN IF NOT EXISTS locked_bonus_per_night numeric(10, 2);

-- A host's bonus for a location: exact name first (ignoring case and
-- spaces), then a partial match, else 0. Same rule as the app.
CREATE OR REPLACE FUNCTION public.host_bonus_for(_host_id uuid, _location text)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT b.bonus_per_night FROM public.host_location_bonuses b
      WHERE b.host_id = _host_id
        AND lower(trim(b.location)) = lower(trim(_location))
      LIMIT 1),
    (SELECT b.bonus_per_night FROM public.host_location_bonuses b
      WHERE b.host_id = _host_id
        AND trim(b.location) <> ''
        AND (position(lower(trim(b.location)) IN lower(trim(_location))) > 0
             OR position(lower(trim(_location)) IN lower(trim(b.location))) > 0)
      LIMIT 1),
    0
  );
$$;

-- Lock the rate when a host says yes. Saying no (or going back to pending)
-- clears it, so saying yes again later uses the rate at that time.
-- Only admins (or the server) can change a locked rate directly.
CREATE OR REPLACE FUNCTION public.lock_booking_host_rate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_admin boolean := auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::app_role);
  loc text;
BEGIN
  IF TG_OP = 'UPDATE' AND NOT is_admin THEN
    NEW.locked_rate := OLD.locked_rate;
    NEW.locked_bonus_per_night := OLD.locked_bonus_per_night;
  ELSIF TG_OP = 'INSERT' AND NOT is_admin THEN
    NEW.locked_rate := NULL;
    NEW.locked_bonus_per_night := NULL;
  END IF;

  IF NEW.response IS DISTINCT FROM 'accepted' THEN
    IF NEW.paid_at IS NULL THEN
      NEW.locked_rate := NULL;
      NEW.locked_bonus_per_night := NULL;
    END IF;
    RETURN NEW;
  END IF;

  -- Only when the host says yes (not on later edits such as marking paid),
  -- so a booking that never had a saved rate doesn't pick up a newer one.
  IF NEW.locked_rate IS NULL
     AND (TG_OP = 'INSERT' OR OLD.response IS DISTINCT FROM 'accepted') THEN
    SELECT COALESCE(p.rate_per_student_per_night, 0) INTO NEW.locked_rate
      FROM public.profiles p WHERE p.user_id = NEW.host_id;
    SELECT b.location INTO loc FROM public.bookings b WHERE b.id = NEW.booking_id;
    NEW.locked_bonus_per_night := public.host_bonus_for(NEW.host_id, loc);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lock_booking_host_rate ON public.booking_hosts;
CREATE TRIGGER lock_booking_host_rate
  BEFORE INSERT OR UPDATE ON public.booking_hosts
  FOR EACH ROW EXECUTE FUNCTION public.lock_booking_host_rate();

-- Save today's rate (22 Dec 2026) on accepted bookings that start that day or later.
-- Stays that started before today are left without a saved rate on purpose:
-- they need the old rate, which isn't stored anywhere, so it is filled in
-- separately.
UPDATE public.booking_hosts bh
   SET locked_rate = COALESCE(p.rate_per_student_per_night, 0),
       locked_bonus_per_night = public.host_bonus_for(bh.host_id, b.location)
  FROM public.profiles p, public.bookings b
 WHERE p.user_id = bh.host_id
   AND b.id = bh.booking_id
   AND bh.response = 'accepted'
   AND bh.locked_rate IS NULL
   AND b.arrival_date >= DATE '2026-12-22';

-- Undo: an earlier version of this file also saved today's rate on stays
-- that started before 22 Dec 2026. Clear those, unless already paid.
UPDATE public.booking_hosts bh
   SET locked_rate = NULL,
       locked_bonus_per_night = NULL
  FROM public.bookings b
 WHERE b.id = bh.booking_id
   AND b.arrival_date < DATE '2026-12-22'
   AND bh.paid_at IS NULL
   AND bh.locked_rate IS NOT NULL;
