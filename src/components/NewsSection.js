
"use client";

import { useEffect, useState } from "react";

export default function NewsSection({ title }) {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!title) {
      setArticles([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadNews() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/news?title=${encodeURIComponent(title)}`,
          { signal: controller.signal }
        );

        const rawText = await response.text();
        let data = null;
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            data = null;
          }
        }

        if (!response.ok) {
          if (!controller.signal.aborted) {
            setArticles([]);
            setError(
              data?.error || "Unable to retrieve movie news right now."
            );
          }
          return;
        }

        setArticles(data?.articles || []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setArticles([]);
          setError("Unable to retrieve movie news right now.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadNews();

    return () => controller.abort();
  }, [title]);

  const formatDate = (date) => {
    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return "Recently published";
    }

    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section className="mt-12">
      <div className="mb-6">
        <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#FF3B78]">
          Stay Updated
        </span>

        <h2 className="mt-2 text-3xl font-black text-[#F5F5F5]">
          Latest News<span className="text-[#FF3B78]">.</span>
        </h2>

        <p className="mt-2 text-sm text-[#85858C]">
          Recent news and updates about {title}.
        </p>
      </div>

      {loading && (
        <p className="py-10 text-center text-[#85858C]">
          Fetching latest news...
        </p>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-400">
          {error}
        </div>
      )}

      {!loading && !error && articles.length === 0 && (
        <div className="rounded-xl border border-[#252529] p-8 text-center">
          <p className="font-semibold text-[#F5F5F5]">
            No recent news found
          </p>
          <p className="mt-2 text-sm text-[#85858C]">
            Check back later for new updates.
          </p>
        </div>
      )}

      {!loading && articles.length > 0 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <a
              key={article.url}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="
                group overflow-hidden rounded-xl
                border border-[#252529] bg-[#151518]
                transition hover:border-[#FF3B78]
              "
            >
              {article.image && (
                <div
                  className="
                    aspect-video w-full bg-[#252529]
                    bg-cover bg-center
                  "
                  role="img"
                  aria-label={article.title}
                  style={{
                    backgroundImage:
                      `url("${article.image}")`,
                  }}
                />
              )}

              <div className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B78]">
                  {article.source}
                </p>

                <h3 className="
                  mt-2 line-clamp-2 text-base
                  font-bold text-[#F5F5F5]
                  transition group-hover:text-[#FF3B78]
                ">
                  {article.title}
                </h3>

                <p className="
                  mt-2 line-clamp-3 text-sm
                  leading-relaxed text-[#85858C]
                ">
                  {article.description || "Read the full article for details."}
                </p>

                <div className="
                  mt-4 flex items-center
                  justify-between text-xs
                ">
                  <span className="text-[#85858C]">
                    {formatDate(article.publishedAt)}
                  </span>

                  <span className="font-semibold text-[#FF3B78]">
                    Read More ↗
                  </span>
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
