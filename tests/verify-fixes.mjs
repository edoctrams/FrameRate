import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  tmdbPoster,
  tmdbBackdrop,
  tmdbProfile,
  tmdbProviderLogo,
} from "../src/lib/tmdbImage.js";
import { adaptTMDBMovie } from "../src/lib/tmdbAdapter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

console.log("=== Running Frame Rate Automated Verification Tests ===");

// --------------------------------------------------------------------------
// 1. TMDB Image URL normalization tests
// --------------------------------------------------------------------------
console.log("Test 1: tmdbPoster URL normalization");
assert.strictEqual(
  tmdbPoster("/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg"),
  "https://image.tmdb.org/t/p/w500/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg",
  "Should prepend TMDB base URL to path with leading slash"
);

assert.strictEqual(
  tmdbPoster("q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg"),
  "https://image.tmdb.org/t/p/w500/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg",
  "Should prepend TMDB base URL and slash to path without leading slash"
);

assert.strictEqual(
  tmdbPoster("https://image.tmdb.org/t/p/w500/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg"),
  "https://image.tmdb.org/t/p/w500/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg",
  "Should not double-prepend base URL to full URL"
);

assert.strictEqual(tmdbPoster(null), null, "Null should return null");
assert.strictEqual(tmdbPoster(""), null, "Empty string should return null");
assert.strictEqual(tmdbPoster("   "), null, "Whitespace should return null");
assert.strictEqual(tmdbPoster(undefined), null, "Undefined should return null");

console.log("✓ tmdbPoster tests passed");

console.log("Test 2: tmdbBackdrop, tmdbProfile, tmdbProviderLogo");
assert.strictEqual(
  tmdbBackdrop("/backdrop.jpg"),
  "https://image.tmdb.org/t/p/original/backdrop.jpg"
);
assert.strictEqual(
  tmdbProfile("/person.jpg"),
  "https://image.tmdb.org/t/p/w185/person.jpg"
);
assert.strictEqual(
  tmdbProviderLogo("/provider.jpg"),
  "https://image.tmdb.org/t/p/w92/provider.jpg"
);
console.log("✓ tmdb image helpers tests passed");

// --------------------------------------------------------------------------
// 2. adaptTMDBMovie tests
// --------------------------------------------------------------------------
console.log("Test 3: adaptTMDBMovie normalizes fields and images");
const mockMovie = {
  id: 12345,
  title: "Inception",
  release_date: "2010-07-16",
  vote_average: 8.832,
  genre_ids: [28, 878, 53],
  runtime: 148,
  overview: "A thief who enters dreams...",
  poster_path: "/inception.jpg",
  backdrop_path: "/inception-bg.jpg",
  popularity: 125.4,
};

const adapted = adaptTMDBMovie(mockMovie);
assert.strictEqual(adapted.id, 12345);
assert.strictEqual(adapted.title, "Inception");
assert.strictEqual(adapted.year, "2010");
assert.strictEqual(adapted.rating, 8.8);
assert.strictEqual(
  adapted.poster,
  "https://image.tmdb.org/t/p/w500/inception.jpg"
);
assert.strictEqual(
  adapted.backdrop,
  "https://image.tmdb.org/t/p/w1280/inception-bg.jpg"
);
assert.strictEqual(adapted.type, "Movie");
assert.strictEqual(adapted.media_type, "movie");

const mockTv = {
  id: 67890,
  name: "Breaking Bad",
  first_air_date: "2008-01-20",
  vote_average: 9.5,
  media_type: "tv",
  poster_path: "breakingbad.jpg",
};

const adaptedTv = adaptTMDBMovie(mockTv);
assert.strictEqual(adaptedTv.title, "Breaking Bad");
assert.strictEqual(adaptedTv.year, "2008");
assert.strictEqual(adaptedTv.type, "TV");
assert.strictEqual(adaptedTv.media_type, "tv");
assert.strictEqual(
  adaptedTv.poster,
  "https://image.tmdb.org/t/p/w500/breakingbad.jpg"
);
console.log("✓ adaptTMDBMovie tests passed");

// --------------------------------------------------------------------------
// 3. Verify Watchlist Navbar presence and watch-later redirect
// --------------------------------------------------------------------------
console.log("Test 4: Watchlist route renders Navbar and watch-later redirects");
const watchlistContent = fs.readFileSync(
  path.join(rootDir, "src/app/watchlist/page.js"),
  "utf8"
);
assert(
  watchlistContent.includes('import Navbar from "../../components/navbar";'),
  "watchlist/page.js must import Navbar"
);
assert(
  watchlistContent.includes("<Navbar />"),
  "watchlist/page.js must render <Navbar />"
);
assert(
  watchlistContent.includes('className="fr-page"'),
  "watchlist/page.js must use fr-page shell"
);

const watchLaterContent = fs.readFileSync(
  path.join(rootDir, "src/app/watch-later/page.js"),
  "utf8"
);
assert(
  watchLaterContent.includes('redirect("/watchlist")'),
  "watch-later/page.js must redirect to /watchlist"
);
console.log("✓ Watchlist and watch-later verification passed");

// --------------------------------------------------------------------------
// 4. Verify Search page has all 4 tabs and dynamic discovery
// --------------------------------------------------------------------------
console.log("Test 5: Search page contains all 4 tabs and discovery sections");
const searchContent = fs.readFileSync(
  path.join(rootDir, "src/app/search/page.js"),
  "utf8"
);
assert(
  searchContent.includes('"Content"') &&
    searchContent.includes('"Collections"') &&
    searchContent.includes('"Cast & Crew"') &&
    searchContent.includes('"Users"'),
  "search/page.js must have all 4 functional tabs"
);
assert(
  searchContent.includes("MovieDiscoverySections"),
  "search/page.js must include dynamic MovieDiscoverySections"
);
assert(
  searchContent.includes("/api/tmdb/discovery"),
  "search/page.js must call /api/tmdb/discovery"
);
assert(
  searchContent.includes("/api/collections/search"),
  "search/page.js must call /api/collections/search"
);
assert(
  searchContent.includes("/api/tmdb/person"),
  "search/page.js must call /api/tmdb/person"
);
assert(
  searchContent.includes("/api/users/search"),
  "search/page.js must call /api/users/search"
);
console.log("✓ Search page structure verification passed");

// --------------------------------------------------------------------------
// 5. Verify MovieCard fallback and poster handling
// --------------------------------------------------------------------------
console.log("Test 6: MovieCard uses tmdbPoster and deliberate dark-cinema fallback");
const movieCardContent = fs.readFileSync(
  path.join(rootDir, "src/components/MovieCard.js"),
  "utf8"
);
assert(
  movieCardContent.includes("tmdbPoster"),
  "MovieCard must import and use tmdbPoster"
);
assert(
  movieCardContent.includes("setImgError"),
  "MovieCard must track image loading error state"
);
assert(
  !movieCardContent.includes("bg-gradient-to-b from-[#24143F] to-[#101012]"),
  "MovieCard must not render the old blank purple placeholder"
);
console.log("✓ MovieCard fallback verification passed");

// --------------------------------------------------------------------------
// 6. Verify Profile page uses real data and has fallbacks
// --------------------------------------------------------------------------
console.log("Test 7: Profile page uses real Supabase data and handles states");
const profileContent = fs.readFileSync(
  path.join(rootDir, "src/app/profile/page.js"),
  "utf8"
);
assert(
  !profileContent.includes("recentReviews = ["),
  "Profile page must not have hardcoded recentReviews array"
);
assert(
  !profileContent.includes("recentCollections = ["),
  "Profile page must not have hardcoded recentCollections array"
);
assert(
  profileContent.includes('.from("reviews")'),
  "Profile page must query Supabase reviews"
);
assert(
  profileContent.includes('.from("collections")'),
  "Profile page must query Supabase collections"
);
assert(
  profileContent.includes("<Navbar />"),
  "Profile page must render <Navbar /> in all states"
);
console.log("✓ Profile page verification passed");

// --------------------------------------------------------------------------
// 7. Verify Dashboard two-column layout and sidebar
// --------------------------------------------------------------------------
console.log("Test 8: Dashboard has two-column layout and MostInterested sidebar");
const dashboardContent = fs.readFileSync(
  path.join(rootDir, "src/app/dashboard-new/page.js"),
  "utf8"
);
assert(
  dashboardContent.includes("MostInterested"),
  "dashboard-new must import and render MostInterested sidebar"
);
assert(
  dashboardContent.includes("grid-cols-1") &&
    (dashboardContent.includes("lg:grid-cols-[minmax(0,1fr)_") || dashboardContent.includes("lg:col-span-")),
  "dashboard-new must use responsive two-column grid on desktop"
);
assert(
  dashboardContent.includes("Trending Now") &&
    dashboardContent.includes("Explore the signal"),
  "dashboard-new must include both Trending Now and Explore the signal"
);
console.log("✓ Dashboard layout and sidebar verification passed");

// --------------------------------------------------------------------------
// 8. Verify MovieCard title font size and compact card layout
// --------------------------------------------------------------------------
console.log("Test 9: MovieCard has readable semibold title and compact 2:3 aspect ratio");
assert(
  movieCardContent.includes("font-semibold"),
  "MovieCard title must use medium or semibold font weight"
);
assert(
  movieCardContent.includes("text-sm sm:text-[15px]") || movieCardContent.includes("text-base"),
  "MovieCard title must use approximately 14-16px font size"
);
assert(
  movieCardContent.includes("aspect-[2/3]"),
  "MovieCard must maintain 2:3 aspect ratio"
);
assert(
  movieCardContent.includes("line-clamp-2"),
  "MovieCard title must allow wrapping up to 2 lines without breaking"
);
console.log("✓ MovieCard typography and card sizing verification passed");

// --------------------------------------------------------------------------
// 9. Verify Cinematic Hero Animation
// --------------------------------------------------------------------------
console.log("Test 10: Cinematic Hero Animation is integrated with CSS keyframes and reduced-motion");
const cinematicHeroContent = fs.readFileSync(
  path.join(rootDir, "src/components/CinematicHeroBackground.js"),
  "utf8"
);
assert(
  cinematicHeroContent.includes("FilmStripColumn") &&
    cinematicHeroContent.includes("cinematic-spotlight") &&
    cinematicHeroContent.includes("cinematic-streak") &&
    cinematicHeroContent.includes("pointer-events-none"),
  "CinematicHeroBackground must include film reels, spotlight, light streaks, and pointer-events-none"
);

assert(
  dashboardContent.includes("CinematicHeroBackground") &&
    dashboardContent.includes("<CinematicHeroBackground movies={movies} />"),
  "dashboard-new/page.js must import and render CinematicHeroBackground with movies"
);

const globalsCssContent = fs.readFileSync(
  path.join(rootDir, "src/app/globals.css"),
  "utf8"
);
assert(
  globalsCssContent.includes("@keyframes cinematicFilmRollUp") &&
    globalsCssContent.includes("@keyframes cinematicSpotlight") &&
    globalsCssContent.includes("@keyframes cinematicStreak") &&
    globalsCssContent.includes("prefers-reduced-motion"),
  "globals.css must define cinematic keyframes and reduced-motion media query"
);
console.log("✓ Cinematic Hero Animation verification passed");

console.log("\nAll 10 verification suites passed successfully!");

