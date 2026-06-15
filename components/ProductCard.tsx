import type { Product } from "@/lib/types";

function formatPrice(amount: string, currency: string): string {
  const value = Number(amount);
  if (Number.isNaN(value)) return `${amount} ${currency}`;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export default function ProductCard({ product }: { product: Product }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="aspect-square w-full overflow-hidden bg-neutral-100">
        {product.image ? (
          // Plain img keeps the demo dependency-free; no image host config needed.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image}
            alt={product.title}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-neutral-400">
            No image
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-medium leading-snug text-neutral-900">
            {product.title}
          </h3>
          <span className="shrink-0 text-sm font-semibold text-neutral-900">
            {formatPrice(product.price, product.currency)}
          </span>
        </div>

        {product.reason ? (
          <p className="text-sm leading-snug text-emerald-700">
            {product.reason}
          </p>
        ) : (
          product.description && (
            <p className="line-clamp-3 text-sm leading-snug text-neutral-500">
              {product.description}
            </p>
          )
        )}
      </div>
    </article>
  );
}
