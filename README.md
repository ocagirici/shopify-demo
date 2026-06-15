# Conversational Shopping Demo

A small e-commerce storefront with an AI agent that recommends real products
from a live catalog. It showcases agentic, real-time personalization on top of
the Shopify ecosystem.

The core feature is a **grounded recommendation agent**: it never invents
products. Every recommendation comes from a live catalog query against Shopify's
hosted mock Storefront API.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS
- Anthropic Messages API with tool use (model `claude-sonnet-4-6`)
- Data from [mock.shop](https://mock.shop/api), Shopify's hosted mock Storefront
  API (no auth, realistic product data)

## How it works

- `lib/shopify.ts` queries mock.shop and returns typed `Product[]`. Because
  mock.shop's server-side filtering is limited, weak results fall back to a
  broad fetch that is ranked locally by keyword relevance.
- `app/api/chat/route.ts` runs an Anthropic tool-use loop. It registers one
  tool, `search_products`, and loops while the model wants to call it. The agent
  is instructed to always search before recommending and never invent products.
  The response is `{ reply, products }`, where `products` is the grounded set the
  tool surfaced during the turn.
- `app/page.tsx` renders a featured product grid (fetched live on load) and the
  chat panel. The chat keeps conversation history client-side and sends it with
  each request.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Add your Anthropic API key. Copy the example env file and fill it in:

   ```bash
   cp .env.local.example .env.local
   ```

   Then set `ANTHROPIC_API_KEY` in `.env.local`. Get a key at
   [console.anthropic.com](https://console.anthropic.com). The key is read from
   `process.env.ANTHROPIC_API_KEY` on the server only; it is never exposed to the
   browser.

3. Run the dev server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Try it

In the chat panel, type an intent like:

- "Gift for someone who loves hiking, under $100"
- "Something cozy for working from home"
- "A standout piece for a summer wedding"

The assistant replies with a short reason for each pick and renders the matching
products as cards.

## Grounding check (eval)

`scripts/grounding-check.ts` runs several sample shopper prompts through the
`/api/chat` endpoint and asserts that every product the agent recommends
actually resolves in the mock.shop catalog. This proves demo reliability: no
hallucinated products in front of a prospect.

With the dev server running in one terminal:

```bash
npm run grounding-check
```

It prints a per-prompt PASS/FAIL line and a final summary, and exits non-zero if
any recommended product cannot be found in the catalog. Point it at a different
host with `BASE_URL`, e.g. `BASE_URL=http://localhost:3001 npm run grounding-check`.

## Project structure

```
app/
  api/chat/route.ts   Anthropic tool-use loop (the agent)
  page.tsx            Storefront page (featured grid + chat)
  layout.tsx          Root layout
  globals.css         Tailwind entry
components/
  Chat.tsx            Client chat panel with history
  ProductCard.tsx     Single product card
  ProductGrid.tsx     Responsive product grid
lib/
  shopify.ts          mock.shop catalog access + product verification
  types.ts            Shared Product and ChatMessage types
scripts/
  grounding-check.ts  Eval: verifies recommendations exist in the catalog
```
