"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hasConfirmedParentConsent } from "@/lib/parent-consent/service";
import { REMINDER_DELAY, SCHOOL_LIMIT } from "./details";

export async function updateSchool(intent: "save" | "later", value = "") {
  if (intent !== "later" && intent !== "save") return "Choose an action and try again.";
  const name = typeof value === "string" ? value.trim().replace(/\s+/gu, " ") : "";
  if (intent === "save" && (!/\p{L}/u.test(name) || name.length > SCHOOL_LIMIT || /\p{Cc}/u.test(name))) {
    return "Enter your school’s full name in 120 characters or fewer.";
  }

  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return "Please sign in again to update your profile.";
  if (intent === "save" && !(await hasConfirmedParentConsent(user.id))) {
    return "A parent or guardian needs to confirm consent before you can save your school.";
  }
  // Only patch this session's metadata. A stale reminder must never erase a saved name.
  const data = intent === "later"
    ? { school_remind_at: Date.now() + REMINDER_DELAY }
    : { school_name: name, school_remind_at: null };
  const { error } = await client.auth.updateUser({ data });
  if (error) return "We couldn’t save that change. Please try again.";
  revalidatePath("/account");
  revalidatePath("/dashboard");
  return null;
}
