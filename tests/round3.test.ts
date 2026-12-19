import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { cleanTranscript, encodeWav, looksLikeWav, rms } from "@/lib/audio";
import { agendaFrom, callAnalysisText, callSummary, clientSpeech, formatClock, mergeAgenda, settledOnCall } from "@/lib/call";
import { appendReply, appendTurn, splitConversation } from "@/lib/changes";
import {
  extractClientText,
  fromResendEmail,
  hashOfAddress,
  inboxAddress,
  normalizeSubject,
  parseInbound,
  parseMailboxHash,
  projectRefOf,
} from "@/lib/inbound-email";
import { createNoteSchema, preview } from "@/lib/notes";
import { batches, buildNotionBlocks, compactId, notionTitle, pageTitle, richText } from "@/lib/notion";
import { editsFromResult } from "@/lib/persist";
import { generateInviteToken, hashInviteToken, INVITE_TOKEN, inviteErrorMessage, inviteSchema } from "@/lib/team";

const TOKEN = "abcd1234efgh5678";

describe("conversation turns", () => {
  it("keeps replies, emails and call notes apart", () => {
    let t = "Need a 5 page website for my cafe.";
    t = appendReply(t, "Budget is 30k.");
    t = appendTurn(t, "email", "Launch by 20 January.");
    t = appendTurn(t, "call", "We want online ordering too.");
    expect(splitConversation(t).map((x) => x.kind)).toEqual(["message", "reply", "email", "call"]);
    expect(t).not.toMatch(/\d{4}-\d{2}-\d{2}/); // markers carry no dates
  });
});

describe("inbound email", () => {
  it("reads the token and the optional project from the address", () => {
    expect(hashOfAddress(`Ravi <abc+${TOKEN}.0f1e2d3c@inbound.postmarkapp.com>`)).toBe(`${TOKEN}.0f1e2d3c`);
    expect(parseMailboxHash(`${TOKEN}.0f1e2d3c`)).toEqual({ token: TOKEN, projectRef: "0f1e2d3c" });
    expect(parseMailboxHash("not-a-token")).toEqual({ token: null, projectRef: null });
    expect(inboxAddress("abc@inbound.postmarkapp.com", TOKEN)).toBe(`abc+${TOKEN}@inbound.postmarkapp.com`);
    expect(inboxAddress("<anything>@xyz.resend.app", TOKEN)).toBe(`inbox+${TOKEN}@xyz.resend.app`);
    expect(inboxAddress(" Inbox@XYZ.resend.app ", TOKEN)).toBe(`inbox+${TOKEN}@xyz.resend.app`);
    expect(inboxAddress("not-an-address", TOKEN)).toBeNull();
    expect(projectRefOf("0F1E2D3C-aaaa-bbbb-cccc-dddddddddddd")).toBe("0f1e2d3c");
  });

  it("parses Postmark's webhook body", () => {
    const e = parseInbound({
      FromFull: { Email: "Ravi@Client.com", Name: "Ravi" },
      ToFull: [{ Email: `abc+${TOKEN}@inbound.postmarkapp.com`, MailboxHash: TOKEN }],
      Subject: "Re: Website",
      TextBody: "Sounds good, budget is 40k.",
      Headers: [
        { Name: "Message-ID", Value: "<m2@client.com>" },
        { Name: "In-Reply-To", Value: "<m1@client.com>" },
      ],
    });
    expect(e).toMatchObject({ token: TOKEN, from: "ravi@client.com", messageId: "<m2@client.com>", refs: ["<m1@client.com>"] });
  });

  it("parses the generic shape and rejects junk", () => {
    expect(parseInbound({ to: `x+${TOKEN}@mail.test`, text: "Hello there, need a logo." })?.token).toBe(TOKEN);
    expect(parseInbound({ nope: true })).toBeNull();
  });

  it("takes the forwarded message without its header lines", () => {
    const raw = [
      "FYI",
      "",
      "---------- Forwarded message ---------",
      "From: Ravi Kumar <ravi@client.com>",
      "Date: Mon, 14 Dec 2026 at 10:02",
      "Subject: Website",
      "To: me@studio.com",
      "",
      "Hi, we need a 5 page website for our clinic. Budget around 50k.",
    ].join("\n");
    const out = extractClientText(raw);
    expect(out.forwarded).toBe(true);
    expect(out.originalFrom).toBe("ravi@client.com");
    expect(out.text).toBe("Hi, we need a 5 page website for our clinic. Budget around 50k.");
    expect(out.text).not.toMatch(/14 Dec/); // a Date header would be read as a deadline
  });

  it("drops quoted history and signatures from replies", () => {
    const raw = "Yes, launch on 20 Jan works.\n\n-- \nRavi\n\nOn Mon, 14 Dec 2026, Me <me@studio.com> wrote:\n> When do you need it?";
    expect(extractClientText(raw).text).toBe("Yes, launch on 20 Jan works.");
    expect(normalizeSubject("Re: FWD: Website redesign")).toBe("website redesign");
  });

  it("reads a Resend received email", () => {
    const e = fromResendEmail({
      to: ["someone-else@example.com"],
      received_for: [`inbox+${TOKEN}@brief.resend.app`],
      from: '"Riya Shah" <Riya@SweetCrumbs.in>',
      subject: "Re: Website quote",
      text: null,
      html: "<p>Launch on 20 Jan.</p><p>Budget 40k.</p>",
      headers: { "Message-ID": "<m2@mail.gmail.com>", "In-Reply-To": "<m1@mail.gmail.com>" },
      message_id: "<m2@mail.gmail.com>",
    });
    expect(e).toMatchObject({
      token: TOKEN,
      projectRef: null,
      from: "riya@sweetcrumbs.in",
      fromName: "Riya Shah",
      subject: "Re: Website quote",
      messageId: "<m2@mail.gmail.com>",
      refs: ["<m1@mail.gmail.com>"],
    });
    expect(e?.text).toContain("Launch on 20 Jan.");
    expect(fromResendEmail({ to: ["x@y.z"], text: "  ", html: null })).toBeNull();
  });
});

describe("sending an approved reply (MIME)", async () => {
  const { buildMime, encodeHeader, toBase64Url } = await import("@/lib/mime");
  const parse = (mime: string) => {
    const [head, body] = mime.split("\r\n\r\n");
    const headers = Object.fromEntries(head.split("\r\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 2)]));
    return { headers, body: Buffer.from(body.replace(/\r\n/g, ""), "base64").toString("utf8") };
  };

  it("replies in the client's thread", () => {
    const m = parse(
      buildMime({
        from: "me@gmail.com",
        to: "riya@sweetcrumbs.in",
        subject: "Re: Website quote",
        body: "Hi Riya,\n1. Budget?\n2. Launch date?",
        inReplyTo: "<m2@mail.gmail.com>",
        references: ["<m1@mail.gmail.com>", "<m2@mail.gmail.com>"],
      }),
    );
    expect(m.headers).toMatchObject({
      From: "me@gmail.com",
      To: "riya@sweetcrumbs.in",
      Subject: "Re: Website quote",
      "In-Reply-To": "<m2@mail.gmail.com>",
      References: "<m1@mail.gmail.com> <m2@mail.gmail.com>",
    });
    expect(m.body).toBe("Hi Riya,\r\n1. Budget?\r\n2. Launch date?");
  });

  it("can't be tricked into extra headers, and encodes non-English subjects", () => {
    const mime = buildMime({ from: "me@gmail.com", to: "a@b.co\r\nBcc: evil@x.com", subject: "Hi\r\nBcc: evil@x.com", body: "x", inReplyTo: "not an id" });
    expect(mime.split("\r\n\r\n")[0]).not.toMatch(/^Bcc:/m);
    expect(mime).not.toMatch(/In-Reply-To/);
    expect(encodeHeader("₹30k ka quote")).toBe(`=?UTF-8?B?${Buffer.from("₹30k ka quote").toString("base64")}?=`);
    expect(toBase64Url("a?b>c")).not.toMatch(/[+/=]/);
  });
});

describe("reply links", async () => {
  const { gmailLink, outlookLink } = await import("@/lib/reply");
  it("opens a filled-in reply in Gmail and Outlook", () => {
    const g = new URL(gmailLink("Re: Website & app", "Hi Riya,\n1. Budget?", "riya@x.in"));
    expect(g.host).toBe("mail.google.com");
    expect(Object.fromEntries(g.searchParams)).toMatchObject({ view: "cm", to: "riya@x.in", su: "Re: Website & app", body: "Hi Riya,\n1. Budget?" });
    const o = new URL(outlookLink("Re: Website", "Hi", null));
    expect(o.searchParams.get("subject")).toBe("Re: Website");
    expect(o.searchParams.get("to")).toBe("");
  });
});

describe("Notion export", async () => {
  const result = await analyze("Need a 5 page website for my bakery by 20 January 2027. Budget Rs 40,000. No online payments.");
  const edits = editsFromResult(result);

  it("builds a page with the review, questions and conversation", () => {
    const blocks = buildNotionBlocks({ result, edits, url: "https://example.test/briefs/1" });
    const types = blocks.map((b) => b.type);
    expect(types[0]).toBe("callout");
    expect(types).toContain("heading_2");
    expect(types).toContain("quote");
    expect(JSON.stringify(blocks)).toContain("Conversation");
    expect(notionTitle({ result, edits })).toBe(edits.title);
  });

  it("respects Notion's limits", () => {
    expect(richText("x".repeat(4500)).map((t) => t.text.content.length)).toEqual([2000, 2000, 500]);
    expect(batches(Array.from({ length: 250 }, (_, i) => i)).map((b) => b.length)).toEqual([100, 100, 50]);
    expect(pageTitle({ properties: { Name: { type: "title", title: [{ plain_text: "Clients" }] } } })).toBe("Clients");
    expect(compactId("1A2b-3C")).toBe("1a2b3c");
  });
});

describe("live call", async () => {
  const base = await analyze("Need a website for my cafe, something modern, ASAP.");
  const lines = [
    { speaker: "you" as const, text: "What budget do you have in mind?", at: 5 },
    { speaker: "client" as const, text: "Our budget is Rs 30,000.", at: 12 },
    { speaker: "client" as const, text: "We need it live by 20 January 2027.", at: 40 },
  ];

  it("only the client's words are analysed", () => {
    expect(clientSpeech(lines)).toBe("Our budget is Rs 30,000.\nWe need it live by 20 January 2027.");
    const text = callAnalysisText(base.originalText, clientSpeech(lines))!;
    expect(text).toContain("--- Call notes ---");
    expect(text).not.toContain("What budget");
    expect(callAnalysisText(null, "hi")).toBeNull();
  });

  it("keeps the newest part when the call is long", () => {
    const long = Array.from({ length: 400 }, (_, i) => `Line ${i} of the call.`).join("\n");
    const text = callAnalysisText(base.originalText, long, 2000)!;
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text).toContain("Line 399");
  });

  it("settles agenda points as the client answers", async () => {
    const agenda = agendaFrom({ items: base.items, questions: base.questions });
    expect(agenda.length).toBeGreaterThan(0);
    const after = await analyze(callAnalysisText(base.originalText, clientSpeech(lines))!);
    const settled = settledOnCall(base.items, after.items);
    expect(settled.some((s) => /budget/i.test(s))).toBe(true);
    expect(mergeAgenda(agenda, agendaFrom(after)).length).toBeGreaterThanOrEqual(agenda.length);
  });

  it("writes a summary with the transcript", () => {
    const s = callSummary({ lines, notes: "Send moodboard", settled: ["Budget: Rs 30,000"], open: ["Which pages?"], minutes: 2 });
    expect(s).toContain("Settled on the call:");
    expect(s).toContain("[00:12] Client: Our budget is Rs 30,000.");
    expect(formatClock(125)).toBe("02:05");
  });
});

describe("audio", () => {
  it("encodes a valid 16-bit mono WAV", () => {
    const wav = encodeWav(new Float32Array(1600).fill(0.5), 16000);
    expect(wav.length).toBe(44 + 3200);
    expect(looksLikeWav(wav)).toBe(true);
    expect(looksLikeWav(new Uint8Array(100))).toBe(false);
    expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
  });

  it("drops phantom transcripts from silence", () => {
    expect(cleanTranscript("Thank you for watching.")).toBe("");
    expect(cleanTranscript("  ")).toBe("");
    expect(cleanTranscript("Budget is  around   40k")).toBe("Budget is around 40k");
  });
});

describe("team invites", () => {
  it("hashes tokens the same way as the database", () => {
    const t = generateInviteToken();
    expect(INVITE_TOKEN.test(t)).toBe(true);
    expect(hashInviteToken("abc")).toBe(createHash("sha256").update("abc").digest("hex"));
    expect(hashInviteToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("normalises emails and explains failures", () => {
    expect(inviteSchema.parse({ email: "  Asha@Studio.COM " }).email).toBe("asha@studio.com");
    expect(inviteSchema.safeParse({ email: "not an email" }).success).toBe(false);
    expect(inviteErrorMessage("P0004").status).toBe(403);
  });
});

describe("notes", () => {
  it("only lets people add their own kinds of note", () => {
    expect(createNoteSchema.safeParse({ kind: "note", body: "Called Ravi" }).success).toBe(true);
    expect(createNoteSchema.safeParse({ kind: "email", body: "spoofed email" }).success).toBe(false);
    expect(createNoteSchema.safeParse({ kind: "note", body: "   " }).success).toBe(false);
    expect(preview("word ".repeat(200), 50).truncated).toBe(true);
  });
});
