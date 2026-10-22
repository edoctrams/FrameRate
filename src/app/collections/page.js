"use client";

import { useEffect, useState } from "react";
import Navbar from "../../components/navbar";
import EmptyState from "../../components/EmptyState";
import CollectionCard from "../../components/CollectionCard";
import SignInGate from "../../components/SignInGate";
import { getCurrentUser } from "../../lib/auth";
import { safeGetItem, safeSetItem } from "../../lib/storage";

export default function CollectionsPage() {
  const [collections, setCollections] = useState([]);
  const [showGate, setShowGate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadCollections() {
      try {
        const response = await fetch("/api/collections");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data?.error || "Failed to load collections");
        }

        setCollections(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Collections loading error:", error);
        setError(error.message || "Failed to load collections");
        setCollections([]);
      } finally {
        setLoading(false);
      }
    }

    loadCollections();
  }, []);

  const sortedCollections = [...collections].sort(
    (a, b) => (b.likes || 0) - (a.likes || 0)
  );

  const toggleLike = (collectionId) => {
    if (!getCurrentUser()) {
      setShowGate(true);
      return;
    }

    const votedKey = `collection-voted-${collectionId}`;
    const hasVoted = safeGetItem(votedKey, false) === true;

    if (hasVoted) {
      return;
    }

    const updated = collections.map((collection) => {
      if (String(collection.id) !== String(collectionId)) {
        return collection;
      }

      return {
        ...collection,
        likes: (collection.likes || 0) + 1,
      };
    });

    setCollections(updated);
    safeSetItem(votedKey, true);
  };

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <section className="px-2 pb-4 pt-12 sm:px-8">
          <span className="fr-label">Curated By The Community</span>

          <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
            Collections<span className="text-[#FF3B78]">.</span>
          </h1>

          <p className="mt-3 max-w-2xl text-base text-[#85858C]">
            Community curated movie lists — discover what people are collecting.
          </p>
        </section>

        {loading ? (
          <div className="px-2 py-20 text-center text-[#85858C] sm:px-8">
            Loading collections...
          </div>
        ) : error ? (
          <div className="mx-2 mt-10 rounded-xl border border-red-500/30 bg-red-500/10 p-6 sm:mx-8">
            <p className="text-sm font-semibold text-red-400">
              Failed to load collections
            </p>
            <p className="mt-2 break-words text-sm text-[#85858C]">
              {error}
            </p>
          </div>
        ) : sortedCollections.length === 0 ? (
          <EmptyState
            title="No collections yet"
            description="Create your first collection from a movie page."
            actionLabel="Explore Movies"
            actionHref="/dashboard-new"
          />
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {sortedCollections.map((collection) => {
              const hasVoted =
                safeGetItem(
                  `collection-voted-${collection.id}`,
                  false
                ) === true;

              return (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                  onLike={hasVoted ? () => {} : toggleLike}
                />
              );
            })}
          </div>
        )}
      </div>

      <SignInGate
        open={showGate}
        action="like collections"
        onClose={() => setShowGate(false)}
      />
    </main>
  );
}