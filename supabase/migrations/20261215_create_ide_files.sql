-- ============================================================================
-- Chameleon IDE - Private cloud workspace + read-only sharing
--
-- Storage model:
--   * Every code file and Jupyter notebook (.ipynb JSON) is stored as TEXT in
--     public.ide_files. Keeping content as text supports every language while
--     still letting the API validate notebook JSON before saving.
--   * Every row has its own UUID primary key and an owner_id taken from the
--     authenticated user (never from the client).
--   * Direct table access is owner-only through RLS. Anonymous users have no
--     table privileges at all. Shared files are read through token-gated
--     SECURITY DEFINER functions that only expose whitelisted columns.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ide_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.chameleons(auth_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    stdin TEXT NOT NULL DEFAULT '',
    share_enabled BOOLEAN NOT NULL DEFAULT false,
    share_token UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT ide_files_name_length_chk CHECK (char_length(name) BETWEEN 1 AND 80),
    CONSTRAINT ide_files_name_trimmed_chk CHECK (name = btrim(name)),
    CONSTRAINT ide_files_name_no_slash_chk CHECK (position('/' in name) = 0 AND position(chr(92) in name) = 0),
    CONSTRAINT ide_files_name_no_control_chk CHECK (name !~ '[[:cntrl:]]'),
    CONSTRAINT ide_files_name_not_dots_chk CHECK (name NOT IN ('.', '..')),
    CONSTRAINT ide_files_content_size_chk CHECK (octet_length(content) <= 2097152),
    CONSTRAINT ide_files_stdin_size_chk CHECK (octet_length(stdin) <= 16384),
    CONSTRAINT ide_files_share_state_chk CHECK (
        (share_enabled = true AND share_token IS NOT NULL)
        OR (share_enabled = false AND share_token IS NULL)
    ),
    CONSTRAINT ide_files_share_token_key UNIQUE (share_token)
);

CREATE UNIQUE INDEX IF NOT EXISTS ide_files_owner_name_lower_idx
    ON public.ide_files (owner_id, lower(name));

CREATE INDEX IF NOT EXISTS ide_files_owner_updated_idx
    ON public.ide_files (owner_id, updated_at DESC);

-- Row Level Security: every direct table operation belongs to the owner.
ALTER TABLE public.ide_files ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ide_files FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ide_files TO authenticated;
GRANT ALL ON TABLE public.ide_files TO service_role;

DROP POLICY IF EXISTS "ide_files_select_own" ON public.ide_files;
CREATE POLICY "ide_files_select_own" ON public.ide_files
    FOR SELECT TO authenticated
    USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS "ide_files_insert_own" ON public.ide_files;
CREATE POLICY "ide_files_insert_own" ON public.ide_files
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS "ide_files_update_own" ON public.ide_files;
CREATE POLICY "ide_files_update_own" ON public.ide_files
    FOR UPDATE TO authenticated
    USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
    WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS "ide_files_delete_own" ON public.ide_files;
CREATE POLICY "ide_files_delete_own" ON public.ide_files
    FOR DELETE TO authenticated
    USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

-- Write hook:
--   * Prevents changing row identity or ownership.
--   * Normalizes names and timestamps.
--   * Enforces a hard 10 MB per-account quota at the database level so a
--     direct PostgREST call cannot bypass API limits. A per-owner advisory
--     lock prevents concurrent writes from racing past the quota.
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

    IF v_total + octet_length(NEW.content) + octet_length(NEW.stdin) > 10485760 THEN
        RAISE EXCEPTION 'IDE storage quota exceeded (10 MB per account).' USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        NEW.updated_at := timezone('utc'::text, now());
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ide_files_before_write() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_ide_files_before_write ON public.ide_files;
CREATE TRIGGER tr_ide_files_before_write
BEFORE INSERT OR UPDATE ON public.ide_files
FOR EACH ROW
EXECUTE FUNCTION public.ide_files_before_write();

-- Atomic workspace save used by PUT /api/ide/files.
-- Runs as the authenticated caller (SECURITY INVOKER), so RLS and the quota
-- trigger are enforced inside the same transaction. Deletion + upsert either
-- both succeed or both roll back.
CREATE OR REPLACE FUNCTION public.save_ide_workspace(
    p_files JSONB,
    p_deleted_ids UUID[]
)
RETURNS SETOF public.ide_files
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_file JSONB;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated.' USING ERRCODE = '28000';
    END IF;

    IF p_files IS NULL OR jsonb_typeof(p_files) <> 'array' THEN
        RAISE EXCEPTION 'Invalid files payload.' USING ERRCODE = '22023';
    END IF;

    IF jsonb_array_length(p_files) > 100 THEN
        RAISE EXCEPTION 'Too many files.' USING ERRCODE = '54000';
    END IF;

    IF p_deleted_ids IS NOT NULL THEN
        DELETE FROM public.ide_files
        WHERE owner_id = v_uid
          AND id = ANY(p_deleted_ids);
    END IF;

    FOR v_file IN SELECT value FROM jsonb_array_elements(p_files)
    LOOP
        INSERT INTO public.ide_files AS f (id, owner_id, name, content, stdin)
        VALUES (
            (v_file ->> 'id')::UUID,
            v_uid,
            v_file ->> 'name',
            COALESCE(v_file ->> 'content', ''),
            COALESCE(v_file ->> 'stdin', '')
        )
        ON CONFLICT (id) DO UPDATE
        SET name = EXCLUDED.name,
            content = EXCLUDED.content,
            stdin = EXCLUDED.stdin
        WHERE f.owner_id = v_uid;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'IDE file not found or not owned by caller.' USING ERRCODE = '42501';
        END IF;
    END LOOP;

    RETURN QUERY
    SELECT *
    FROM public.ide_files
    WHERE owner_id = v_uid
    ORDER BY created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.save_ide_workspace(JSONB, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_ide_workspace(JSONB, UUID[]) TO authenticated;

-- Enable / revoke a view-only link for the caller's own file.
-- The token is generated server-side and never reused after revocation.
CREATE OR REPLACE FUNCTION public.set_ide_file_share(
    p_file_id UUID,
    p_enabled BOOLEAN
)
RETURNS TABLE (out_file_id UUID, out_share_enabled BOOLEAN, out_share_token UUID)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated.' USING ERRCODE = '28000';
    END IF;

    IF p_enabled IS NULL THEN
        RAISE EXCEPTION 'Invalid share state.' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    UPDATE public.ide_files AS f
    SET share_enabled = p_enabled,
        share_token = CASE
            WHEN p_enabled THEN COALESCE(f.share_token, gen_random_uuid())
            ELSE NULL
        END
    WHERE f.id = p_file_id
      AND f.owner_id = v_uid
    RETURNING f.id, f.share_enabled, f.share_token;
END;
$$;

REVOKE ALL ON FUNCTION public.set_ide_file_share(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_ide_file_share(UUID, BOOLEAN) TO authenticated;

-- Public read-only lookup for a shared file. Requires the exact random share
-- token and an enabled share; returns only whitelisted file fields (no owner
-- identity, no private fields). Anonymous table access stays fully revoked.
CREATE OR REPLACE FUNCTION public.get_shared_ide_file(p_token UUID)
RETURNS TABLE (
    name TEXT,
    content TEXT,
    stdin TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT f.name, f.content, f.stdin, f.created_at, f.updated_at
    FROM public.ide_files AS f
    WHERE f.share_enabled = true
      AND f.share_token = p_token
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_shared_ide_file(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_ide_file(UUID) TO anon, authenticated, service_role;
