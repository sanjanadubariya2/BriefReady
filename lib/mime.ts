// A plain-text email in RFC 5322 form, for the Gmail API's `raw` field. Pure, so it's tested.
// Header values are stripped of line breaks, so nothing in a subject or address can add a header.

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  body: string;
  /** Message-ID of the client's email, so the reply joins their thread. */
  inReplyTo?: string | null;
  references?: string[];
};

const MESSAGE_ID = /^<[^<>\s]+>$/;
const oneLine = (v: string) => v.replace(/[\r\n\t]+/g, " ").trim();

/** RFC 2047 encoded-word for anything that isn't plain ASCII. */
export function encodeHeader(value: string): string {
  const v = oneLine(value);
  return /^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`;
}

export function buildMime(m: OutgoingEmail): string {
  const headers = [
    `From: ${oneLine(m.from)}`,
    `To: ${oneLine(m.to)}`,
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  const inReplyTo = m.inReplyTo ? oneLine(m.inReplyTo) : "";
  if (MESSAGE_ID.test(inReplyTo)) headers.push(`In-Reply-To: ${inReplyTo}`);
  const refs = [...new Set([...(m.references ?? []), inReplyTo].map(oneLine).filter((r) => MESSAGE_ID.test(r)))].slice(-20);
  if (refs.length) headers.push(`References: ${refs.join(" ")}`);
  const body = Buffer.from(m.body.replace(/\r?\n/g, "\r\n"), "utf8")
    .toString("base64")
    .replace(/.{76}/g, "$&\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${body}`;
}

/** The Gmail API wants the whole message as base64url. */
export const toBase64Url = (mime: string) => Buffer.from(mime, "utf8").toString("base64url");
