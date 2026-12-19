-- ============================================================================
-- Migration: Enforce E.164 Phone Format on public.chameleons (Trigger-Based)
-- Description:
--   Replaces any table-level CHECK constraint (which blocks updates to unrelated
--   columns like is_banned/coins on historical non-E.164 rows) with a column-
--   scoped BEFORE INSERT OR UPDATE trigger.
--   Enforces strict E.164 format (+<country_code><digits>) ONLY on new inserts
--   or when phone_number itself is modified.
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
