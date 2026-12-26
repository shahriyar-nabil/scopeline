-- Scopeline's database: one company, whose team shares every record.
-- Staff can add and edit. Only admins can delete records, change company settings and manage the team.

create type public.member_role as enum ('admin', 'staff');
create type public.lead_stage as enum ('new', 'contacted', 'discovery', 'proposal', 'won', 'lost');
create type public.lead_source as enum ('website', 'referral', 'phone', 'event', 'partner');
create type public.project_type as enum ('website', 'webapp', 'mobile', 'shop', 'integration', 'support', 'other');
create type public.event_kind as enum ('call', 'meeting', 'workshop', 'launch');
create type public.activity_kind as enum ('created', 'stage', 'note', 'call', 'email', 'enquiry', 'answer');
create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined');

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Team ---------------------------------------------------------------------------------------

create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  email text not null,
  role public.member_role not null default 'staff',
  reminders boolean not null default false,
  last_reminder_on date,
  created_at timestamptz not null default now()
);

create table public.invites (
  email text primary key check (email = lower(trim(email)) and email ~ '^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$'),
  role public.member_role not null default 'staff',
  created_at timestamptz not null default now()
);

-- Used by the access rules. They live outside the public schema so they aren't part of the API.
create schema private;
grant usage on schema private to authenticated;
create function private.is_member() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid());
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and role = 'admin');
$$;
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- Called after logging in. The first person to join becomes the admin. Everyone after that needs an invite.
create function public.join_team() returns public.members
language plpgsql security definer set search_path = '' as $$
declare
  me public.members;
  account auth.users;
  invited public.member_role;
begin
  select * into me from public.members where id = auth.uid();
  if found then return me; end if;
  select * into account from auth.users where id = auth.uid();
  if not found then raise exception 'You are logged out. Log in and try again.'; end if;
  if account.email_confirmed_at is null then raise exception 'Confirm your email address first, using the link we sent you.'; end if;

  lock table public.members in share row exclusive mode; -- So two people can't both be first.
  select * into me from public.members where id = auth.uid();
  if found then return me; end if;
  if exists (select 1 from public.members) then
    delete from public.invites where email = lower(account.email) returning role into invited;
    if invited is null then raise exception 'You are not on this team yet. Ask an admin to invite %, then try again.', account.email; end if;
  end if;
  insert into public.members (id, name, email, role) values (account.id,
    left(coalesce(nullif(trim(account.raw_user_meta_data ->> 'name'), ''), split_part(account.email, '@', 1)), 120), account.email, coalesce(invited, 'admin'))
    returning * into me;
  return me;
end $$;
revoke execute on function public.join_team from public, anon;
grant execute on function public.join_team to authenticated;

create function public.guard_members() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- The dashboard and server jobs.
  if tg_op = 'UPDATE' and new.role <> old.role and not private.is_admin() then raise exception 'Only an admin can change roles.'; end if;
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    perform 1 from public.members where role = 'admin' order by id for update;
    if (select count(*) from public.members where role = 'admin') < 2 then raise exception 'The team needs at least one admin.'; end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger members_guard before update or delete on public.members for each row execute function public.guard_members();

-- Company settings: always exactly one row ------------------------------------------------------

create table public.settings (
  id boolean primary key default true check (id),
  business_name text not null default '',
  address text not null default '',
  email text not null default '',
  phone text not null default '',
  tax_number text not null default '',
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  tax_name text not null default 'VAT',
  tax_rate numeric(5, 2) not null default 0 check (tax_rate between 0 and 100),
  enquiry_form boolean not null default false,
  form_key uuid not null default gen_random_uuid(),
  next_quote integer not null default 1 -- Only goes up, so a deleted proposal's number is never reused.
);
insert into public.settings default values;

-- Leads ------------------------------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references public.members (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  project public.project_type not null default 'other',
  source public.lead_source not null default 'website',
  stage public.lead_stage not null default 'new',
  value numeric(12, 2) not null default 0 check (value >= 0),
  follow_up date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_follow_up_idx on public.leads (follow_up);
create index leads_owner_idx on public.leads (owner_id);
create trigger leads_touch before update on public.leads for each row execute function public.touch_updated_at();

create table public.lead_activity (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  member_id uuid default auth.uid() references public.members (id) on delete set null, -- Who did it. Empty for customers.
  kind public.activity_kind not null,
  body text not null default '' check (length(body) <= 4000),
  from_stage public.lead_stage,
  to_stage public.lead_stage,
  created_at timestamptz not null default now()
);
create index lead_activity_lead_idx on public.lead_activity (lead_id, created_at desc);
create index lead_activity_kind_idx on public.lead_activity (kind, created_at);

create function public.log_lead_activity() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := (select id from public.members where id = auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.lead_activity (lead_id, member_id, kind) values (new.id, me, 'created');
    if new.stage <> 'new' then
      insert into public.lead_activity (lead_id, member_id, kind, to_stage) values (new.id, me, 'stage', new.stage);
    end if;
  elsif new.stage <> old.stage then
    insert into public.lead_activity (lead_id, member_id, kind, from_stage, to_stage) values (new.id, me, 'stage', old.stage, new.stage);
  end if;
  return null;
end $$;
create trigger leads_log_activity after insert or update of stage on public.leads for each row execute function public.log_lead_activity();

-- Companies, contacts and calendar -----------------------------------------------------------------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  industry text not null default '',
  website text not null default '',
  phone text not null default '',
  city text not null default '',
  created_at timestamptz not null default now()
);
create unique index companies_name_idx on public.companies (lower(name));

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  role text not null default '',
  email text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);
create index contacts_company_idx on public.contacts (company_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads (id) on delete set null,
  title text not null check (length(trim(title)) > 0),
  kind public.event_kind not null default 'call',
  date date not null,
  time time,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index events_date_idx on public.events (date);
create index events_lead_idx on public.events (lead_id);

-- Saving a lead with a new company name adds that company.
create function public.add_lead_company() returns trigger
language plpgsql set search_path = '' as $$
begin
  if trim(new.company) <> '' then
    insert into public.companies (name, city) values (trim(new.company), new.city) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger leads_add_company after insert or update of company on public.leads for each row execute function public.add_lead_company();

-- Renaming a company renames it on its leads.
create function public.rename_lead_company() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.leads set company = new.name where lower(trim(company)) = lower(old.name);
  return null;
end $$;
create trigger companies_rename_leads after update of name on public.companies
  for each row when (old.name is distinct from new.name) execute function public.rename_lead_company();

-- Proposals (called quotes in the code) --------------------------------------------------------------
-- Each keeps its own copy of the customer, currency and tax, so later changes elsewhere don't alter it.

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique,
  lead_id uuid references public.leads (id) on delete set null,
  customer text not null check (length(trim(customer)) > 0),
  company text not null default '',
  email text not null default '',
  status public.quote_status not null default 'draft',
  issued date not null,
  valid_until date,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  tax_name text not null default 'VAT',
  tax_rate numeric(5, 2) not null default 0 check (tax_rate between 0 and 100),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  notes text not null default '',
  token uuid not null default gen_random_uuid() unique, -- The secret part of the customer's link.
  sent_at timestamptz,
  sent_to text not null default '',
  answered_at timestamptz, -- Set only when the customer answers online.
  answered_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_lead_idx on public.quotes (lead_id);
create trigger quotes_touch before update on public.quotes for each row execute function public.touch_updated_at();

-- Runs with the owner's rights because staff can't change settings.
create function public.number_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.settings set next_quote = next_quote + 1 returning next_quote - 1 into new.number;
  return new;
end $$;
create trigger quotes_number before insert on public.quotes for each row execute function public.number_quote();

-- What a customer accepted online can't be changed quietly. Changing the status by hand clears their answer.
create function public.guard_quote_answer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'accepted' and new.status = 'accepted' and old.answered_at is not null
    and (new.customer, new.company, new.issued, new.valid_until, new.currency, new.tax_name, new.tax_rate, new.items, new.notes)
      is distinct from (old.customer, old.company, old.issued, old.valid_until, old.currency, old.tax_name, old.tax_rate, old.items, old.notes) then
    raise exception 'The customer has accepted this proposal. Set its status to draft before changing it.';
  end if;
  if new.status <> old.status and new.answered_at is not distinct from old.answered_at then
    new.answered_at := null;
    new.answered_by := '';
  end if;
  return new;
end $$;
create trigger quotes_guard_answer before update on public.quotes for each row execute function public.guard_quote_answer();

-- One row per attempt, so an account can't be used to send bulk email. Rows can't be changed or deleted.
create table public.quote_emails (
  id bigint generated always as identity primary key,
  member_id uuid not null default auth.uid() references public.members (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index quote_emails_member_idx on public.quote_emails (member_id, created_at);

-- Who can do what --------------------------------------------------------------------------------------

alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.settings enable row level security;
alter table public.leads enable row level security;
alter table public.lead_activity enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.events enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_emails enable row level security;

create policy "Team sees the team" on public.members for select to authenticated using ((select private.is_member()));
create policy "Edit yourself, or anyone as admin" on public.members for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin())) with check (id = (select auth.uid()) or (select private.is_admin()));
create policy "Admins remove people" on public.members for delete to authenticated using ((select private.is_admin()));
create policy "Admins manage invites" on public.invites for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Team sees settings" on public.settings for select to authenticated using ((select private.is_member()));
create policy "Admins change settings" on public.settings for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

do $$
declare t text;
begin
  foreach t in array array['leads', 'companies', 'contacts', 'events', 'quotes'] loop
    execute format('create policy "Team sees" on public.%I for select to authenticated using ((select private.is_member()))', t);
    execute format('create policy "Team adds" on public.%I for insert to authenticated with check ((select private.is_member()))', t);
    execute format('create policy "Team edits" on public.%I for update to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t);
  end loop;
  foreach t in array array['leads', 'companies', 'contacts', 'quotes'] loop
    execute format('create policy "Admins delete" on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;
create policy "Team deletes" on public.events for delete to authenticated using ((select private.is_member()));
create policy "Team sees" on public.lead_activity for select to authenticated using ((select private.is_member()));
create policy "Team adds as themselves" on public.lead_activity for insert to authenticated with check ((select private.is_member()) and member_id = (select auth.uid()));
create policy "See your sent emails" on public.quote_emails for select to authenticated using (member_id = (select auth.uid()));
create policy "Record your sent emails" on public.quote_emails for insert to authenticated with check ((select private.is_member()) and member_id = (select auth.uid()));

revoke all on all tables in schema public from anon, authenticated;
grant select, delete, update (name, role, reminders) on public.members to authenticated;
grant select, insert, delete on public.invites to authenticated;
grant select, update (business_name, address, email, phone, tax_number, currency, tax_name, tax_rate, enquiry_form) on public.settings to authenticated;
grant select, insert, update, delete on public.leads, public.companies, public.contacts, public.events, public.quotes to authenticated;
grant select, insert on public.lead_activity, public.quote_emails to authenticated;
-- The daily reminder job.
grant select on public.leads to service_role;
grant select, update on public.members to service_role;

-- Public pages -------------------------------------------------------------------------------------------
-- These are the only things a visitor who isn't logged in can use. They run with the database owner's
-- rights, so each one checks its key and returns only what the page shows.

create function public.enquiry_form(p_key uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', business_name, 'phone', phone) from public.settings where form_key = p_key and enquiry_form;
$$;

create function public.submit_enquiry(p_key uuid, p_name text, p_company text, p_email text, p_phone text, p_project text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  lead uuid;
  email text := left(trim(coalesce(p_email, '')), 254);
  phone text := left(trim(coalesce(p_phone, '')), 40);
begin
  -- Locking the row makes the hourly limit hold when many arrive at once.
  perform 1 from public.settings where form_key = p_key and enquiry_form for update;
  if not found then raise exception 'This form is not taking enquiries.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 120 then raise exception 'Enter your name.'; end if;
  if email = '' and phone = '' then raise exception 'Enter an email address or phone number.'; end if;
  if email <> '' and email !~ '^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$' then raise exception 'Check your email address.'; end if;
  if (select count(*) from public.lead_activity where kind = 'enquiry' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We are getting a lot of enquiries. Please try again in an hour.';
  end if;

  insert into public.leads (owner_id, name, company, email, phone, project, source, follow_up)
    values (null, trim(p_name), left(trim(coalesce(p_company, '')), 120), email, phone,
      case when p_project = any (enum_range(null::public.project_type)::text[]) then p_project::public.project_type else 'other' end, 'website', current_date)
    returning id into lead;
  insert into public.lead_activity (lead_id, member_id, kind, body, created_at)
    values (lead, null, 'enquiry', left(trim(coalesce(p_message, '')), 4000), clock_timestamp());
end $$;

create function public.public_quote(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'quote', jsonb_build_object('number', q.number, 'customer', q.customer, 'company', q.company, 'email', q.email, 'status', q.status, 'issued', q.issued,
      'valid_until', q.valid_until, 'currency', q.currency, 'tax_name', q.tax_name, 'tax_rate', q.tax_rate, 'items', q.items, 'notes', q.notes,
      'answered_by', q.answered_by, 'updated_at', q.updated_at),
    'from', jsonb_build_object('business_name', s.business_name, 'address', s.address, 'email', s.email, 'phone', s.phone, 'tax_number', s.tax_number))
  from public.quotes q cross join public.settings s
  where q.token = p_token and q.status <> 'draft';
$$;

-- p_version is the updated_at the customer was shown, so nobody accepts a price they haven't seen.
create function public.answer_quote(p_token uuid, p_version timestamptz, p_accept boolean, p_name text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes;
  who text := left(trim(coalesce(p_name, '')), 120);
begin
  select * into q from public.quotes where token = p_token and status <> 'draft' for update;
  if q.id is null then raise exception 'This proposal is no longer available.'; end if;
  if q.status <> 'sent' then raise exception 'This proposal has already been answered.'; end if;
  if q.updated_at is distinct from p_version then raise exception 'This proposal has changed since you opened it. Please check it again.'; end if;
  if q.valid_until < current_date then raise exception 'This proposal has expired. Please ask for a new one.'; end if;
  if who = '' then raise exception 'Enter your name.'; end if;
  if p_accept is null then raise exception 'Choose an answer.'; end if;

  update public.quotes set status = case when p_accept then 'accepted' else 'declined' end::public.quote_status,
    answered_at = now(), answered_by = who where id = q.id;
  if q.lead_id is not null then
    if p_accept then
      update public.leads set stage = 'won' where id = q.lead_id;
    else
      update public.leads set follow_up = current_date where id = q.lead_id and stage not in ('won', 'lost');
    end if;
    insert into public.lead_activity (lead_id, member_id, kind, body, created_at)
      values (q.lead_id, null, 'answer', who || case when p_accept then ' accepted' else ' declined' end || ' proposal P-' || lpad(q.number::text, greatest(4, length(q.number::text)), '0')
        || case when trim(coalesce(p_note, '')) <> '' then E':\n' || left(trim(p_note), 1000) else '.' end, clock_timestamp());
  end if;
end $$;

revoke execute on function public.enquiry_form, public.submit_enquiry, public.public_quote, public.answer_quote from public;
grant execute on function public.enquiry_form, public.submit_enquiry, public.public_quote, public.answer_quote to anon, authenticated;
