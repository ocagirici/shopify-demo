import Chat from "@/components/Chat";
import ProductGrid from "@/components/ProductGrid";
import { searchProducts } from "@/lib/shopify";
import type { Product } from "@/lib/types";

// Featured products are fetched on the server at request time from the live
// catalog using a generic query.
export const dynamic = "force-dynamic";

export default async function Home() {
  let featured: Product[] = [];
  let featuredError = false;

  try {
    featured = await searchProducts("featured", 8);
  } catch {
    featuredError = true;
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
          Conversational commerce
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">
          The Storefront
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">
          Browse the catalog, or ask the assistant for a recommendation. It
          searches a live product feed in real time and only suggests items that
          actually exist.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_400px]">
        <section>
          <h2 className="mb-4 text-sm font-semibold text-neutral-900">
            Featured products
          </h2>
          {featuredError ? (
            <p className="text-sm text-red-700">
              Could not load the catalog right now. Please try again shortly.
            </p>
          ) : (
            <ProductGrid
              products={featured}
              emptyLabel="No featured products available."
            />
          )}
        </section>

        <aside className="lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]">
          <Chat />
        </aside>
      </div>
    </main>
  );
}
