import type { Product } from "./types";

const MOCK_SHOP_ENDPOINT = "https://mock.shop/api";

// Shape of the raw GraphQL response we care about. Anything we do not read is
// left untyped on purpose to keep this focused.
interface ProductsQueryResponse {
  data?: {
    products?: {
      edges: Array<{ node: RawProductNode }>;
    };
  };
  errors?: Array<{ message: string }>;
}

interface RawProductNode {
  id: string;
  title: string;
  description: string;
  productType: string;
  handle: string;
  featuredImage: { url: string } | null;
  variants: {
    edges: Array<{ node: { price: { amount: string; currencyCode: string } } }>;
  };
}

const PRODUCTS_QUERY = `
  query Products($first: Int!, $query: String) {
    products(first: $first, query: $query) {
      edges {
        node {
          id
          title
          description
          productType
          handle
          featuredImage {
            url
          }
          variants(first: 1) {
            edges {
              node {
                price {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  }
`;

async function runProductsQuery(
  first: number,
  query?: string,
): Promise<Product[]> {
  const res = await fetch(MOCK_SHOP_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: PRODUCTS_QUERY,
      variables: { first, query: query ?? null },
    }),
    // The catalog is static, but keep responses fresh during a demo.
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`mock.shop request failed with status ${res.status}`);
  }

  const json = (await res.json()) as ProductsQueryResponse;

  if (json.errors?.length) {
    throw new Error(`mock.shop returned errors: ${json.errors[0].message}`);
  }

  const edges = json.data?.products?.edges ?? [];
  return edges.map((edge) => normalizeProduct(edge.node));
}

function normalizeProduct(node: RawProductNode): Product {
  const firstVariant = node.variants.edges[0]?.node;
  return {
    id: node.id,
    title: node.title,
    description: node.description ?? "",
    productType: node.productType ?? "",
    handle: node.handle,
    image: node.featuredImage?.url ?? null,
    price: firstVariant?.price.amount ?? "0.0",
    currency: firstVariant?.price.currencyCode ?? "USD",
  };
}

// Score a product against the search terms. mock.shop's own query filter is
// limited, so when we fall back to a broad fetch we rank locally on how many
// terms appear in the title, product type, and description.
function scoreProduct(product: Product, terms: string[]): number {
  if (terms.length === 0) return 0;
  const title = product.title.toLowerCase();
  const type = product.productType.toLowerCase();
  const description = product.description.toLowerCase();

  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 3;
    if (type.includes(term)) score += 2;
    if (description.includes(term)) score += 1;
  }
  return score;
}

/**
 * Search the live mock.shop catalog and return normalized products.
 *
 * mock.shop's server-side query filtering is limited and the dataset is small,
 * so if the direct query returns weak results we fetch a broad set and rank it
 * locally by keyword relevance. Every product returned comes from a live
 * catalog query, never from the model.
 */
export async function searchProducts(
  query: string,
  first = 6,
): Promise<Product[]> {
  const trimmed = query.trim();

  // Try the targeted query first.
  let results = trimmed ? await runProductsQuery(first, trimmed) : [];

  // If the targeted query was empty or thin, fetch a broad set and rank it.
  if (results.length < first) {
    const broad = await runProductsQuery(50);
    const terms = trimmed
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);

    const ranked = broad
      .map((product) => ({ product, score: scoreProduct(product, terms) }))
      .sort((a, b) => b.score - a.score);

    // Prefer keyword matches; if nothing matched, just surface the catalog.
    const hasMatches = ranked.some((r) => r.score > 0);
    const broadResults = (hasMatches
      ? ranked.filter((r) => r.score > 0)
      : ranked
    ).map((r) => r.product);

    // Merge: targeted hits first, then broad results, de-duplicated by id.
    const merged: Product[] = [];
    const seen = new Set<string>();
    for (const product of [...results, ...broadResults]) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      merged.push(product);
    }
    results = merged;
  }

  return results.slice(0, first);
}

/**
 * Verify that a product id resolves in the live catalog. Used by the grounding
 * check to prove the agent never recommends a product that does not exist.
 */
export async function productExists(id: string): Promise<boolean> {
  const NODE_QUERY = `
    query ProductExists($id: ID!) {
      node(id: $id) {
        id
        __typename
      }
    }
  `;

  const res = await fetch(MOCK_SHOP_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: NODE_QUERY, variables: { id } }),
    cache: "no-store",
  });

  if (!res.ok) return false;

  const json = (await res.json()) as {
    data?: { node?: { id: string; __typename: string } | null };
  };

  const node = json.data?.node;
  return Boolean(node && node.id === id && node.__typename === "Product");
}
