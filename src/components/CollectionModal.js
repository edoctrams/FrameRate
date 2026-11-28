"use client";

import { useEffect, useState } from "react";

export default function CollectionModal({
  open,
  mode = "create",
  initialCollection = null,
  saving = false,
  error = "",
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(initialCollection?.name || "");
    setDescription(initialCollection?.description || "");
    setIsPublic(
      initialCollection?.is_public !== undefined
        ? Boolean(initialCollection.is_public)
        : true
    );
    setValidationError("");
  }, [open, initialCollection]);

  if (!open) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Collection name is required.");
      return;
    }

    setValidationError("");
    onSubmit({
      name: trimmedName,
      description: description.trim(),
      isPublic,
    });
  };

  const displayError = validationError || error;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 px-4 py-10 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-[#252529] bg-[#151518] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#252529] pb-5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FF3B78]">
              Collections
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#F5F5F5]">
              {mode === "edit" ? "Edit Collection" : "Create Collection"}
            </h2>
            <p className="mt-1 text-xs text-[#85858C]">
              Cover artwork is automatically generated from the posters in your collection.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            disabled={saving}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mt-6">
            <label
              htmlFor="collection-name"
              className="text-sm font-medium text-[#85858C]"
            >
              Collection Name <span className="text-[#FF3B78]">*</span>
            </label>
            <input
              id="collection-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (validationError) setValidationError("");
              }}
              placeholder="e.g. Best Sci-Fi Movies, Christopher Nolan Collection…"
              className="mt-2 w-full rounded-xl border border-[#252529] bg-[#080808] px-4 py-3 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
            />
          </div>

          <div className="mt-5">
            <label
              htmlFor="collection-description"
              className="text-sm font-medium text-[#85858C]"
            >
              Description <span className="text-[#55555C]">(optional)</span>
            </label>
            <textarea
              id="collection-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="What ties these movies and series together?"
              className="mt-2 w-full resize-none rounded-xl border border-[#252529] bg-[#080808] px-4 py-3 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
            />
          </div>

          <div className="mt-5">
            <span className="text-sm font-medium text-[#85858C]">Visibility</span>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`rounded-xl border px-4 py-3 text-left transition ${
                  isPublic
                    ? "border-[#FF3B78] bg-[#FF3B78]/10 text-[#F5F5F5]"
                    : "border-[#252529] bg-[#080808] text-[#85858C] hover:border-[#FF3B78]/40"
                }`}
              >
                <span className="block text-sm font-bold">Public</span>
                <span className="mt-0.5 block text-[11px] text-[#85858C]">
                  Visible in Public Collections &amp; searchable
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`rounded-xl border px-4 py-3 text-left transition ${
                  !isPublic
                    ? "border-[#FF3B78] bg-[#FF3B78]/10 text-[#F5F5F5]"
                    : "border-[#252529] bg-[#080808] text-[#85858C] hover:border-[#FF3B78]/40"
                }`}
              >
                <span className="block text-sm font-bold">Private</span>
                <span className="mt-0.5 block text-[11px] text-[#85858C]">
                  Only visible to you
                </span>
              </button>
            </div>
          </div>

          {displayError && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
              {displayError}
            </div>
          )}

          <div className="mt-7 flex justify-end gap-3 border-t border-[#252529] pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="fr-button-secondary rounded-full"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!name.trim() || saving}
              className="fr-button rounded-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? mode === "edit"
                  ? "Saving..."
                  : "Creating..."
                : mode === "edit"
                  ? "Save Changes"
                  : "Create Collection"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
