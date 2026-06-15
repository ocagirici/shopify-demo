// A single product, normalized from the mock.shop Storefront response into a
// flat shape the UI and the agent can both consume.
export interface Product {
  id: string;
  title: string;
  description: string;
  productType: string;
  handle: string;
  image: string | null;
  price: string;
  currency: string;
  // Optional short reason the agent surfaced this product. Set client-side
  // when the agent recommends it, not part of the catalog data.
  reason?: string;
}

// One turn of the client-side conversation. Kept text-only so the history is
// easy to store in React state and send with each request.
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
