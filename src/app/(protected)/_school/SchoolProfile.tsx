"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { inputBase, btnPrimary } from "@/lib/ui";
import { dashCard, dashHeading, dashEyebrow, dashButton, dashLink } from "../dashboard/_lib/styles";
import { updateSchool } from "./actions";
import { SCHOOL_LIMIT } from "./details";
import styles from "./school.module.css";

type Props = { name: string; snoozed: boolean; account?: boolean };

export function SchoolProfile({ name, snoozed, account = false }: Props) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2200);
    return () => clearTimeout(timer);
  }, [message]);

  function submit(intent: "later" | "save", value?: string) {
    setError("");
    start(async () => {
      try {
        const failure = await updateSchool(intent, value);
        if (failure) return setError(failure);
        setEditing(false);
        setMessage(intent === "later" ? "We’ll remind you in three days." : name ? "School updated." : "School added successfully.");
      } catch {
        setError("We couldn’t save that change. Please try again.");
      }
    });
  }

  function cancel() {
    setEditing(false);
    setError("");
    requestAnimationFrame(() => trigger.current?.focus());
  }

  const confirmation = message && (
    <p role="status" className="flex items-center gap-2 text-sm font-medium text-foreground">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" className="text-accent">
        <path className={styles.tick} d="M3 12 Q6 14 9 20 Q14 10 22 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {message}
    </p>
  );
  const controls = editing ? (
    <form className={styles.expand} onSubmit={event => {
      event.preventDefault();
      submit("save", String(new FormData(event.currentTarget).get("school") ?? ""));
    }} onKeyDown={event => {
      if (event.key === "Escape" && !pending) cancel();
    }}>
      <label className="block text-sm font-medium text-foreground">
        School name
        <input name="school" autoFocus required autoComplete="organization" maxLength={SCHOOL_LIMIT}
          defaultValue={name} placeholder="Enter your school’s full name" readOnly={pending}
          className={`${inputBase} mt-1.5 h-11 w-full`} />
      </label>
      <p className="mt-2 text-xs text-muted-foreground">
        Optional and private. You can edit it in Account.{" "}
        <Link className="underline underline-offset-2" href="/privacy" target="_blank">Updated privacy policy</Link>
      </p>
      <div className="mt-3 flex items-center gap-4">
        <button disabled={pending} className={account ? btnPrimary : dashButton}>{pending ? "Saving…" : "Save school"}</button>
        <button type="button" disabled={pending} onClick={cancel} className="text-sm text-muted-foreground hover:text-foreground">Cancel</button>
      </div>
    </form>
  ) : (
    <div className="flex flex-wrap items-center gap-4">
      <button ref={trigger} disabled={pending} className={account ? dashLink : dashButton}
        onClick={() => { setMessage(""); setError(""); setEditing(true); }}>
        {name ? "Edit school" : "Add my school"} <ArrowRight size={15} aria-hidden="true" />
      </button>
      {!account && (
        <button disabled={pending} onClick={() => submit("later")} className="py-2 text-[13px] text-muted-foreground hover:text-foreground">
          {pending ? "Saving…" : "Maybe later"}
        </button>
      )}
    </div>
  );
  const feedback = error && <p role="alert" className="mt-2 text-sm text-status-wrong">{error}</p>;

  if (account) return (
    <div className="space-y-1">
      {!editing && <p className="text-xs text-muted-foreground">School</p>}
      {!editing && name && <p className="break-words text-sm font-medium text-foreground">{name}</p>}
      {controls}{feedback}{confirmation}
    </div>
  );
  if (!message && (name || snoozed)) return null;
  return (
    <section aria-label="Your school" className={`${dashCard} mt-6 p-5 sm:p-6 ${message ? styles.collapse : ""}`}>
      {confirmation || (
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className={dashEyebrow}>Your profile</p>
            <h2 className={`${dashHeading} mt-1`}>Which school do you go to?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Add your school name to your private BoardEdge profile.</p>
          </div>
          <div className={editing ? "w-full md:max-w-sm" : ""}>{controls}{feedback}</div>
        </div>
      )}
    </section>
  );
}
