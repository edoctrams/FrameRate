
import { NextResponse } from "next/server";
import { getRecentTMDBTrailers } from "../../../../lib/tmdbTrailers";

// Always retrieve fresh data while we are developing.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request) {
  try {
    if (!process.env.TMDB_ACCESS_TOKEN) {
      return NextResponse.json(
        {
          success: false,
          error: "TMDB access token is not configured.",
          trailers: [],
        },
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const { searchParams } = new URL(request.url);

    // Allow the frontend to request a limited number of trailers.
    const requestedLimit = Number(searchParams.get("limit")) || 30;

    // Keep the limit within a reasonable range.
    const limit = Math.min(Math.max(requestedLimit, 1), 50);

    const trailers = await getRecentTMDBTrailers({
      limit,
    });

    return NextResponse.json(
      {
        success: true,
        count: trailers.length,
        trailers,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Trailer API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load trailers right now.",
        trailers: [],
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
