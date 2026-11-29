import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AuthForm, type ParentEmailUse } from "../_components/AuthForm";
import { signup } from "../actions";
import { REFERRAL_QUALIFY_AT, REFERRAL_WEEKLY_BONUS } from "@/lib/constants";
import {
  FREE_EVALUATIONS_BEFORE_CONSENT,
  parentConsentFlowEnabled,
} from "@/lib/parent-consent/service";
import { REF_COOKIE } from "@/lib/referrals/constants";
import { findReferrerByCode } from "@/lib/referrals/service";

// noindex, follow: the landing page is the page that should rank for
// "BoardEdge"; this one personalises itself from a referral cookie.
export const metadata: Metadata = {
  title: "Create your account",
  description: "Create a free BoardEdge account and get ICSE Class 10 answers marked against the official scheme.",
  robots: { index: false, follow: true },
};

/** Read per request (the page is dynamic), so it follows the live flags. */
function getParentEmailUse(): ParentEmailUse {
  if (!parentConsentFlowEnabled()) return { emailed: false };
  // The separate kill switch lifts the lock but still sends the email.
  const enforced = process.env.DISABLE_PARENT_CONSENT_GATE !== "true";
  return { emailed: true, freeEvaluations: enforced ? FREE_EVALUATIONS_BEFORE_CONSENT : null };
}

export default async function SignupPage() {
  // Set by /i/{code}. Looked up again here rather than trusted: the cookie
  // only ever carries a code, and the name shown is whatever that code maps to.
  const referrer = await findReferrerByCode((await cookies()).get(REF_COOKIE)?.value);

  return (
    <AuthForm
      title="Create account"
      action={signup}
      submitLabel="Create account"
      alternate={{ href: "/login", label: "Already have an account?" }}
      nameFields
      parentEmailUse={getParentEmailUse()}
      notice={
        referrer ? (
          <p className="rounded-lg border border-status-correct/40 bg-status-correct-subtle px-4 py-3 text-sm leading-relaxed text-foreground">
            <span className="font-semibold">{referrer.firstName ?? "A friend"} invited you.</span>{" "}
            Get {REFERRAL_QUALIFY_AT} answers marked and you both get{" "}
            <span className="font-semibold text-status-correct">+{REFERRAL_WEEKLY_BONUS} free credits every week</span>.
          </p>
        ) : null
      }
    />
  );
}
