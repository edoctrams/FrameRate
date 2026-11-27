import { NextResponse } from "next/server";
import { tmdbFetch } from "../../../../lib/tmdb";
import { tmdbPoster, tmdbProfile } from "../../../../lib/tmdbImage";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query")?.trim();
    const personId = searchParams.get("id")?.trim();

    // If personId is provided, fetch their detailed credits
    if (personId) {
      const [personDetails, credits] = await Promise.all([
        tmdbFetch(`/person/${encodeURIComponent(personId)}`),
        tmdbFetch(`/person/${encodeURIComponent(personId)}/combined_credits`),
      ]);

      const formatCredit = (c, department) => {
        const isTv = c.media_type === "tv";
        const title = c.title || c.name || "Untitled";
        const date = c.release_date || c.first_air_date || "";
        const year = date ? date.split("-")[0] : "N/A";

        return {
          id: c.id,
          title,
          year,
          media_type: isTv ? "tv" : "movie",
          type: isTv ? "TV" : "Movie",
          character: c.character || null,
          job: c.job || department,
          department: c.department || department,
          poster: tmdbPoster(c.poster_path),
          rating:
            typeof c.vote_average === "number"
              ? Number(c.vote_average.toFixed(1))
              : 0,
          voteCount: c.vote_count || 0,
          popularity: c.popularity || 0,
        };
      };

      const castCredits = (credits?.cast || [])
        .map((c) => formatCredit(c, "Acting"))
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

      const crewCredits = (credits?.crew || [])
        .map((c) => formatCredit(c, c.department || "Crew"))
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

      // Deduplicate by id + media_type
      const seen = new Set();
      const combinedCredits = [...castCredits, ...crewCredits].filter((item) => {
        const key = `${item.media_type}-${item.id}-${item.job || item.character || ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      return NextResponse.json({
        person: {
          id: personDetails.id,
          name: personDetails.name,
          biography: personDetails.biography || "",
          knownForDepartment: personDetails.known_for_department || "Acting",
          photo: tmdbProfile(personDetails.profile_path),
          birthday: personDetails.birthday || null,
          placeOfBirth: personDetails.place_of_birth || null,
        },
        credits: combinedCredits.slice(0, 50),
      });
    }

    if (!query) {
      return NextResponse.json([]);
    }

    const data = await tmdbFetch(
      `/search/person?query=${encodeURIComponent(query)}&include_adult=false&page=1`
    );

    const people = (data?.results || []).map((p) => {
      const knownFor = (p.known_for || []).map((k) => {
        const isTv = k.media_type === "tv";
        return {
          id: k.id,
          title: k.title || k.name || "Untitled",
          media_type: isTv ? "tv" : "movie",
          type: isTv ? "TV" : "Movie",
          year: (k.release_date || k.first_air_date || "").split("-")[0] || "N/A",
          poster: tmdbPoster(k.poster_path),
          rating:
            typeof k.vote_average === "number"
              ? Number(k.vote_average.toFixed(1))
              : 0,
        };
      });

      return {
        id: p.id,
        name: p.name,
        popularity: p.popularity || 0,
        knownForDepartment: p.known_for_department || "Acting",
        photo: tmdbProfile(p.profile_path),
        knownFor,
      };
    });

    return NextResponse.json(people, {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("TMDB Person search error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to search people" },
      { status: 500 }
    );
  }
}
