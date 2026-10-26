"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Navbar from "../../components/navbar";
import SignOutButton from "../../components/SignOutButton";
import { supabase } from "../../lib/supabase";
import { tmdbPoster } from "../../lib/tmdbImage";
import { formatRelativeTime, getStoredDiscussions } from "../../lib/spaces";

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetId = searchParams.get("id");

  const [currentUser, setCurrentUser] = useState(null);
  const [profileData, setProfileData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [collections, setCollections] = useState([]);
  const [discussionsCount, setDiscussionsCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      setLoading(true);
      setError(null);

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          console.warn("Auth check error:", authError.message);
        }

        if (mounted) {
          setCurrentUser(user || null);
        }

        // Determine which profile to load: targetId if specified, otherwise signed-in user id
        const profileUserId = targetId || user?.id;

        if (!profileUserId) {
          if (mounted) {
            setLoading(false);
          }
          return;
        }

        // 1. Fetch Profile
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, username, display_name")
          .eq("id", profileUserId)
          .maybeSingle();

        if (profileError) {
          throw new Error("Unable to load profile data.");
        }

        if (!profile) {
          if (user && profileUserId === user.id) {
            // User exists in auth but profile record is pending
            const fallbackProfile = {
              id: user.id,
              username:
                user.user_metadata?.username ||
                user.email?.split("@")[0] ||
                "member",
              display_name:
                user.user_metadata?.display_name ||
                user.user_metadata?.full_name ||
                user.user_metadata?.name ||
                "Member",
            };
            if (mounted) setProfileData(fallbackProfile);
          } else {
            throw new Error("This member profile could not be found.");
          }
        } else if (mounted) {
          setProfileData(profile);
        }

        // 2. Fetch User Reviews
        const { data: userReviews, error: reviewsError } = await supabase
          .from("reviews")
          .select(
            "id, movie_id, overall_rating, body, created_at, movies(id, title, poster, year, type, tmdb_id)"
          )
          .eq("user_id", profileUserId)
          .order("created_at", { ascending: false });

        if (reviewsError) {
          console.warn("Error fetching user reviews:", reviewsError.message);
        }

        if (mounted) {
          setReviews(Array.isArray(userReviews) ? userReviews : []);
        }

        // 3. Fetch User Collections
        const { data: userCollections, error: colError } = await supabase
          .from("collections")
          .select("id, name, description, created_at")
          .eq("creator_id", profileUserId)
          .order("created_at", { ascending: false });

        if (colError) {
          console.warn("Error fetching user collections:", colError.message);
        }

        let populatedCollections = [];
        if (Array.isArray(userCollections) && userCollections.length > 0) {
          const colIds = userCollections.map((c) => c.id);
          const { data: colMovies } = await supabase
            .from("collection_movies")
            .select("collection_id, tmdb_id")
            .in("collection_id", colIds);

          const counts = new Map();
          (colMovies || []).forEach((row) => {
            counts.set(
              row.collection_id,
              (counts.get(row.collection_id) || 0) + 1
            );
          });

          populatedCollections = userCollections.map((col) => ({
            ...col,
            movie_count: counts.get(col.id) || 0,
          }));
        }

        if (mounted) {
          setCollections(populatedCollections);
        }

        // 4. Calculate discussions created
        try {
          const storedDiscussions = getStoredDiscussions();
          const authorName =
            profile?.display_name ||
            profile?.username ||
            user?.user_metadata?.display_name;
          const userDiscussions = storedDiscussions.filter(
            (d) =>
              d.author === authorName ||
              (user && d.author === "You" && profileUserId === user.id)
          );
          if (mounted) {
            setDiscussionsCount(userDiscussions.length);
          }
        } catch {
          if (mounted) setDiscussionsCount(0);
        }
      } catch (err) {
        console.error("Profile load error:", err);
        if (mounted) {
          setError(err.message || "Failed to load profile");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      mounted = false;
    };
  }, [targetId]);

  const isOwnProfile =
    currentUser && profileData && currentUser.id === profileData.id;

  // Loading State
  if (loading) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell animate-pulse">
          <div className="border-b border-[#252529] pb-12 pt-8">
            <div className="flex items-center gap-6">
              <div className="h-20 w-20 rounded-full bg-[#151518]" />
              <div>
                <div className="h-3 w-24 rounded bg-[#252529]" />
                <div className="mt-3 h-8 w-48 rounded bg-[#1c1c20]" />
                <div className="mt-2 h-4 w-32 rounded bg-[#151518]" />
              </div>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="h-64 rounded-2xl border border-[#252529] bg-[#151518]" />
            <div className="h-64 rounded-2xl border border-[#252529] bg-[#151518]" />
          </div>
        </div>
      </main>
    );
  }

  // Unauthenticated and not viewing another profile
  if (!currentUser && !targetId) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell flex min-h-[60vh] items-center justify-center">
          <div className="fr-panel max-w-md rounded-2xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-xl font-black text-[#FF3B78]">
              P
            </div>
            <h1 className="mt-5 text-2xl font-black text-[#F5F5F5]">
              Sign in to Frame Rate
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#85858C]">
              Sign in to view your reviews, curated collections, watchlist, and activity.
            </p>
            <div className="mt-8 flex flex-col gap-3">
              <Link
                href="/login?next=%2Fprofile"
                className="fr-button rounded-full"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="fr-button-secondary rounded-full"
              >
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Error state or Profile not found
  if (error || !profileData) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell flex min-h-[60vh] items-center justify-center">
          <div className="fr-panel max-w-md rounded-2xl p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-lg font-bold text-red-400">
              !
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#F5F5F5]">
              Profile Not Available
            </h1>
            <p className="mt-2 text-sm text-[#85858C]">
              {error || "We could not find the requested member profile."}
            </p>
            <Link
              href="/dashboard-new"
              className="fr-button mt-6 inline-flex rounded-full text-xs"
            >
              Back to Explore
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const displayName =
    profileData.display_name || profileData.username || "Frame Rate Member";
  const username = profileData.username || "member";
  const avatarLetter = (displayName || username).charAt(0).toUpperCase();

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        {/* Profile Header */}
        <section className="border-b border-[#252529] pb-12 pt-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-center gap-6">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#252529] bg-[#151518] text-3xl font-black text-[#FF3B78] shadow-xl">
                <span className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#FF3B78]" />
                <span className="relative">{avatarLetter}</span>
              </div>
              <div>
                <span className="fr-label">
                  {isOwnProfile ? "Your Profile" : "Member Profile"}
                </span>
                <h1 className="mt-3 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
                  {displayName}
                </h1>
                <p className="mt-2 text-sm text-[#55555C]">@{username}</p>
              </div>
            </div>

            {/* Statistics */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid grid-cols-3 gap-3 text-center sm:min-w-[320px]">
                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-4">
                  <p className="text-2xl font-black text-[#FF3B78]">
                    {reviews.length}
                  </p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#55555C]">
                    Reviews
                  </p>
                </div>

                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-4">
                  <p className="text-2xl font-black text-[#FF3B78]">
                    {collections.length}
                  </p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#55555C]">
                    Lists
                  </p>
                </div>

                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-4">
                  <p className="text-2xl font-black text-[#FF3B78]">
                    {discussionsCount}
                  </p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#55555C]">
                    Discussions
                  </p>
                </div>
              </div>

              {isOwnProfile && <SignOutButton />}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-base leading-7 text-[#85858C]">
              {isOwnProfile
                ? "Track your ratings, collections, and film discussions all in one place."
                : `Explore film reviews and curated collections by ${displayName}.`}
            </p>

            {isOwnProfile && (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/watchlist"
                  className="rounded-full border border-[#252529] bg-[#151518] px-4 py-2 text-xs font-semibold text-[#F5F5F5] transition hover:border-[#FF3B78]/60 hover:text-[#FF3B78]"
                >
                  Watch Later →
                </Link>
                <Link
                  href="/collections"
                  className="rounded-full border border-[#252529] bg-[#151518] px-4 py-2 text-xs font-semibold text-[#F5F5F5] transition hover:border-[#FF3B78]/60 hover:text-[#FF3B78]"
                >
                  All Collections →
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Reviews and Collections Content Grid */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Reviews Section */}
          <section className="rounded-2xl border border-[#252529] bg-[#151518] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-[#F5F5F5]">
                  {isOwnProfile ? "Recent Reviews" : `Reviews (${reviews.length})`}
                </h2>
                <p className="mt-1 text-xs text-[#85858C]">
                  {reviews.length} rated title{reviews.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {reviews.length === 0 ? (
              <div className="rounded-xl border border-[#252529] bg-[#101012] p-8 text-center">
                <p className="text-sm font-semibold text-[#F5F5F5]">
                  No reviews written yet
                </p>
                <p className="mt-1 text-xs text-[#85858C]">
                  {isOwnProfile
                    ? "Rate and review movies from their detail pages to build your journal."
                    : `${displayName} has not submitted any public reviews yet.`}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/dashboard-new"
                    className="fr-button mt-4 inline-flex rounded-full text-xs"
                  >
                    Explore Titles
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((review) => {
                  const movie = review.movies || {};
                  const title = movie.title || "Unknown Title";
                  const posterUrl = tmdbPoster(movie.poster);
                  const type = movie.type === "Series" ? "tv" : "movie";
                  const detailHref = `/movies/${movie.tmdb_id || movie.id}?type=${type}`;
                  const formattedTime = formatRelativeTime(review.created_at);

                  return (
                    <div
                      key={review.id}
                      className="flex items-start justify-between gap-4 rounded-xl border border-[#252529] bg-[#101012] p-4 transition hover:border-[#FF3B78]/40"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <Link
                          href={detailHref}
                          className="relative h-14 w-10 shrink-0 overflow-hidden rounded-md border border-[#252529] bg-[#151518]"
                        >
                          {posterUrl ? (
                            <img
                              src={posterUrl}
                              alt={title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] font-black text-[#FF3B78]">
                              F
                            </div>
                          )}
                        </Link>

                        <div className="min-w-0">
                          <Link
                            href={detailHref}
                            className="truncate text-sm font-bold text-[#F5F5F5] transition hover:text-[#FF3B78]"
                          >
                            {title}
                          </Link>
                          <p className="text-xs text-[#85858C]">
                            {movie.year ? `${movie.year} · ` : ""}
                            {formattedTime || "Recently"}
                          </p>
                          {review.body && (
                            <p className="mt-1 line-clamp-2 text-xs text-[#A5A5AC]">
                              &quot;{review.body}&quot;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="rounded-md border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-2 py-1 text-xs font-bold text-[#FF3B78]">
                          ★ {Number(review.overall_rating).toFixed(1)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Collections Section */}
          <section className="rounded-2xl border border-[#252529] bg-[#151518] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-[#F5F5F5]">
                  {isOwnProfile
                    ? "Curated Collections"
                    : `Collections (${collections.length})`}
                </h2>
                <p className="mt-1 text-xs text-[#85858C]">
                  {collections.length} custom list
                  {collections.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {collections.length === 0 ? (
              <div className="rounded-xl border border-[#252529] bg-[#101012] p-8 text-center">
                <p className="text-sm font-semibold text-[#F5F5F5]">
                  No collections created yet
                </p>
                <p className="mt-1 text-xs text-[#85858C]">
                  {isOwnProfile
                    ? "Curate themed lists of your favorite films from any movie page."
                    : `${displayName} has not created any collections yet.`}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/dashboard-new"
                    className="fr-button mt-4 inline-flex rounded-full text-xs"
                  >
                    Find Movies to Collect
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {collections.map((col) => (
                  <Link
                    key={col.id}
                    href={`/collections/${col.id}`}
                    className="group flex items-center justify-between rounded-xl border border-[#252529] bg-[#101012] p-4 transition duration-200 hover:border-[#FF3B78]/50 hover:bg-[#151518]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#F5F5F5] transition group-hover:text-[#FF3B78]">
                        {col.name}
                      </p>
                      {col.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-[#85858C]">
                          {col.description}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-[#55555C]">
                        {col.movie_count} movie{col.movie_count === 1 ? "" : "s"}
                      </p>
                    </div>

                    <span className="text-base text-[#85858C] transition group-hover:translate-x-1 group-hover:text-[#FF3B78]">
                      →
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="fr-page">
          <Navbar />
          <div className="fr-shell p-8">
            <p className="text-[#85858C]">Loading profile...</p>
          </div>
        </main>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
