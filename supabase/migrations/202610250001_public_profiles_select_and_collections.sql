-- ============================================================================
-- Frame Rate: Public Profiles and Collections Read Policy
-- ============================================================================

-- 1. Ensure public.profiles table has RLS enabled
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Drop existing restrictive or conflicting select policies on public.profiles
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "frame_rate_profiles_public_select" ON public.profiles;

-- 3. Allow everyone (anon and authenticated) to view public profiles
-- Note: public.profiles ONLY stores id, username, display_name.
-- Emails, password hashes, and auth tokens reside exclusively in auth.users
-- and are never exposed by this policy.
CREATE POLICY "frame_rate_profiles_public_select"
  ON public.profiles FOR SELECT
  USING (true);

-- 4. Ensure public.collections is readable by authenticated users and anon for discovery
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "frame_rate_collections_select_all" ON public.collections;
CREATE POLICY "frame_rate_collections_select_all"
  ON public.collections FOR SELECT
  USING (true);

-- Ensure collections can only be created/modified by their owners
DROP POLICY IF EXISTS "frame_rate_collections_owner_insert" ON public.collections;
CREATE POLICY "frame_rate_collections_owner_insert"
  ON public.collections FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "frame_rate_collections_owner_update" ON public.collections;
CREATE POLICY "frame_rate_collections_owner_update"
  ON public.collections FOR UPDATE
  TO authenticated
  USING (auth.uid() = creator_id)
  WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "frame_rate_collections_owner_delete" ON public.collections;
CREATE POLICY "frame_rate_collections_owner_delete"
  ON public.collections FOR DELETE
  TO authenticated
  USING (auth.uid() = creator_id);

-- 5. Ensure collection_movies is readable for public collection discovery
ALTER TABLE public.collection_movies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "frame_rate_collection_movies_select_all" ON public.collection_movies;
CREATE POLICY "frame_rate_collection_movies_select_all"
  ON public.collection_movies FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "frame_rate_collection_movies_insert" ON public.collection_movies;
CREATE POLICY "frame_rate_collection_movies_insert"
  ON public.collection_movies FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.collections
      WHERE id = collection_id AND creator_id = auth.uid()
    )
  );
