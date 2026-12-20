-- Raise the IDE per-file content limit to 10 MB and account quota to 20 MB.

ALTER TABLE public.ide_files
    DROP CONSTRAINT IF EXISTS ide_files_content_size_chk;

ALTER TABLE public.ide_files
    ADD CONSTRAINT ide_files_content_size_chk
    CHECK (octet_length(content) <= 10485760);

CREATE OR REPLACE FUNCTION public.ide_files_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_total BIGINT;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            RAISE EXCEPTION 'IDE file id is immutable.' USING ERRCODE = '42501';
        END IF;
        IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
            RAISE EXCEPTION 'IDE file owner is immutable.' USING ERRCODE = '42501';
        END IF;
    END IF;

    NEW.name := btrim(NEW.name);

    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text, 0));

    SELECT COALESCE(SUM(octet_length(content) + octet_length(stdin)), 0)
    INTO v_total
    FROM public.ide_files
    WHERE owner_id = NEW.owner_id
      AND id <> NEW.id;

    IF v_total + octet_length(NEW.content) + octet_length(NEW.stdin) > 20971520 THEN
        RAISE EXCEPTION 'IDE storage quota exceeded (20 MB per account).' USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        NEW.updated_at := timezone('utc'::text, now());
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ide_files_before_write() FROM PUBLIC, anon, authenticated;
