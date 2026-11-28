import Link from "next/link";

export default function EmptyState({
  title,
  description,
  actionLabel,
  actionHref = "/",
  onAction = null,
  secondaryAction,
}) {
  return (
    <div className="fr-panel mt-16 rounded-2xl p-12 text-center">
      <span className="fr-label">Frame Rate</span>
      <h2 className="mt-5 text-2xl font-bold text-[#F5F5F5]">{title}</h2>
      <p className="mt-3 text-[#85858C]">{description}</p>

      {actionLabel && (
        onAction ? (
          <button
            type="button"
            onClick={onAction}
            className="fr-button mt-6 inline-flex"
          >
            {actionLabel}
          </button>
        ) : (
          <Link
            href={actionHref}
            className="fr-button mt-6 inline-flex"
          >
            {actionLabel}
          </Link>
        )
      )}

      {secondaryAction}
    </div>
  );
}
