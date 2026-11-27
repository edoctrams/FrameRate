
import { NextResponse } from "next/server";

export const revalidate = 1800;

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const title = searchParams.get("title");

    if (!title || title.trim().length < 2) {
      return NextResponse.json(
        { error: "A valid movie or series title is required" },
        { status: 400 }
      );
    }

    const apiKey = process.env.GNEWS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "News API key is not configured" },
        { status: 500 }
      );
    }

    // Clean the title before using it in the search query
    const cleanTitle = title
      .replace(/["\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);

    // Search for news specifically related to this title
    const query =
      `"${cleanTitle}" AND ` +
      "(movie OR film OR series OR season OR cast OR release OR trailer)";

    const params = new URLSearchParams({
      q: query,
      lang: "en",
      max: "10",
      sortby: "publishedAt",
      apikey: apiKey,
    });

    const response = await fetch(
      `https://gnews.io/api/v4/search?${params}`,
      {
        next: { revalidate: 1800 },
      }
    );

    if (!response.ok) {
      console.error("GNews API status:", response.status);

      return NextResponse.json(
        { error: "Unable to retrieve movie news right now" },
        { status: 502 }
      );
    }

    const data = await response.json();

    const articles = (data.articles || []).map((article) => ({
      id: article.id,
      title: article.title,
      description: article.description,
      image: article.image,
      url: article.url,
      publishedAt: article.publishedAt,
      source: article.source?.name || "Unknown source",
    }));

    return NextResponse.json({ articles });
  } catch (error) {
    console.error("News API error:", error);

    return NextResponse.json(
      { error: "Something went wrong while fetching news" },
      { status: 500 }
    );
  }
}
