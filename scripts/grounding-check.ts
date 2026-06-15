/**
 * Grounding check: a small eval that proves the agent never recommends a
 * product that does not exist in the live mock.shop catalog.
 *
 * For each sample shopper prompt it calls the running /api/chat endpoint, then
 * verifies that every product id the agent surfaced resolves in the catalog.
 *
 * Usage:
 *   1. Start the app:        npm run dev
 *   2. Run the check:        npm run grounding-check
 *
 * Override the target with BASE_URL, e.g. BASE_URL=http://localhost:3001
 */

import { productExists } from "../lib/shopify";
import type { Product } from "../lib/types";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

const PROMPTS = [
  "Gift for someone who loves hiking, under $100",
  "I need a comfortable t-shirt for everyday wear",
  "Something nice to wear to a summer wedding",
  "Looking for a warm jacket for cold weather",
  "Show me a stylish bag I can carry to work",
  "What snowboard would you recommend for a beginner?",
];

interface ChatResponse {
  reply?: string;
  products?: Product[];
  error?: string;
}

interface PromptResult {
  prompt: string;
  passed: boolean;
  productCount: number;
  detail: string;
}

async function checkPrompt(prompt: string): Promise<PromptResult> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: prompt }] }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      prompt,
      passed: false,
      productCount: 0,
      detail: `request failed: ${message}`,
    };
  }

  const data = (await res.json()) as ChatResponse;

  if (!res.ok) {
    return {
      prompt,
      passed: false,
      productCount: 0,
      detail: `endpoint error: ${data.error ?? res.status}`,
    };
  }

  const products = data.products ?? [];

  // Verify every surfaced product id resolves in the live catalog.
  const checks = await Promise.all(
    products.map(async (p) => ({
      id: p.id,
      title: p.title,
      exists: await productExists(p.id),
    })),
  );

  const missing = checks.filter((c) => !c.exists);

  if (missing.length > 0) {
    const names = missing.map((m) => `${m.title} (${m.id})`).join(", ");
    return {
      prompt,
      passed: false,
      productCount: products.length,
      detail: `hallucinated/unresolved products: ${names}`,
    };
  }

  return {
    prompt,
    passed: true,
    productCount: products.length,
    detail:
      products.length === 0
        ? "no products recommended (still grounded)"
        : `all ${products.length} products verified in catalog`,
  };
}

async function main() {
  console.log(`Grounding check against ${BASE_URL}\n`);

  const results: PromptResult[] = [];
  for (const prompt of PROMPTS) {
    process.stdout.write(`- "${prompt}" ... `);
    const result = await checkPrompt(prompt);
    results.push(result);
    console.log(result.passed ? "PASS" : "FAIL");
    console.log(`    ${result.detail}`);
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  console.log("\n----------------------------------------");
  console.log(`Summary: ${passed} passed, ${failed} failed`);
  console.log("----------------------------------------");

  if (failed > 0) {
    console.log(
      "\nFAIL: the agent surfaced products that do not exist in the catalog.",
    );
    process.exit(1);
  }

  console.log(
    "\nPASS: every recommended product exists in the live catalog. No hallucinations.",
  );
}

main().catch((err) => {
  console.error("Grounding check crashed:", err);
  process.exit(1);
});
