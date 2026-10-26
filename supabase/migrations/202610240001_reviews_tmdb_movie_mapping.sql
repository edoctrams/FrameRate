
-- ============================================================================
-- Frame Rate: Fix reviews_movie_id_fkey (TMDB ID -> internal movies.id)
-- ============================================================================

-- 1. Add the TMDB identifier without changing existing catalogue IDs.
ALTER TABLE public.movies
ADD COLUMN IF NOT EXISTS tmdb_id bigint;

-- 2. Prevent duplicate mappings for the same TMDB ID and media type.
CREATE UNIQUE INDEX IF NOT EXISTS movies_tmdb_id_type_key
ON public.movies (tmdb_id, type)
WHERE tmdb_id IS NOT NULL;

-- 3. Map a TMDB title to its internal movies.id.
CREATE OR REPLACE FUNCTION public.frame_rate_ensure_movie(
  p_tmdb_id bigint,
  p_type text,
  p_title text,
  p_year integer DEFAULT NULL,
  p_rating numeric DEFAULT NULL,
  p_genre text[] DEFAULT NULL,
  p_duration text DEFAULT NULL,
  p_platform text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_poster text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id bigint;
  v_type text := COALESCE(NULLIF(TRIM(p_type), ''), 'Movie');
  v_title text := COALESCE(NULLIF(TRIM(p_title), ''), 'Unknown Title');
BEGIN
  IF p_tmdb_id IS NULL THEN
    RAISE EXCEPTION 'A TMDB ID is required';
  END IF;

  IF v_type NOT IN ('Movie', 'Series') THEN
    RAISE EXCEPTION
      'Invalid movie type: %. Expected Movie or Series.', v_type;
  END IF;

  -- The movies.year column is NOT NULL.
  IF p_year IS NULL THEN
    RAISE EXCEPTION
      'A release year is required to register this title';
  END IF;

  -- A mapping already exists for this TMDB title.
  SELECT id INTO v_id
  FROM public.movies
  WHERE tmdb_id = p_tmdb_id
    AND type = v_type
  LIMIT 1;

  IF v_id IS NOT NULL THEN
    -- Fill missing optional metadata; preserve existing values.
    UPDATE public.movies
    SET poster = COALESCE(poster, p_poster),
        description = COALESCE(description, p_description),
        duration = COALESCE(duration, p_duration),
        platform = COALESCE(platform, p_platform),
        genre = CASE
          WHEN cardinality(genre) = 0
            THEN COALESCE(p_genre, ARRAY[]::text[])
          ELSE genre
        END
    WHERE id = v_id;

    RETURN v_id;
  END IF;

  -- Reuse a seeded catalogue row with the same title, year and type.
  SELECT id INTO v_id
  FROM public.movies
  WHERE tmdb_id IS NULL
    AND type = v_type
    AND lower(title) = lower(v_title)
    AND year = p_year
  ORDER BY id
  LIMIT 1;

  IF v_id IS NOT NULL THEN
    BEGIN
      UPDATE public.movies
      SET tmdb_id = p_tmdb_id
      WHERE id = v_id;

      RETURN v_id;
    EXCEPTION WHEN unique_violation THEN
      -- Another request may have registered the title concurrently.
      SELECT id INTO v_id
      FROM public.movies
      WHERE tmdb_id = p_tmdb_id
        AND type = v_type
      LIMIT 1;

      IF v_id IS NOT NULL THEN
        RETURN v_id;
      END IF;

      RAISE;
    END;
  END IF;

  -- Insert a new catalogue row using the identity-generated ID.
  INSERT INTO public.movies (
    tmdb_id,
    type,
    title,
    year,
    rating,
    genre,
    duration,
    platform,
    description,
    poster
  )
  VALUES (
    p_tmdb_id,
    v_type,
    v_title,
    p_year,
    COALESCE(p_rating, 0),
    COALESCE(p_genre, ARRAY[]::text[]),
    p_duration,
    p_platform,
    p_description,
    p_poster
  )
  ON CONFLICT (tmdb_id, type)
    WHERE tmdb_id IS NOT NULL
  DO UPDATE SET tmdb_id = EXCLUDED.tmdb_id
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- 4. Restrict function execution to authenticated users.
REVOKE ALL ON FUNCTION public.frame_rate_ensure_movie(
  bigint, text, text, integer, numeric, text[], text, text, text, text
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.frame_rate_ensure_movie(
  bigint, text, text, integer, numeric, text[], text, text, text, text
) FROM anon;

GRANT EXECUTE ON FUNCTION public.frame_rate_ensure_movie(
  bigint, text, text, integer, numeric, text[], text, text, text, text
) TO authenticated;

-- ============================================================================
-- 5. Verify the migration
-- ============================================================================

-- Confirm the TMDB column exists.
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'movies'
  AND column_name = 'tmdb_id';

-- Confirm the reviews foreign key remains intact.
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.reviews'::regclass
  AND conname = 'reviews_movie_id_fkey';

-- Confirm the function is SECURITY DEFINER.
SELECT proname, prosecdef
FROM pg_proc
WHERE proname = 'frame_rate_ensure_movie';
