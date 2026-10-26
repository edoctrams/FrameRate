"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useMemo, useState } from "react";
import ReviewCard from "./ReviewCard";
import ReviewForm from "./ReviewForm";
import SignInGate from "./SignInGate";
import { getCurrentUser } from "../lib/auth";
import { getReviewsForMovie, saveReview, deleteReview } from "../lib/reviews";
import { supabase } from "../lib/supabase";
import { getRatingMeaning } from "../lib/rating";
import Link from "next/link";

// Categories the review form already collects, used to summarise real data.
const ADVANCED_CATEGORIES = [
  { key: "cinematography", label: "Cinematography" },
  { key: "direction", label: "Direction" },
  { key: "acting", label: "Acting" },
  { key: "story", label: "Story" },
  { key: "music", label: "Music" },
  { key: "editing", label: "Editing" },
];

/* Frame Rate ratings and community reviews.
   movieId is the TMDB id from the URL, type is the media type ("movie" | "tv").
   Reviews stay behind the auth gate: signed-out visitors only ever see the
   sign-in prompt, never review text, reviewer names or rating summaries. */
export default function ReviewSection({ movieId, type = "movie", movieTitle, movieMeta = null }) {
  const [reviews, setReviews] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState("All");
  const [showGate, setShowGate] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState(null);
  const [formError, setFormError] = useState(null);

  const filters = ["All", "Advanced Reviews", "Spoiler Reviews", "Highest Rated", "Newest"];

  const visibleReviews = useMemo(() => {
    const list = [...reviews];
    switch (filter) {
      case "Advanced Reviews":
        return list.filter((review) => review.hasAdvancedReview);
      case "Spoiler Reviews":
        return list.filter((review) => review.containsSpoilers);
      case "Highest Rated":
        return list.sort((a, b) => Number(b.overallRating) - Number(a.overallRating));
      case "Newest":
        return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      default:
        return list;
    }
  }, [reviews, filter]);

  // Averages computed only from the advanced reviews that actually exist.
  const breakdown = useMemo(() => {
    const withAdvanced = reviews.filter(
      (review) => review.hasAdvancedReview && review.advancedRatings
    );

    if (withAdvanced.length === 0) {
      return { rows: [], reviewCount: 0 };
    }

    const rows = ADVANCED_CATEGORIES.map(({ key, label }) => {
      const scores = withAdvanced
        .map((review) => Number(review.advancedRatings?.[key]))
        .filter((score) => Number.isFinite(score) && score > 0);

      if (scores.length === 0) return null;

      return {
        key,
        label,
        average: scores.reduce((sum, score) => sum + score, 0) / scores.length,
      };
    }).filter(Boolean);

    return { rows, reviewCount: withAdvanced.length };
  }, [reviews]);

  const ratingMeaning = stats ? getRatingMeaning(stats.average) : null;

  const loadReviews = async () => {
    setReviewsLoading(true);
    setReviewsError(null);

    const { reviews: stored, error, unauthenticated } = await getReviewsForMovie(
      movieId,
      type,
      movieMeta || { title: movieTitle }
    );

    // Do not let an in-flight response repopulate review text after sign-out.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setAuthenticated(false);
      setReviews([]);
      setStats(null);
      setReviewsLoading(false);
      return;
    }

    if (unauthenticated) {
      // Reviews are private: fall back to the sign-in gate, never the text.
      setAuthenticated(false);
      setReviews([]);
      setStats(null);
      setReviewsLoading(false);
      return;
    }

    if (error) {
      // Surface the failure so it cannot look like "no reviews yet".
      setReviewsError(error.message || "Reviews could not be loaded.");
      setReviews([]);
      setStats(null);
      setReviewsLoading(false);
      return;
    }

    setReviews(stored);
    setStats(stored.length ? {
      average: stored.reduce((sum, review) => sum + Number(review.overallRating), 0) / stored.length,
      count: stored.length,
    } : null);
    setReviewsLoading(false);
  };

  useEffect(() => {
    let active = true;
    const applySession = (user) => {
      setAuthenticated(Boolean(user));
      setAuthLoading(false);
      if (!user) {
        setReviews([]);
        setStats(null);
        setShowForm(false);
        setEditingReview(null);
        setReviewsError(null);
        setFormError(null);
        setReviewsLoading(false);
      } else {
        setTimeout(() => loadReviews(), 0);
      }
    };
    supabase.auth.getUser().then(({ data: { user } }) => { if (active) applySession(user); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) applySession(session?.user);
    });
    return () => { active = false; subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieId, type]);

  const openForm = async () => {
    const user = await getCurrentUser();

    if (!user) {
      setShowGate(true);
      return;
    }

    setEditingReview(null);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = async (review) => {
    const user = await getCurrentUser();

    if (!user) {
      setShowGate(true);
      return;
    }

    setEditingReview(review);
    setFormError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingReview(null);
    setFormError(null);
  };

  const handleSave = async (review) => {
    setFormError(null);

    const result = await saveReview(review);

    if (result.error) {
      console.error("Error saving review:", result.error);
      setFormError(result.error.message || "Your review could not be saved. Please try again.");
      return;
    }

    await loadReviews();
    closeForm();
  };

  const handleDelete = async (review) => {
    // review.movieId is the internal public.movies.id the API attached to the row.
    const result = await deleteReview(review?.movieId, review?.id);

    if (result.error) {
      console.error("Error deleting review:", result.error);
      setReviewsError(result.error.message || "That review could not be deleted. Please try again.");
      return;
    }

    await loadReviews();
  };

  return (
    <section className="mt-24 border-t border-[#252529] pt-12">
      {!authLoading && !authenticated ? (
        <div className="rounded-2xl border border-[#252529] bg-[#151518] px-6 py-12 text-center">
          <span className="fr-label">Screening Room</span>
          <h2 className="mt-4 text-3xl font-black text-[#F5F5F5]">Reviews</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#85858C]">
            Sign in to read reviews and see what the community thinks.
          </p>
          <Link href="/login" className="fr-button mt-6 inline-flex rounded-full">Sign In</Link>
        </div>
      ) : authLoading ? (
        <p className="py-8 text-sm text-[#85858C]">Loading reviews…</p>
      ) : <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="fr-label">Screening Room</span>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-[#F5F5F5] sm:text-4xl">
            Frame Rate Ratings
          </h2>
          <p className="mt-2 text-sm text-[#85858C]">
            What Frame Rate members are saying about {movieTitle}.
          </p>
        </div>

        <button type="button" onClick={openForm} className="fr-button rounded-full">
          Write a Review
        </button>
      </div>

      {reviewsError && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FF3B78]/50 bg-[#FF3B78]/8 px-6 py-5">
          <div>
            <p className="text-sm font-semibold text-[#F5F5F5]">
              Reviews could not be loaded
            </p>
            <p className="mt-1 text-sm text-[#85858C]">{reviewsError}</p>
          </div>

          <button
            type="button"
            onClick={loadReviews}
            className="fr-button-secondary rounded-full"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Frame Rate community rating — built only from saved reviews, and kept
          clearly separate from the TMDB score on the hero. */}
      {stats ? (
        <div className="mt-8 rounded-2xl border border-[#252529] bg-[#151518] px-8 py-7">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FF3B78]">
            Frame Rate Community Rating
          </p>

          <div className="mt-4 flex flex-wrap items-end gap-8">
            <p className="text-5xl font-black leading-none text-[#F5F5F5]">
              {stats.average.toFixed(1)}
              <span className="text-base font-normal text-[#85858C]"> / 10</span>
            </p>

            {ratingMeaning && (
              <span
                className={`rounded-full border px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] ${ratingMeaning.accent}`}
              >
                {ratingMeaning.label}
              </span>
            )}

            <p className="text-sm text-[#85858C]">
              Based on {stats.count} {stats.count === 1 ? "Frame Rate review" : "Frame Rate reviews"}
            </p>
          </div>

          {breakdown.rows.length > 0 && (
            <div className="mt-8 border-t border-[#252529] pt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#85858C]">
                Advanced review averages from {breakdown.reviewCount}{" "}
                {breakdown.reviewCount === 1 ? "review" : "reviews"}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-x-16 gap-y-5 sm:grid-cols-2">
                {breakdown.rows.map((row) => (
                  <div key={row.key}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-sm text-[#F5F5F5]">{row.label}</span>
                      <span className="text-sm font-bold text-[#FF3B78]">
                        {row.average.toFixed(1)}
                      </span>
                    </div>

                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#080808]">
                      <div
                        className="h-full rounded-full bg-[#FF3B78] transition-all duration-500"
                        style={{ width: `${Math.round(row.average * 10)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        !reviewsLoading &&
        !reviewsError && (
          <div className="mt-8 rounded-2xl border border-[#252529] bg-[#151518] px-8 py-7">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FF3B78]">
              Frame Rate Community Rating
            </p>
            <p className="mt-3 text-sm text-[#85858C]">
              No Frame Rate ratings yet. Be the first to score this title.
            </p>
          </div>
        )
      )}

      {reviewsError ? null : reviewsLoading && reviews.length === 0 ? (
        <div className="mt-10 space-y-4" aria-hidden="true">
          {[0, 1].map((row) => (
            <div
              key={row}
              className="animate-pulse rounded-2xl border border-[#252529] bg-[#151518] p-7"
            >
              <div className="flex items-center gap-4">
                <div className="h-11 w-11 rounded-full bg-[#252529]" />
                <div className="space-y-2">
                  <div className="h-3 w-32 rounded-full bg-[#252529]" />
                  <div className="h-3 w-20 rounded-full bg-[#1c1c20]" />
                </div>
              </div>
              <div className="mt-5 space-y-3">
                <div className="h-3 w-full rounded-full bg-[#1c1c20]" />
                <div className="h-3 w-3/4 rounded-full bg-[#1c1c20]" />
              </div>
            </div>
          ))}
          <p className="sr-only">Loading reviews…</p>
        </div>
      ) : reviews.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-[#252529] bg-[#151518] p-10 text-center">
          <p className="text-lg font-semibold text-[#F5F5F5]">No reviews yet.</p>
          <p className="mt-2 text-sm text-[#85858C]">
            Be the first person to review this title.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-4 border-t border-[#252529] pt-8">
            <h3 className="text-xl font-black tracking-tight text-[#F5F5F5] sm:text-2xl">
              User Reviews
            </h3>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {filters.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                className={`rounded-full px-4 py-2 text-xs font-medium transition-all duration-300 ${
                  filter === item
                    ? "bg-[#FF3B78] text-[#F5F5F5]"
                    : "border border-[#252529] bg-[#151518] text-[#85858C] hover:text-[#F5F5F5]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {visibleReviews.length === 0 ? (
            <p className="mt-8 text-sm text-[#85858C]">No {filter.toLowerCase()} yet.</p>
          ) : (
            <div className="mt-8 space-y-4">
              {visibleReviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  onEdit={openEditForm}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </>
      )}

      <SignInGate
        open={showGate}
        action="write a review"
        onClose={() => setShowGate(false)}
      />

      {showForm && (
        <ReviewForm
          movieId={movieId}
          type={type}
          movieTitle={movieTitle}
          movieMeta={movieMeta}
          internalMovieId={editingReview?.movieId ?? null}
          initialReview={editingReview}
          error={formError}
          onClose={closeForm}
          onSave={handleSave}
        />
      )}
      </>}
    </section>
  );
}
