import type { BriefSection, ChecklistEntry, Item } from "@/lib/types";
import { TO_BE_CONFIRMED } from "@/lib/types";

/**
 * The printable scope sheet (Download PDF uses the browser's print to PDF). Hidden on screen.
 * Lists only what the client said; everything else is under "Not included until confirmed".
 */
export function ScopeSheet({
  title,
  items,
  brief,
  checklist,
}: {
  title: string;
  items: Item[];
  brief: BriefSection[];
  checklist: ChecklistEntry[];
}) {
  const confirmed = items.filter((i) => i.status === "confirmed");
  const open = items.filter((i) => i.status !== "confirmed");
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <article className="hidden text-[11pt] leading-relaxed text-black print:block">
      <div className="border-b-2 border-black pb-3">
        <p className="text-[9pt] uppercase tracking-widest">Scope sheet · {date}</p>
        <h1 className="font-serif text-[24pt] leading-tight">{title.trim() || "Untitled project"}</h1>
      </div>

      <h2 className="mt-5 font-serif text-[14pt]">Agreed so far</h2>
      {confirmed.length ? (
        <ul className="mt-1 list-disc pl-5">
          {confirmed.map((i) => (
            <li key={i.id}>
              <strong>{i.label}:</strong> {i.value ?? ""} {i.quote && <em>(client: “{i.quote}”)</em>}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing is confirmed yet.</p>
      )}

      <h2 className="mt-5 font-serif text-[14pt]">Not included until confirmed</h2>
      {open.length ? (
        <ul className="mt-1 list-disc pl-5">
          {open.map((i) => (
            <li key={i.id}>
              <strong>{i.label}</strong> ({i.status === "unclear" ? "unclear" : "not discussed"})
            </li>
          ))}
        </ul>
      ) : (
        <p>Everything in this brief is confirmed.</p>
      )}

      {brief
        .filter((s) => s.content.trim() && !s.content.includes(TO_BE_CONFIRMED))
        .map((s) => (
          <section key={s.key} className="mt-4 break-inside-avoid">
            <h3 className="font-semibold">{s.title}</h3>
            <p className="whitespace-pre-wrap">{s.content}</p>
          </section>
        ))}

      {checklist.some((c) => c.text.trim()) && (
        <section className="mt-5 break-inside-avoid">
          <h2 className="font-serif text-[14pt]">Deliverables</h2>
          <ul className="mt-1 pl-1">
            {checklist
              .filter((c) => c.text.trim())
              .map((c) => (
                <li key={c.id}>☐ {c.text}</li>
              ))}
          </ul>
        </section>
      )}
      <p className="mt-8 border-t border-black pt-2 text-[8pt]">
        Prepared with BriefReady. Items marked “not included until confirmed” are outside this quote until agreed in writing.
      </p>
    </article>
  );
}
