import type { Prisma, PrismaClient } from "@prisma/client";

type TxClient = Prisma.TransactionClient | PrismaClient;

/**
 * Generates a document number like "INV-20260817-000001".
 *
 * MUST be called inside the same `prisma.$transaction(...)` that
 * creates the parent document (Sale, GoodsReceipt, etc). It uses a
 * per-day-per-prefix row in `number_sequences` and Postgres row
 * locking (`FOR UPDATE`, via `$queryRaw` inside the transaction) so
 * two concurrent requests can never receive the same number — this
 * is what prevents duplicate/racing sale numbers under concurrent
 * checkouts (spec section 30).
 *
 * @param tx     the active Prisma transaction client
 * @param prefix short code, e.g. "INV", "GR", "ADJ", "TRF", "OPN"
 * @param date   the date to encode into the number (defaults to now)
 */
export async function generateDocumentNumber(
  tx: TxClient,
  prefix: string,
  date: Date = new Date(),
): Promise<string> {
  const timezone = process.env.APP_TIMEZONE ?? "Asia/Jayapura";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const pick = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value ?? "00";
  const datePart = `${pick("year")}${pick("month")}${pick("day")}`;
  const scope = `${prefix}-${datePart}`;

  // Upsert-and-lock in one round trip using Postgres UPSERT + RETURNING.
  // ON CONFLICT DO UPDATE takes a row lock, so a concurrent transaction
  // trying to increment the same scope will block until this one commits.
  const rows = await tx.$queryRaw<{ last_sequence: number }[]>`
    INSERT INTO number_sequences (scope, last_sequence)
    VALUES (${scope}, 1)
    ON CONFLICT (scope)
    DO UPDATE SET last_sequence = number_sequences.last_sequence + 1
    RETURNING last_sequence;
  `;

  const sequence = rows[0]?.last_sequence ?? 1;
  const sequencePart = String(sequence).padStart(6, "0");

  return `${prefix}-${datePart}-${sequencePart}`;
}
