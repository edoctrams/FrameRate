
import { NextResponse } from "next/server";

const CACHE_DURATION = 30 * 60 * 1000;
const MIN_REQUEST_INTERVAL = 1200;
const STATE_KEY = "__fr_spaces_gnews_cache__";

const state =
  globalThis[STATE_KEY] ||
  (globalThis[STATE_KEY] = {
    articles: null,
    expiresAt: 0,
    lastRequestAt: 0,
    inFlight: null,
  });

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function formatPublishedDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Recently published";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

// Pass limit as an argument so it is available here.
async function fetchFreshArticles(apiKey, limit) {
  const params = new URLSearchParams({
    category: "entertainment",
    lang: "en",
    max: String(limit),
    nullable: "description,image",
    apikey: apiKey,
  });

  const url =
    `https://gnews.io/api/v4/top-headlines?${params.toString()}`;

  let lastError;

  // Retry rate-limited requests with increasing delays.
  for (let attempt = 0; attempt < 3; attempt++) {
    const elapsed = Date.now() - state.lastRequestAt;
    const remaining = MIN_REQUEST_INTERVAL - elapsed;

    if (remaining > 0) {
      await sleep(remaining);
    }

    state.lastRequestAt = Date.now();

    const response = await fetch(url, {
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      const articles = (data.articles || [])
        .filter(
          (article) =>
            article.title && isValidHttpUrl(article.url)
        )
        .sort(
          (a, b) =>
            new Date(b.publishedAt || 0) -
            new Date(a.publishedAt || 0)
        )
        .map((article) => ({
          id: article.id || article.url,
          headline: article.title,
          description:
            article.description ||
            "Open the original article to read more.",
          date: formatPublishedDate(article.publishedAt),
          publishedAt: article.publishedAt,
          distributor: article.source?.name || "News Source",
          poster: isValidHttpUrl(article.image)
            ? article.image
            : null,
          sourceUrl: article.url,
        }));

      state.articles = articles;
      state.expiresAt = Date.now() + CACHE_DURATION;

      return articles;
    }

    const message =
      data?.errors?.[0] ||
      data?.message ||
      "Unable to fetch entertainment news.";

    lastError = new Error(message);
    lastError.status = response.status;

    if (response.status !== 429) {
      throw lastError;
    }

    if (attempt < 2) {
      await sleep(1200 * Math.pow(2, attempt));
    }
  }

  throw lastError || new Error("GNews request failed.");
}

// Pass limit through this function as well.
async function getArticles(apiKey, limit) {
  // Reuse fresh cached articles.
  if (state.articles && Date.now() < state.expiresAt) {
    return {
      articles: state.articles,
      cached: true,
    };
  }

  // Reuse a request already in progress.
  if (state.inFlight) {
    return state.inFlight;
  }

  state.inFlight = (async () => {
    try {
      const articles = await fetchFreshArticles(apiKey, limit);

      return {
        articles,
        cached: false,
      };
    } catch (error) {
      // Preserve previously successful results during outages.
      if (state.articles?.length) {
        console.warn(
          "GNews unavailable; serving previously fetched articles."
        );

        return {
          articles: state.articles,
          cached: true,
          stale: true,
        };
      }

      throw error;
    }
  })();

  try {
    return await state.inFlight;
  } finally {
    state.inFlight = null;
  }
}

export async function GET(request) {
  try {
    const apiKey = process.env.GNEWS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "GNews API key is not configured.",
        },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedLimit = Number(
      searchParams.get("limit") || 10
    );

    const limit = Number.isFinite(requestedLimit)
      ? Math.min(10, Math.max(1, Math.floor(requestedLimit)))
      : 10;

    // Pass limit into getArticles.
    const result = await getArticles(apiKey, limit);

    return NextResponse.json({
      success: true,
      articles: result.articles.slice(0, limit),
      cached: result.cached,
      stale: Boolean(result.stale),
    });
  } catch (error) {
    console.error("Spaces GNews API error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error.message || "Unable to load entertainment news.",
      },
      { status: error.status || 500 }
    );
  }
}
