"use client";

import { useRef, useState } from "react";
import type { ChatMessage, Product } from "@/lib/types";
import ProductGrid from "./ProductGrid";

// A rendered turn in the chat panel. Assistant turns may carry the grounded
// products the agent surfaced for that reply.
interface DisplayTurn {
  role: "user" | "assistant";
  content: string;
  products?: Product[];
}

const SUGGESTIONS = [
  "Gift for someone who loves hiking, under $100",
  "Something cozy for working from home",
  "A standout piece for a summer wedding",
];

export default function Chat() {
  const [turns, setTurns] = useState<DisplayTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function send(message: string) {
    const text = message.trim();
    if (!text || loading) return;

    setError(null);
    setInput("");

    const nextTurns: DisplayTurn[] = [...turns, { role: "user", content: text }];
    setTurns(nextTurns);
    setLoading(true);

    // Send the full text-only history so the agent has context each turn.
    const history: ChatMessage[] = nextTurns.map((t) => ({
      role: t.role,
      content: t.content,
    }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Something went wrong.");
      }

      const products: Product[] = Array.isArray(data.products)
        ? data.products
        : [];

      setTurns((prev) => [
        ...prev,
        { role: "assistant", content: data.reply ?? "", products },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      // Scroll the newest content into view after the DOM updates.
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      });
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <div className="flex h-full flex-col rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="border-b border-neutral-200 px-5 py-4">
        <h2 className="text-sm font-semibold text-neutral-900">
          Shopping assistant
        </h2>
        <p className="text-xs text-neutral-500">
          Tell it what you are looking for. Every pick comes from the live
          catalog.
        </p>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
      >
        {turns.length === 0 && !loading && (
          <div className="space-y-3">
            <p className="text-sm text-neutral-500">Try one of these:</p>
            <div className="flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="rounded-lg border border-neutral-200 px-3 py-2 text-left text-sm text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn, i) => (
          <div key={i} className="space-y-3">
            <div
              className={
                turn.role === "user"
                  ? "ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-neutral-900 px-4 py-2 text-sm text-white"
                  : "w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-neutral-100 px-4 py-2 text-sm text-neutral-900"
              }
            >
              {turn.content || (turn.role === "assistant" ? "…" : "")}
            </div>

            {turn.role === "assistant" &&
              turn.products &&
              turn.products.length > 0 && (
                <ProductGrid products={turn.products} />
              )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-neutral-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-neutral-400" />
            Finding the right products…
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-neutral-200 px-5 py-4"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for a recommendation…"
          disabled={loading}
          className="flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none transition focus:border-neutral-400 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
