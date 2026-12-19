-- ============================================================================
-- Migration: Fix Legacy Row Updates Blocked by chameleons_phone_number_e164_check
-- Description:
--   In PostgreSQL, a table CHECK constraint (even NOT VALID) is re-evaluated
--   on EVERY UPDATE of a row, blocking admin/system state changes (such as
--   toggling is_banned, updating coins, specialization, or current_level) on
--   older accounts whose phone_number predates E.164 enforcement.
--   This migration drops the table CHECK constraint and installs a trigger
--   that validates phone_number strictly on INSERT and phone_number changes only.
-- ============================================================================

ALTER TABLE public.chameleons
DROP CONSTRAINT IF EXISTS chameleons_phone_number_e164_check;

CREATE OR REPLACE FUNCTION public.enforce_chameleons_phone_e164()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.phone_number IS DISTINCT FROM OLD.phone_number) THEN
    IF (NEW.phone_number IS NOT NULL AND NEW.phone_number !~ '^\+[1-9][0-9]{6,14}$') THEN
      RAISE EXCEPTION 'Invalid phone_number format: must conform to E.164 (+<country_code><digits>).';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_chameleons_phone_e164 ON public.chameleons;
CREATE TRIGGER trg_enforce_chameleons_phone_e164
BEFORE INSERT OR UPDATE ON public.chameleons
FOR EACH ROW
EXECUTE FUNCTION public.enforce_chameleons_phone_e164();
