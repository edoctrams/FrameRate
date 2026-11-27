"use client";

import { useMemo } from "react";
import { tmdbPoster } from "../lib/tmdbImage";

function FilmFrame({ movie, index, stripId }) {
  const posterUrl =
    movie?.poster ||
    (movie?.poster_path ? tmdbPoster(movie.poster_path, "w342") : null);

  const title = movie?.title || movie?.name || `Feature 0${index + 1}`;

  return (
    <div className="relative w-full rounded-md border border-[#252529]/70 bg-[#121215] p-2 shadow-2xl transition-opacity duration-300">
      {/* Authentic 35mm Film Sprocket Rails (Left & Right) */}
      <div className="pointer-events-none absolute bottom-0 left-1 top-0 flex flex-col justify-between py-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-2 w-1.5 rounded-[1px] border border-[#252529]/60 bg-[#080808]"
          />
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-0 right-1 top-0 flex flex-col justify-between py-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-2 w-1.5 rounded-[1px] border border-[#252529]/60 bg-[#080808]"
          />
        ))}
      </div>

      {/* Film Cell Header */}
      <div className="mb-1 flex items-center justify-between px-2 font-mono text-[7px] tracking-widest text-[#85858C]/70">
        <span>35MM</span>
        <span>FR · {String(index + 1).padStart(2, "0")}</span>
      </div>

      {/* Poster Image Frame */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] bg-[#0a0a0c]">
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover opacity-60 brightness-90 contrast-105 filter"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#18181c] to-[#0a0a0c] p-2 text-center">
            <span className="font-mono text-[8px] text-[#FF3B78]/60">FRAME RATE</span>
            <span className="mt-1 line-clamp-2 text-[9px] text-[#85858C]">{title}</span>
          </div>
        )}

        {/* Cinematic Vignette Wash over individual frame */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808]/80 via-transparent to-[#080808]/25" />
      </div>

      {/* Film Cell Footer */}
      <div className="mt-1 flex items-center justify-between px-2 font-mono text-[7px] tracking-widest text-[#85858C]/70">
        <span>KODAK</span>
        <span>{stripId}</span>
      </div>
    </div>
  );
}

function FilmStripColumn({ movies = [], direction = "up", className = "", stripId = "5219" }) {
  // Seamless loop by duplicating items
  const items = useMemo(() => {
    if (!movies || movies.length === 0) return [];
    return [...movies, ...movies];
  }, [movies]);

  if (items.length === 0) return null;

  const animationClass =
    direction === "down"
      ? "cinematic-strip-down"
      : direction === "up-slow"
        ? "cinematic-strip-up-slow"
        : "cinematic-strip-up";

  return (
    <div className={`flex flex-col gap-3.5 ${animationClass} ${className}`}>
      {items.map((movie, idx) => (
        <FilmFrame
          key={`${movie.id || idx}-${idx}`}
          movie={movie}
          index={idx % movies.length}
          stripId={stripId}
        />
      ))}
    </div>
  );
}

export default function CinematicHeroBackground({ movies = [] }) {
  // Partition available movies into 3 distinct vertical reels
  const validMovies = useMemo(() => {
    return (movies || []).filter(
      (m) => Boolean(m?.poster || m?.poster_path || m?.backdrop)
    );
  }, [movies]);

  const strip1 = useMemo(() => {
    return validMovies.slice(0, 5);
  }, [validMovies]);

  const strip2 = useMemo(() => {
    return validMovies.slice(5, 10);
  }, [validMovies]);

  const strip3 = useMemo(() => {
    return validMovies.slice(10, 15);
  }, [validMovies]);

  // Floating poster cards for depth
  const floatingCard1 = validMovies[15] || validMovies[2] || null;
  const floatingCard2 = validMovies[16] || validMovies[4] || null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
    >
      {/* 1. Atmospheric Spotlight & Theatre Projector Light */}
      <div
        className="cinematic-spotlight pointer-events-none absolute -top-36 right-0 sm:right-[15%] lg:right-[22%] h-[32rem] w-[48rem] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(ellipse at 65% 25%, rgba(255, 59, 120, 0.22), rgba(181, 47, 103, 0.08) 55%, transparent 75%)",
        }}
      />

      <div
        className="pointer-events-none absolute -top-10 left-1/3 h-[22rem] w-[36rem] rounded-full opacity-25 blur-[100px]"
        style={{
          background:
            "radial-gradient(circle, rgba(255, 59, 120, 0.22) 0%, transparent 65%)",
        }}
      />

      {/* 2. Soft Anamorphic Red/Pink Light Streaks */}
      <div
        className="cinematic-streak pointer-events-none absolute top-1/4 right-0 h-[1.5px] w-[380px] sm:w-[460px] rounded-full blur-[1px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,59,120,0.5) 45%, rgba(255,140,180,0.65) 50%, rgba(255,59,120,0.5) 55%, transparent 100%)",
        }}
      />

      <div
        className="cinematic-streak-delayed pointer-events-none absolute top-2/3 right-1/4 h-[1px] w-[300px] sm:w-[380px] rounded-full blur-[1px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,59,120,0.35) 50%, transparent 100%)",
        }}
      />

      {/* 3. 35mm Film Reels Strip Grid (Angled Theatre Perspective) */}
      <div className="pointer-events-none absolute -bottom-36 -top-36 -right-6 flex origin-top-right -rotate-6 scale-95 items-start gap-3.5 opacity-40 sm:right-0 sm:scale-100 sm:gap-4.5 sm:opacity-65 md:right-4 md:opacity-85 lg:right-12 xl:right-16">
        {/* Strip 1: Scrolling Up (Depth/Blur) */}
        {strip1.length > 0 && (
          <FilmStripColumn
            movies={strip1}
            direction="up"
            className="w-24 sm:w-28 md:w-32 xl:w-36 opacity-45 blur-[0.6px]"
            stripId="5219"
          />
        )}

        {/* Strip 2: Scrolling Down (Primary Crisp Reel) */}
        {strip2.length > 0 && (
          <FilmStripColumn
            movies={strip2}
            direction="down"
            className="w-28 sm:w-32 md:w-36 xl:w-40 opacity-70"
            stripId="7219"
          />
        )}

        {/* Strip 3: Scrolling Up Slow (Rightmost Reel, Hidden on mobile) */}
        {strip3.length > 0 && (
          <FilmStripColumn
            movies={strip3}
            direction="up-slow"
            className="hidden sm:flex w-24 sm:w-28 md:w-32 xl:w-36 opacity-50 blur-[0.4px]"
            stripId="5207"
          />
        )}
      </div>

      {/* 4. Subtle Drifting Foreground Poster Cards (Parallax Depth) */}
      {floatingCard1 && (
        <div className="cinematic-drift pointer-events-none absolute bottom-8 right-[36%] z-[1] hidden md:block w-28 lg:w-32 rounded-xl border border-[#FF3B78]/25 bg-[#151518]/90 p-1.5 shadow-[0_12px_40px_rgba(255,59,120,0.18)] opacity-35 blur-[0.4px]">
          <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg">
            <img
              src={
                floatingCard1.poster ||
                tmdbPoster(floatingCard1.poster_path, "w342")
              }
              alt=""
              loading="lazy"
              className="h-full w-full object-cover brightness-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/90 via-transparent to-transparent" />
          </div>
        </div>
      )}

      {floatingCard2 && (
        <div className="cinematic-drift-reverse pointer-events-none absolute top-6 right-8 lg:right-20 z-[1] hidden lg:block w-24 rounded-xl border border-[#252529] bg-[#121215]/85 p-1 shadow-2xl opacity-30 blur-[0.8px]">
          <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg">
            <img
              src={
                floatingCard2.poster ||
                tmdbPoster(floatingCard2.poster_path, "w342")
              }
              alt=""
              loading="lazy"
              className="h-full w-full object-cover brightness-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/80 via-transparent to-transparent" />
          </div>
        </div>
      )}

      {/* 5. 35mm Film Grain Noise Layer */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.035] mix-blend-screen"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* 6. Deep Cinematic Vignette & Edge Blending Gradients */}
      {/* Left Gradient: Guarantees 100% legibility of Hero Headings and Buttons */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-[2] w-full sm:w-4/5 md:w-3/5 lg:w-1/2 bg-gradient-to-r from-[#080808] via-[#080808]/95 to-transparent" />

      {/* Bottom Gradient: Seamless fade into Dashboard Content below */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-[2] h-28 bg-gradient-to-t from-[#080808] via-[#080808]/85 to-transparent" />

      {/* Top Gradient: Clean fade from Navbar */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-[2] h-16 bg-gradient-to-b from-[#080808] to-transparent" />
    </div>
  );
}
