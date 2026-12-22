-- Locations: a short code (used at the start of new booking references),
-- and a safe way for admins to rename a location everywhere it's used.

-- 1. Short code, e.g. HAR for Harrow. 2 to 5 capital letters or digits, unique.
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS code text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'locations_code_format') THEN
    ALTER TABLE public.locations
      ADD CONSTRAINT locations_code_format CHECK (code IS NULL OR code ~ '^[A-Z0-9]{2,5}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS locations_code_key ON public.locations (code) WHERE code IS NOT NULL;

-- 2. Rename a location and update bookings, host areas and area bonuses in one go.
CREATE OR REPLACE FUNCTION public.rename_location(_id uuid, _new_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_name text;
  new_name text := btrim(coalesce(_new_name, ''));
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only admins can rename locations';
  END IF;
  IF new_name = '' THEN
    RAISE EXCEPTION 'The name can''t be empty';
  END IF;

  SELECT name INTO old_name FROM public.locations WHERE id = _id FOR UPDATE;
  IF old_name IS NULL THEN
    RAISE EXCEPTION 'Location not found';
  END IF;
  IF old_name = new_name THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.locations WHERE lower(name) = lower(new_name) AND id <> _id) THEN
    RAISE EXCEPTION 'A location with that name already exists';
  END IF;

  -- Don't send hosts "Booking changed" alerts for a rename.
  PERFORM set_config('hehf.renaming_location', 'on', true);

  UPDATE public.locations SET name = new_name WHERE id = _id;
  UPDATE public.bookings SET location = new_name WHERE location = old_name;
  UPDATE public.host_location_bonuses SET location = new_name WHERE location = old_name;
  UPDATE public.profiles
     SET preferred_locations = array_replace(preferred_locations, old_name, new_name)
   WHERE old_name = ANY(preferred_locations);

  PERFORM set_config('hehf.renaming_location', 'off', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rename_location(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_location(uuid, text) TO authenticated;

-- 3. Same as before, but quiet during a rename.
CREATE OR REPLACE FUNCTION public.notify_hosts_booking_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('hehf.renaming_location', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF NEW.arrival_date IS NOT DISTINCT FROM OLD.arrival_date
     AND NEW.departure_date IS NOT DISTINCT FROM OLD.departure_date
     AND NEW.location IS NOT DISTINCT FROM OLD.location THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, booking_id)
  SELECT bh.host_id,
         'Booking changed',
         'Booking ' || NEW.booking_reference || ' has changed: now ' || NEW.location || ', '
           || to_char(NEW.arrival_date, 'DD Mon') || ' to ' || to_char(NEW.departure_date, 'DD Mon YYYY')
           || '. Please check you can still host.',
         'booking',
         NEW.id
    FROM public.booking_hosts bh
   WHERE bh.booking_id = NEW.id AND bh.response = 'accepted';

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_hosts_booking_changed() FROM PUBLIC, anon, authenticated;
