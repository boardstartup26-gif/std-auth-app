// src/lib/guest-marking/service.ts
//
// One marked answer without an account: who still has it, and the limits that
// stop an open endpoint from running up a model bill.
//
//   • per visitor: one, ever. A random id in a signed, HttpOnly cookie.
//   • per network: a few a day. Clearing cookies resets the first limit, so this
//     one backs it up. Not lower, because a school or a mobile carrier can put
//     hundreds of students behind one address.
//   • overall: a daily ceiling on what guests can cost, whatever happens.
//
// The counting is one atomic database call (claim_guest_mark, see
// supabase/migrations/20261225160545_guest_marks.sql) made before the model is
// called. If it can't be made, nothing is marked: this fails closed.
//
// Server-only.

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";

export const GUEST_COOKIE = "be_guest";
export const GUEST_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

const VISITOR_LIMIT = 1;
const DEFAULT_IP_LIMIT = 10;
const DEFAULT_DAILY_LIMIT = 200;

const SIGNING_CONTEXT = "boardedge-guest-mark-v1";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Off unless GUEST_MARKING_ENABLED is "true", so deploying the code (or a copy
 * of it) never opens a paid endpoint by itself. Turn it on after the migration.
 */
export function guestMarkingEnabled(): boolean {
  return process.env.GUEST_MARKING_ENABLED === "true";
}

function limitFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

// ─── Hashing and the visitor cookie ──────────────────────────────────────────

function getSecret(): string {
  const secret = process.env.PARENT_CONSENT_TOKEN_SECRET ?? "";
  if (secret.length >= 32) return secret;
  if (process.env.NODE_ENV !== "production") {
    return "dev-only-parent-consent-secret-do-not-use-in-production";
  }
  throw new Error("PARENT_CONSENT_TOKEN_SECRET is missing or shorter than 32 characters.");
}

// The purpose is part of the message, so a cookie signature, a visitor hash and
// an IP hash can never stand in for one another.
function hmac(purpose: "cookie" | "visitor" | "ip", value: string): string {
  return createHmac("sha256", getSecret())
    .update(`${SIGNING_CONTEXT}.${purpose}.${value}`)
    .digest("base64url");
}

export interface GuestVisitor {
  id: string;
  /** Value for the be_guest cookie. */
  cookie: string;
}

/** The visitor a cookie belongs to, or a new one if it is missing or forged. */
export function resolveVisitor(cookie: string | undefined): GuestVisitor {
  if (cookie && cookie.length <= 200) {
    const [id, signature, ...rest] = cookie.split(".");
    if (!rest.length && id && signature && UUID_RE.test(id)) {
      const expected = Buffer.from(hmac("cookie", id));
      const given = Buffer.from(signature);
      if (expected.length === given.length && timingSafeEqual(expected, given)) {
        return { id, cookie };
      }
    }
  }
  const id = randomUUID();
  return { id, cookie: `${id}.${hmac("cookie", id)}` };
}

// ─── Claiming ────────────────────────────────────────────────────────────────

export type GuestRefusal = "visitor" | "network" | "daily" | "unavailable";

export type GuestClaim = { ok: true; claimId: string } | { ok: false; reason: GuestRefusal };

export async function claimGuestMark(input: {
  visitorId: string;
  ip: string;
  questionId: string;
}): Promise<GuestClaim> {
  try {
    const { data, error } = await createAdminClient().rpc("claim_guest_mark", {
      p_visitor_hash: hmac("visitor", input.visitorId),
      p_ip_hash: hmac("ip", input.ip),
      p_question_id: input.questionId,
      p_visitor_limit: VISITOR_LIMIT,
      p_ip_limit: limitFromEnv("GUEST_MARK_NETWORK_LIMIT", DEFAULT_IP_LIMIT),
      p_daily_limit: limitFromEnv("GUEST_MARK_DAILY_LIMIT", DEFAULT_DAILY_LIMIT),
    });
    if (error) throw new Error(error.message);
    const row = (Array.isArray(data) ? data[0] : data) as
      | { claim_id: string | null; refused: string | null }
      | null
      | undefined;
    if (row?.claim_id) return { ok: true, claimId: row.claim_id };
    if (row?.refused === "visitor" || row?.refused === "network" || row?.refused === "daily") {
      return { ok: false, reason: row.refused };
    }
    throw new Error("unexpected claim_guest_mark reply");
  } catch (err) {
    console.error("[BoardEdge] guest mark claim failed:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "unavailable" };
  }
}

/** Marking failed: the visitor keeps their free answer. Never throws. */
export async function refundGuestMark(claimId: string): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("guest_marks")
      .update({ refunded: true })
      .eq("id", claimId);
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("[BoardEdge] guest mark refund failed:", err instanceof Error ? err.message : err);
  }
}
