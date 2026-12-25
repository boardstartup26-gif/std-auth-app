-- One marked answer without an account (/api/evaluate/guest).
--
-- That endpoint spends money and takes no login, so its limits have to hold
-- across every serverless instance. This table is the counter. It holds no
-- answer text, no marks, and no raw IP address or cookie value: only keyed
-- hashes made by src/lib/guest-marking/service.ts.
--
-- Two writes only, both through the service role:
--   * claim_guest_mark() checks every limit and records the attempt as one
--     atomic step, before the model is called.
--   * a failed marking sets refunded = true. The visitor gets their free answer
--     back, but the attempt still counts towards the network and daily limits,
--     so forcing failures can't run up the bill.

create table if not exists public.guest_marks (
  id           uuid primary key default gen_random_uuid(),
  visitor_hash text not null,
  -- Cleared after two days; only the 24-hour network limit needs it.
  ip_hash      text,
  question_id  uuid references public.questions (id) on delete set null,
  refunded     boolean not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists idx_guest_marks_visitor on public.guest_marks (visitor_hash);
create index if not exists idx_guest_marks_created on public.guest_marks (created_at);

alter table public.guest_marks enable row level security;
-- No policies on purpose: nothing client-side can read or write this table.
revoke all on public.guest_marks from anon, authenticated;
grant select, insert, update, delete on public.guest_marks to service_role;

create or replace function public.claim_guest_mark(
  p_visitor_hash  text,
  p_ip_hash       text,
  p_question_id   uuid,
  p_visitor_limit integer,
  p_ip_limit      integer,
  p_daily_limit   integer
) returns table (claim_id uuid, refused text)
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  -- One claim at a time, so parallel requests can't both pass a check that
  -- only one of them should. Released when the transaction ends.
  perform pg_advisory_xact_lock(hashtextextended('guest_marks', 0));

  update public.guest_marks g set ip_hash = null
   where g.ip_hash is not null and g.created_at < now() - interval '2 days';
  -- The visitor cookie lasts a year, so older rows can't match anyone.
  delete from public.guest_marks g where g.created_at < now() - interval '400 days';

  if (select count(*) from public.guest_marks g
       where g.visitor_hash = p_visitor_hash and not g.refunded) >= p_visitor_limit then
    return query select null::uuid, 'visitor'::text;
    return;
  end if;

  if (select count(*) from public.guest_marks g
       where g.ip_hash = p_ip_hash and g.created_at > now() - interval '24 hours') >= p_ip_limit then
    return query select null::uuid, 'network'::text;
    return;
  end if;

  if (select count(*) from public.guest_marks g
       where g.created_at > now() - interval '24 hours') >= p_daily_limit then
    return query select null::uuid, 'daily'::text;
    return;
  end if;

  insert into public.guest_marks (visitor_hash, ip_hash, question_id)
  values (p_visitor_hash, p_ip_hash, p_question_id)
  returning id into new_id;

  return query select new_id, null::text;
end;
$$;

revoke all on function public.claim_guest_mark(text, text, uuid, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_guest_mark(text, text, uuid, integer, integer, integer)
  to service_role;

comment on table public.guest_marks is
  'Attempt counter for the one answer a visitor can have marked without an account. Hashes only; written by the service role.';
