import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { searchProducts } from "@/lib/shopify";
import type { ChatMessage, Product } from "@/lib/types";

const MODEL = "claude-haiku-4-5";
// Safety cap so a misbehaving loop can never run forever.
const MAX_TURNS = 6;

const SYSTEM_PROMPT = `You are a warm, concise shopping assistant for an online store.

Your job is to help shoppers find products from the store's live catalog.

Rules:
- Always call the search_products tool before recommending anything. Never invent or describe products that the tool did not return.
- Recommend 1 to 3 products that best match the shopper's intent. For each one, give a short, specific reason it fits.
- If the tool returns nothing useful, say so honestly and ask a clarifying question.
- Never make up prices, names, or details. Only use what the tool returned.
- If you can't find a good match, do not suggest a different category or type of product. Just say you couldn't find anything and ask a clarifying question.
- If you find exacly what the shopper is looking for, do not suggest other types of products. Just confirm the match and ask if they want to purchase it.
- Do not use formatting like markdown or HTML. Just plain text.
- Make every suggestion a new line. Use double line break to separate each product recommendation.
- If the shopper asks a question which is unrelated to shopping, politely decline to answer and redirect them to the store catalog.`;

const SEARCH_TOOL: Anthropic.Tool = {
  name: "search_products",
  description:
    "Search the live store catalog for products matching a shopper's intent. " +
    "Returns real products with id, title, description, price, and currency. " +
    "Call this before recommending any product.",
  input_schema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "What to search for, e.g. 'hiking gear', 'gift under 100', 'running shoes'.",
      },
      maxResults: {
        type: "integer",
        description: "Maximum number of products to return (1-10). Defaults to 6.",
      },
    },
    required: ["query"],
  },
};

interface ChatRequestBody {
  messages: ChatMessage[];
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not set on the server." },
      { status: 500 },
    );
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json(
      { error: "Request must include a non-empty messages array." },
      { status: 400 },
    );
  }

  const client = new Anthropic({ apiKey });

  // Build the running conversation from the client-side history.
  const messages: Anthropic.MessageParam[] = body.messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Products surfaced by the tool during this turn, de-duplicated by id. This
  // is the grounded set we return to the client to render as cards.
  const surfaced = new Map<string, Product>();

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        tools: [SEARCH_TOOL],
        messages,
      });

      if (response.stop_reason !== "tool_use") {
        const reply = response.content
          .filter((block): block is Anthropic.TextBlock => block.type === "text")
          .map((block) => block.text)
          .join("\n")
          .trim();

        return NextResponse.json({
          reply,
          products: Array.from(surfaced.values()),
        });
      }

      // Echo the assistant's tool_use turn back into the conversation.
      messages.push({ role: "assistant", content: response.content });

      // Execute every tool call the model requested and collect the results.
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use" || block.name !== "search_products") {
          continue;
        }

        const input = block.input as { query?: string; maxResults?: number };
        const query = typeof input.query === "string" ? input.query : "";
        const maxResults =
          typeof input.maxResults === "number"
            ? Math.min(Math.max(input.maxResults, 1), 10)
            : 6;

        const products = await searchProducts(query, maxResults);
        for (const product of products) {
          surfaced.set(product.id, product);
        }

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(
            products.map((p) => ({
              id: p.id,
              title: p.title,
              description: p.description,
              productType: p.productType,
              price: p.price,
              currency: p.currency,
            })),
          ),
        });
      }

      messages.push({ role: "user", content: toolResults });
    }

    // Hit the turn cap without a final answer. Return what we have.
    return NextResponse.json({
      reply:
        "Sorry, I had trouble putting together a recommendation. Could you try rephrasing what you are looking for?",
      products: Array.from(surfaced.values()),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
