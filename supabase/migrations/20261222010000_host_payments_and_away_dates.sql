-- Host payments and host away dates. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Payments: admins mark a host's booking as paid.
--    paid_amount keeps the amount paid at that moment, so later rate changes
--    don't change what was paid.
-- ---------------------------------------------------------------------------
ALTER TABLE public.booking_hosts
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_by uuid,
  ADD COLUMN IF NOT EXISTS paid_amount numeric(10, 2);

-- Only admins (or the server) can set payment details. A host can't change
-- their answer or student count once they've been paid.
CREATE OR REPLACE FUNCTION public.protect_booking_host_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.paid_at := NULL;
    NEW.paid_by := NULL;
    NEW.paid_amount := NULL;
    RETURN NEW;
  END IF;

  NEW.paid_at := OLD.paid_at;
  NEW.paid_by := OLD.paid_by;
  NEW.paid_amount := OLD.paid_amount;

  IF OLD.paid_at IS NOT NULL AND (
       NEW.response IS DISTINCT FROM OLD.response
       OR COALESCE(NEW.students_assigned, 0) IS DISTINCT FROM COALESCE(OLD.students_assigned, 0)
     ) THEN
    RAISE EXCEPTION 'You have already been paid for this booking. Please contact the HEHF team to change it.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_booking_host_payment ON public.booking_hosts;
CREATE TRIGGER protect_booking_host_payment
  BEFORE INSERT OR UPDATE ON public.booking_hosts
  FOR EACH ROW EXECUTE FUNCTION public.protect_booking_host_payment();

-- Tell the host in the bell when they've been paid.
CREATE OR REPLACE FUNCTION public.notify_host_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ref text;
BEGIN
  IF NEW.paid_at IS NOT NULL AND OLD.paid_at IS NULL THEN
    SELECT booking_reference INTO ref FROM public.bookings WHERE id = NEW.booking_id;
    INSERT INTO public.notifications (user_id, title, message, type, booking_id)
    VALUES (
      NEW.host_id,
      'Payment sent',
      'You have been paid'
        || COALESCE(' £' || to_char(NEW.paid_amount, 'FM999999990.00'), '')
        || ' for booking ' || COALESCE(ref, '') || '.',
      'booking',
      NEW.booking_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_host_paid ON public.booking_hosts;
CREATE TRIGGER notify_host_paid
  AFTER UPDATE OF paid_at ON public.booking_hosts
  FOR EACH ROW EXECUTE FUNCTION public.notify_host_paid();

-- ---------------------------------------------------------------------------
-- 2. Away dates: hosts block out days they can't host.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.host_away_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT host_away_dates_end_after_start CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS host_away_dates_host_idx ON public.host_away_dates (host_id, end_date);

ALTER TABLE public.host_away_dates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Hosts manage their own away dates" ON public.host_away_dates;
CREATE POLICY "Hosts manage their own away dates" ON public.host_away_dates
  FOR ALL TO authenticated
  USING (host_id = auth.uid())
  WITH CHECK (host_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage all away dates" ON public.host_away_dates;
CREATE POLICY "Admins manage all away dates" ON public.host_away_dates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- New-booking bell notification: skip hosts who are away for those dates.
CREATE OR REPLACE FUNCTION public.notify_hosts_new_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, booking_id)
  SELECT p.user_id,
         'New Booking Available',
         'A new booking (' || NEW.booking_reference || ') is available in ' || NEW.location || ' for '
           || NEW.number_of_students || ' students from ' || NEW.country_of_students || '.',
         'booking',
         NEW.id
    FROM public.profiles p
   WHERE p.role = 'host'
     AND p.is_active = true
     AND EXISTS (
       SELECT 1 FROM unnest(COALESCE(p.preferred_locations, '{}')) loc
        WHERE lower(trim(loc)) = lower(trim(NEW.location))
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.host_away_dates a
        WHERE a.host_id = p.user_id
          AND a.start_date < NEW.departure_date
          AND a.end_date >= NEW.arrival_date
     );
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. The "no overlapping stays" check only needs to run when a host says yes
--    (or a row moves to another booking). Before, it also ran when an admin
--    marked a row as paid, which could fail on old overlapping data.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_overlapping_host_acceptance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_arrival date;
  new_departure date;
  conflict_ref text;
BEGIN
  IF NEW.response IS DISTINCT FROM 'accepted' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.response = 'accepted'
     AND OLD.booking_id = NEW.booking_id
     AND OLD.host_id = NEW.host_id THEN
    RETURN NEW;
  END IF;

  SELECT arrival_date, departure_date
    INTO new_arrival, new_departure
  FROM public.bookings
  WHERE id = NEW.booking_id;

  IF new_arrival IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT b.booking_reference
    INTO conflict_ref
  FROM public.booking_hosts bh
  JOIN public.bookings b ON b.id = bh.booking_id
  WHERE bh.host_id = NEW.host_id
    AND bh.response = 'accepted'
    AND bh.booking_id <> NEW.booking_id
    AND b.status <> 'cancelled'
    AND b.arrival_date < new_departure
    AND b.departure_date > new_arrival
  LIMIT 1;

  IF conflict_ref IS NOT NULL THEN
    RAISE EXCEPTION 'You have already accepted booking % for overlapping dates. Decline it first before accepting another.', conflict_ref
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
