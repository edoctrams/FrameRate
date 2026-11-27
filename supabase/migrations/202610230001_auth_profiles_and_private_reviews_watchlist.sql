-- Frame Rate currently reads profiles(username, display_name) and review fields
-- id, user_id, movie_id, overall_rating, body, contains_spoilers,
-- has_advanced_review, advanced_ratings, created_at. The app reads watchlist
-- rows with user_id. Keep existing records and write policies intact.

-- Create a profile on signup using auth metadata. Existing profile rows are
-- preserved; conflicts on the auth user id are deliberately left untouched.
create or replace function public.handle_new_frame_rate_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_frame_rate on auth.users;
create trigger on_auth_user_created_frame_rate
  after insert on auth.users
  for each row execute function public.handle_new_frame_rate_user();

-- RLS policies are permissive by default and are ORed together. Restrictive
-- guards ensure older broad policies cannot expose these records to anon or
-- let a signed-in user cross another user's watchlist boundary.
alter table public.reviews enable row level security;
drop policy if exists frame_rate_reviews_authenticated_select on public.reviews;
drop policy if exists frame_rate_reviews_authenticated_guard on public.reviews;
drop policy if exists frame_rate_reviews_owner_insert on public.reviews;
drop policy if exists frame_rate_reviews_owner_update on public.reviews;
drop policy if exists frame_rate_reviews_owner_delete on public.reviews;
drop policy if exists frame_rate_reviews_owner_insert_guard on public.reviews;
drop policy if exists frame_rate_reviews_owner_update_guard on public.reviews;
drop policy if exists frame_rate_reviews_owner_delete_guard on public.reviews;
create policy frame_rate_reviews_authenticated_select
  on public.reviews for select to authenticated using (true);
create policy frame_rate_reviews_authenticated_guard
  on public.reviews as restrictive for select
  using (auth.uid() is not null);
create policy frame_rate_reviews_owner_insert
  on public.reviews for insert to authenticated with check (auth.uid() = user_id);
create policy frame_rate_reviews_owner_update
  on public.reviews for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy frame_rate_reviews_owner_delete
  on public.reviews for delete to authenticated using (auth.uid() = user_id);
create policy frame_rate_reviews_owner_insert_guard
  on public.reviews as restrictive for insert to authenticated with check (auth.uid() = user_id);
create policy frame_rate_reviews_owner_update_guard
  on public.reviews as restrictive for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy frame_rate_reviews_owner_delete_guard
  on public.reviews as restrictive for delete to authenticated using (auth.uid() = user_id);

alter table public.watchlist enable row level security;
drop policy if exists frame_rate_watchlist_owner_select on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_insert on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_update on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_delete on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_select_guard on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_insert_guard on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_update_guard on public.watchlist;
drop policy if exists frame_rate_watchlist_owner_delete_guard on public.watchlist;

create policy frame_rate_watchlist_owner_select
  on public.watchlist for select to authenticated using (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_insert
  on public.watchlist for insert to authenticated with check (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_update
  on public.watchlist for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_delete
  on public.watchlist for delete to authenticated using (auth.uid() = user_id);

create policy frame_rate_watchlist_owner_select_guard
  on public.watchlist as restrictive for select using (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_insert_guard
  on public.watchlist as restrictive for insert with check (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_update_guard
  on public.watchlist as restrictive for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy frame_rate_watchlist_owner_delete_guard
  on public.watchlist as restrictive for delete using (auth.uid() = user_id);
