// Flags from the user's own rules: a budget under their minimum, a date tighter
// than their usual notice, more revisions than they include. Pure; runs on the server.
import * as chrono from "chrono-node";
import { bestPerSlot } from "./readiness";
import type { Flag, Item } from "./types";
import { CURRENCY_SYMBOL, type Currency, type WorkProfile } from "./work-profile";

const SYMBOLS: [RegExp, Currency][] = [
  [/₹|\brs\.?|\binr\b|rupees?/i, "INR"],
  [/\$|\busd\b|dollars?/i, "USD"],
  [/€|\beur\b|euros?/i, "EUR"],
  [/£|\bgbp\b|pounds?/i, "GBP"],
  [/\baed\b|dirhams?/i, "AED"],
];

const MULTIPLIERS: [RegExp, number][] = [
  [/^(?:cr|crores?)$/i, 10_000_000],
  [/^(?:l|lakhs?|lacs?)$/i, 100_000],
  [/^k$/i, 1_000],
];

/** "Rs 30,000" -> 30000 INR, "around 30k" -> 30000, "$1.5k" -> 1500 USD. Null if no number. */
export function parseAmount(text: string): { amount: number; currency: Currency | null } | null {
  const m = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakhs?|lacs?|cr|crores?)?\b/i);
  if (!m) return null;
  let amount = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  const unit = m[2];
  if (unit) for (const [re, x] of MULTIPLIERS) if (re.test(unit)) amount *= x;
  const currency = SYMBOLS.find(([re]) => re.test(text))?.[1] ?? null;
  return { amount: Math.round(amount), currency };
}

export function formatMoney(amount: number, currency: Currency): string {
  const locale = currency === "INR" ? "en-IN" : "en-GB";
  return `${CURRENCY_SYMBOL[currency]}${amount.toLocaleString(locale)}`;
}

const DAY = 24 * 60 * 60 * 1000;

export function computeFlags(items: Item[], profile: WorkProfile, now = new Date()): Flag[] {
  const flags: Flag[] = [];
  const best = bestPerSlot(items);
  const { minBudget, leadDays, revisions } = profile.rules;
  let n = 0;
  const add = (itemId: string | null, title: string, detail: string) =>
    flags.push({ id: `f${++n}`, itemId, title, detail });

  // ---- budget under the minimum ----
  const budget = best.get("budget");
  if (minBudget && budget) {
    const said = parseAmount(`${budget.value ?? ""} ${budget.quote ?? ""}`);
    const sameCurrency = !said?.currency || said.currency === profile.currency;
    if (said && sameCurrency && said.amount > 0 && said.amount < minBudget) {
      add(
        budget.id,
        "Below your minimum",
        `They mentioned ${formatMoney(said.amount, profile.currency)}. Your projects start at ${formatMoney(minBudget, profile.currency)}.`,
      );
    } else if (budget.status !== "confirmed") {
      add(budget.id, "No budget yet", `Share your starting price (${formatMoney(minBudget, profile.currency)}) before you spend time on scope.`);
    }
  }

  // ---- date tighter than the usual notice ----
  const deadline = best.get("deadline");
  if (leadDays && deadline) {
    const raw = deadline.value ?? deadline.quote ?? "";
    const date = deadline.status === "confirmed" ? safeDate(raw, now) : null;
    if (date) {
      const days = Math.ceil((date.getTime() - now.getTime()) / DAY);
      if (days < 0) add(deadline.id, "Date has passed", `"${raw}" is already behind us. Confirm the real date.`);
      else if (days < leadDays)
        add(deadline.id, "Tighter than your usual notice", `"${raw}" is ${days} day${days === 1 ? "" : "s"} away. You usually need ${leadDays}.`);
    } else if (/asap|urgent|quick|soon|immediately|tomorrow|today/i.test(raw)) {
      add(deadline.id, "Rush request", `"${raw}" needs a real date. You usually need ${leadDays} days.`);
    }
  }

  // ---- more revisions than included ----
  const rev = best.get("revisions");
  if (revisions !== null && rev) {
    const text = `${rev.value ?? ""} ${rev.quote ?? ""}`;
    const count = Number(text.match(/\d+/)?.[0]);
    if (/unlimited|as many|endless/i.test(text)) {
      add(rev.id, "Unlimited revisions", `You include ${revisions} round${revisions === 1 ? "" : "s"}. Agree on a number before quoting.`);
    } else if (Number.isFinite(count) && count > revisions) {
      add(rev.id, "More revisions than you include", `They expect ${count}. You include ${revisions}.`);
    }
  }
  return flags;
}

function safeDate(text: string, now: Date): Date | null {
  try {
    return chrono.parseDate(text, now, { forwardDate: true });
  } catch {
    return null;
  }
}
