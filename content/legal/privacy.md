# Privacy Policy

<!--
  Editing notes
  - The page title, version and "Last updated" date are NOT set here. They live
    in src/lib/legal/policies.ts. Bump the version there whenever a change
    would need users to agree again; signups are recorded against it.
  - Supported markdown: ## and ### headings, paragraphs, - lists, 1. lists,
    > callouts, | tables |, **bold**, [links](/path). Nothing else is rendered.
  - HTML comments like this one are stripped and never shown on the page.
  - Keep this text in step with what the code actually does. The data audit
    behind version 1.0 covered: Supabase auth + profiles, student_answers,
    evaluations, usage, usage_feedback, analytics_events (+ browser storage in
    src/lib/analytics/track.ts), policy_consents, and the Anthropic call in
    src/app/api/evaluate/route.ts. Adding a new data flow means updating this.
  - 1.4 added handwritten answers: photos are posted to
    src/app/api/evaluate/handwritten, sent to Anthropic in that one request,
    and never written to storage; the confirmed transcript is saved as the
    answer. Also added welcome and reminder emails to the Resend row.
  - 1.5 added the referral program (src/lib/referrals, src/app/i/[code]):
    the be_ref cookie set by /i/{code}, the inviter→invited record made at
    signup, what the inviter can see, and the be_anon_id comparison used
    only to flag self-referrals. No contact upload, no emails to invitees.
  - 1.6 added progress features and parent summaries: the Weekly Board Plan
    (src/lib/board-plan, weekly_plans table, Monday in-app notice + student
    email under the same reminder switch), presentation issues saved per
    evaluation (evaluations.icse_style_issues), and opt-in weekly summaries
    to a parent (src/lib/parent-report, parent_consents.reports_*). Reports
    go only to the address that confirmed consent, only after that parent
    opts in from the emailed link, and stop with one click.
  - 1.7 added one marked answer without an account (src/lib/guest-marking,
    src/app/api/evaluate/guest): the answer is never written to storage, the
    be_guest cookie, the guest_marks counter (keyed hashes only; the IP hash is
    cleared after two days), and be_guest_used / be_answer_draft_* in the browser.
-->

> **In short:** BoardEdge collects what it needs to run your account and grade your answers — your name, email, the answers you submit, and basic usage information. You can also have one answer marked without an account; we don't save it. If you're under 18, you can try your first 2 evaluations right away; after that, we don't grade anything else until a parent or guardian confirms consent by email. We don't sell your data or show you ads. Answers to written questions are sent to our AI provider, Anthropic, to be graded, without your name or email attached. If you photograph a handwritten answer, the photo is sent to Anthropic to be read and graded, and we don't keep it. If you invite friends with your personal link, you see only their first name and how far along they are, never their marks or answers, and we never ask for your contacts. If you ask us to, we can send your parent or guardian a short weekly summary of your practice, but only after they agree to it from their own email, and they can stop it at any time. You can delete your account, and your answers with it, at any time.

## Who we are

BoardEdge ("BoardEdge", "we", "us") is an online practice platform that grades answers to ICSE (CISCE) Class 9 and 10 past-paper questions against their official marking schemes. For the purposes of India's Digital Personal Data Protection Act, 2023 ("DPDP Act"), BoardEdge is the **Data Fiduciary** for the personal data described in this policy.

You can reach us about anything in this policy at [contact.boardedge@gmail.com](mailto:contact.boardedge@gmail.com).

## Students under 18

Most people who use BoardEdge are school students under 18. Under the DPDP Act, a person under 18 is a child, and we need the verifiable consent of their parent or lawful guardian to process their personal data.

### How we verify consent

1. When a student signs up (or, for accounts created before this process existed, the next time they log in), they give us their parent's or guardian's email address.
2. We email that address a personal confirmation link, valid for 72 hours. The link opens a page explaining what BoardEdge is and what data we process, and the parent or guardian confirms by pressing a button.
3. **A new student can complete their first 2 evaluations before this is required**, so they can see how BoardEdge works before involving a parent or guardian. **From the 3rd evaluation onward, answers are not graded until a parent or guardian has confirmed.** An account that hasn't reached that point, or is still waiting on confirmation, can log in and see its dashboard and past results as normal; a new answer past the 2-evaluation mark is refused before it is stored or sent to our AI provider.
4. We keep the parent's or guardian's email address, when the link was sent, and when consent was confirmed, as a record of consent.

### Withdrawing consent

A parent or guardian can withdraw consent at any time by emailing [contact.boardedge@gmail.com](mailto:contact.boardedge@gmail.com) **from the email address that gave consent**, with "Withdraw consent" in the subject line. We will reply to that address to confirm the request. Once withdrawn, grading is paused on the account straight away, and the student cannot send a new consent link themselves. Past results remain available unless you also ask us to delete the account, which we will do on request. At this stage withdrawals are handled by our team by hand, normally within 3 working days.

### Other protections

- We do not track children across other websites, show them behavioural or targeted advertising, or build profiles of them for any purpose other than showing them their own progress.
- A parent or guardian can contact us at any time to see, correct, or delete their child's data. We may ask for reasonable information to confirm the request comes from the child's parent or guardian.

## What we collect

### Information you give us

- **Account details** — your first name, last name, email address, and a password. Passwords are stored only as a secure hash by our authentication provider; we never see them.
- **School name (optional)** — if you add it, we store it with your account and show it privately in Account, where you can edit it. We don’t show it to other students or send it for grading. If you choose “Maybe later”, we save when to remind you again.
- **Google sign-in** — if you choose "Continue with Google", Google shares your name, email address, profile picture link, and a Google account identifier with us. We don't receive your Google password or access to your Google Drive, Gmail, or contacts.
- **Your answers** — the text you type in response to questions, and the question you answered. For written questions you can instead upload **photos of a handwritten answer** (up to 3 pages). The photos are used only to read and grade that answer and are not stored; what we keep is the transcript you check and confirm.
- **Feedback** — anything you write to us through the in-app feedback form, and any rating or tags you choose.
- **Parent or guardian email** — the address a student gives us so we can ask for parental consent. We use it to send the consent link, to handle consent or data requests from that parent or guardian, and — only if the student asks and the parent or guardian agrees — to send weekly practice summaries (see [Weekly summaries for parents](#weekly-summaries-for-parents)).

### Information created when you use BoardEdge

- **Evaluation results** — the marks awarded, points you hit and missed, presentation issues the examiner noted, examiner-style feedback, the model answer, and improvement tips for each answer.
- **Progress and weekly plans** — figures worked out from your evaluation results, such as where you lose marks, marks won back by reattempting, and your weekly streak, plus the three-task plan we set you each week and how far you got with it.
- **Credit usage** — how many evaluation credits you used on each day, so we can apply the weekly free limit.
- **Your consent record** — which version of this policy and the Terms you agreed to, how (email signup or Google), and when.
- **Parental consent record** — whether a parent or guardian has confirmed, withdrawn, or not yet responded, when consent links were sent, and when consent was confirmed or withdrawn. If weekly summaries are used, also whether the parent or guardian turned them on (and from which address), when, and when the last summary and invitation were sent.
- **Invite record** — your personal invite link, and, if you signed up through someone else's link, which student invited you. See [Inviting friends](#inviting-friends).

### Information collected automatically

- **Product usage events** — pages you visit on BoardEdge, and steps such as selecting a question, starting to type, submitting, and whether an evaluation succeeded or failed. We use these to understand where the product works and where it breaks.
- **Visit identifiers** — a random visitor ID and a random per-visit session ID generated in your browser. They are not derived from your name, email or device and don't identify you on other websites.
- **How you found us** — the website that referred you and any campaign tags (such as utm_source) in the link you first arrived from.
- **Technical data** — your IP address and browser type are processed by our hosting and authentication providers to deliver the service, keep sessions secure, and prevent abuse. Our own analytics do not store your IP address.

We do **not** collect your phone number, address, date of birth, payment details, precise location, or contacts, and we don't keep any photos (answer photos are discarded once they've been read, as described above).

## Why we use it

| Purpose | Data used | Legal basis |
|---|---|---|
| Creating and securing your account, and sending you account emails (like a welcome message when you sign up) | Name, email, password hash, Google profile, session data | Your consent (and your parent's or guardian's, if you are under 18) |
| Showing your school on your private profile or postponing the reminder | Optional school name or reminder date | Your consent (and your parent's or guardian's, if you are under 18) |
| Grading your answers | Your answer (typed, or photos of a handwritten answer), the question, its marking scheme | Your consent |
| Showing your history and progress | Answers, evaluation results | Your consent |
| Reminding you when an answer is due for another go, in the app and by email (you can turn the emails off at any time) | Evaluation results, your email address and first name | Your consent |
| Setting you a weekly plan of three practice tasks, in the app and by email (the email follows the same on/off switch as reminders) | Evaluation results, your email address and first name | Your consent |
| Sending your parent or guardian a weekly practice summary, only if you ask and they agree | Evaluation results and progress figures, your first name, the parent or guardian email | Your consent and your parent's or guardian's |
| Marking one answer without an account, and limiting it to one each | The answer, a random visitor ID and your IP address (both hashed when stored) | Your consent; legitimate use permitted under the DPDP Act for preventing abuse |
| Applying the free weekly credit limit | Credit usage | Your consent |
| Running invites and referral credits, and showing you how your invited friends are getting on | Invite record, the invited friend's first name and progress status | Your consent |
| Spotting people inviting themselves to earn extra credits | Invite record, random visitor IDs | Legitimate use permitted under the DPDP Act |
| Fixing bugs and improving BoardEdge | Usage events, feedback, error logs | Your consent |
| Keeping BoardEdge safe and preventing abuse | IP address (transiently), usage events | Legitimate use permitted under the DPDP Act |
| Proving what you agreed to | Consent record | Compliance with law |
| Getting and recording parental consent | Parent or guardian email, parental consent record | Compliance with law (DPDP Act, section 9) |

We do not sell your personal data, rent it, or use it for advertising. We do not use your answers to train AI models, and our AI provider does not use them to train its models either (see below).

## AI grading and Anthropic

When you submit an answer to a written (subjective) question, we send **the question, your answer, and the official marking scheme** to Anthropic, PBC, which provides the Claude AI model that grades it. We do **not** send your name, email address, or account ID.

Anthropic processes this data on our behalf under its commercial terms, which do not permit it to use our API inputs or outputs to train its models. Anthropic may keep API data for a limited period for trust-and-safety purposes, as described in its own policies.

**Handwritten answers.** If you upload photos of a handwritten answer, we send **the photos, the question and the marking scheme** to Anthropic in a single request. Claude reads your handwriting and grades what it read in that same request. We show you what it read before you see any marks, so you can correct anything it misread; if you change it, the corrected text is graded again, as a typed answer would be. BoardEdge does not save the photos anywhere: they exist only for that request. The transcript you confirm is saved as your answer.

Objective questions (such as multiple choice) are marked directly by BoardEdge and are not sent to Anthropic.

Please don't write personal information — your full name, phone number, address, or anything about other people — in your answers. Your answers only need to contain the answer. When photographing an answer, frame just the page: keep faces, name labels and other people out of the photo.

## Marking without an account

You can have **one answer marked without signing up**, on any of our public past-paper question pages, when this is available.

- **Your answer isn't saved.** We mark it, show you the result, and keep neither. A written answer is sent to our AI provider in the way described in [AI grading and Anthropic](#ai-grading-and-anthropic); an objective answer is marked by BoardEdge itself.
- **We don't ask who you are.** Please keep names and personal details out of the answer.
- **To keep it to one answer each,** we set a cookie called be_guest holding a random ID. We store a scrambled (hashed) form of that ID, a hashed form of your IP address, which question was marked, and when. We can't turn those back into your ID or address by reading them. The hashed IP address is cleared after about two days and the rest is deleted after about 13 months. Both happen the next time someone uses the free answer.
- **If you're under 18,** please check with a parent or guardian first. The parental consent steps above apply once you create an account.

## Inviting friends

Every student gets a **personal invite link** they can share, for example on WhatsApp. When a friend signs up through it and has 2 written answers marked, both students get extra weekly credits (see the [Terms](/terms)).

- **When someone opens an invite link**, we store a small cookie called be_ref in their browser that remembers which link they came from. It can't be read by scripts on the page and expires after 30 days.
- **When they sign up**, we record which student invited them.
- **What the inviter sees** — only the friend's first name and how far along they are: "joined", "1 of 2 answers marked", or "counting" once the referral counts towards credits. The inviter never sees the friend's marks, answers, email address or any other contact details.
- **Stopping self-referrals** — we compare the random visitor ID (be_anon_id, described in [Cookies and browser storage](#cookies-and-browser-storage)) of the inviter and the invited account, only to spot someone inviting themselves from a second account. A match flags the referral for review instead of rewarding it; it isn't used for anything else.
- **We never ask for your contacts.** BoardEdge doesn't ask students to upload their address book or type in a friend's email address, and we never email the friends you invite. Whether to share your link, and with whom, is up to you.
- **Where your link appears** — we may include a link to your invite page in emails we already send you: your welcome email and practice reminders.
- **When a friend counts**, we tell you in the app and, unless you've turned reminder emails off, by email — naming them by first name only.

## Weekly summaries for parents

A student can ask us to send their parent or guardian a short weekly summary of their practice. It works like this:

1. The student presses "Invite my parent" on their Account page. We email an invitation to the parent or guardian address **that confirmed consent** for the account — never to an address typed in at that moment. The invitation alone turns nothing on.
2. Summaries start only if the parent or guardian presses the button on the page the invitation links to. Opening the link doesn't change anything by itself.
3. Once a week, the summary covers: how many questions were answered (and the week before), the subjects, marks scored out of marks available, marks won back by rewriting answers, the most common ways marks were lost, the weakest chapter, and how many weekly-plan tasks were done. It never includes the answers themselves, the examiner's comments, or anything typed into BoardEdge.
4. Summaries stop if the parent or guardian uses the stop link in any summary email, if the parent email on the account changes, or if consent is withdrawn. Students who haven't practised for four weeks aren't sent any.

## Who we share data with

We share personal data only with service providers who help us run BoardEdge, and only what each one needs:

| Provider | What they do | Data involved |
|---|---|---|
| **Supabase** | Database, authentication, and account storage | All account data, answers, results, usage, feedback, analytics events, consent records, invite records |
| **Resend** | Sending emails: consent requests, and (when turned on) weekly practice summaries, to parents and guardians; welcome, practice-reminder and weekly-plan emails to students | The recipient's email address, the student's first name, and the contents of that email (for reminders, which questions are due for another go; for weekly plans, the three tasks; for parent summaries, the figures described in [Weekly summaries for parents](#weekly-summaries-for-parents)) |
| **Anthropic** | AI grading of written answers, and reading handwritten answer photos | Question, answer text or answer photos, marking scheme — no identity |
| **Google** | Optional "Continue with Google" sign-in | The sign-in exchange you approve on Google's screen |
| **Vercel** | Website hosting | Web requests, including IP address and browser type, in server logs |

These providers may process data outside India, including in the United States. We will only transfer data to countries that are not restricted by the Government of India under the DPDP Act.

We may also disclose data if the law requires it — for example, to comply with a valid order from a court or government authority — or to protect the safety of our users.

## Cookies and browser storage

BoardEdge does not use advertising or third-party tracking cookies. We use:

| Name | Type | Purpose | Lasts |
|---|---|---|---|
| sb-…-auth-token | Cookie | Keeps you signed in (strictly necessary) | Until you sign out or the session expires |
| be_anon_id | Cookie and local storage | Random visitor ID for product analytics | Cookie: 1 year. Local storage: until cleared |
| be_attribution | Local storage | The referring site and campaign tags from your first visit | Until cleared |
| be_ref | Cookie (not readable by page scripts) | Remembers the invite link you arrived from, so the student who invited you can be credited when you sign up | 30 days |
| be_challenge | Cookie (not readable by page scripts) | If the invite was for a particular question, remembers which one so you can start there after signing up | 30 days, or until you finish setting up your account |
| be_guest | Cookie (not readable by page scripts) | Remembers that this browser has had its one answer marked without an account | 1 year |
| be_guest_used | Local storage | Shows the sign-up option once that answer has been used | Until cleared |
| be_answer_draft_… | Local storage | Keeps an answer you haven't submitted yet, on your device only | Until it's marked, or ignored after 14 days |
| be_first_touch_sent | Local storage | Remembers we've already counted your first visit | Until cleared |
| be_session_id, be_session_touched_at | Session storage | Groups page views into a single visit | Until the tab is closed |

You can clear these at any time in your browser settings. If you block cookies, you won't be able to stay signed in.

## How long we keep it

- **Account, answers, results, credit usage, feedback, consent records and the parent or guardian email** — kept for as long as the account exists, and deleted when the account is deleted.
- **Product usage events** — when you delete your account, events are unlinked from your account and kept only in pseudonymous form (tied to a random visitor ID, not to your name or email) so our overall usage figures stay accurate.
- **Server and authentication logs** — kept by our providers for their standard, limited log-retention periods.
- **Answers marked without an account** — not kept. The hashed counter that limits them is kept as described in [Marking without an account](#marking-without-an-account).
- **Answer photos** — not kept by BoardEdge. They are used for the one grading request and then discarded; only the transcript you confirm is saved.
- **Data held by Anthropic** — handled under Anthropic's retention policy for API data, as described above.

## Your rights

Under the DPDP Act, you (or your parent or guardian, if you are under 18) have the right to:

1. **Access** — ask what personal data we hold about you and how we use it.
2. **Correction and completion** — ask us to fix inaccurate or incomplete data.
3. **Erasure** — delete your account yourself from the Account page, which removes your profile, answers, results and usage; or ask us to do it.
4. **Withdraw consent** — at any time. For students under 18, a parent or guardian withdraws consent as described in [Withdrawing consent](#withdrawing-consent); grading is paused straight away. Withdrawing does not affect processing already carried out.
5. **Grievance redressal** — raise a complaint with us, and if you're not satisfied with our response, with the Data Protection Board of India.
6. **Nominate** — nominate someone to exercise these rights on your behalf in the event of death or incapacity.

To exercise any of these rights, email [contact.boardedge@gmail.com](mailto:contact.boardedge@gmail.com) from the email address on your account. We aim to respond within 30 days.

## Security

Your data is encrypted in transit (HTTPS) and stored with our database provider, which encrypts data at rest. Database access is restricted by row-level security so each account can only read its own records, and administrative access is limited to a small number of authorised people. No system is perfectly secure; if a breach affects your personal data, we will notify you and the Data Protection Board of India as the DPDP Act requires.

## Changes to this policy

When we change this policy, we'll update the version number and "Last updated" date at the top of this page. If the change is significant, we'll tell you in the app or by email, and where the law requires it, we'll ask for your consent again before the change applies to you.

## Contact and grievances

For questions, requests or complaints about your personal data, write to our Grievance Officer at [contact.boardedge@gmail.com](mailto:contact.boardedge@gmail.com). Please include "Privacy" in the subject line.
