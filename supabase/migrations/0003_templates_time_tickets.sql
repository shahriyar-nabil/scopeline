-- Ready-made proposals, time tracking, support tickets, client pages and notifications.

create type public.ticket_status as enum ('open', 'waiting', 'solved');

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  type public.project_type not null default 'other',
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.times (
  id uuid primary key default gen_random_uuid(),
  member_id uuid default auth.uid() references public.members (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  date date not null,
  minutes integer not null check (minutes between 1 and 1440),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index times_project_idx on public.times (project_id);
create index times_member_idx on public.times (member_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique,
  project_id uuid references public.projects (id) on delete set null,
  assignee_id uuid references public.members (id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null default '' check (length(body) <= 4000),
  customer text not null default '',
  status public.ticket_status not null default 'open',
  priority public.task_priority not null default 'normal',
  from_client boolean not null default false,
  created_at timestamptz not null default now()
);
create index tickets_project_idx on public.tickets (project_id);
create index tickets_assignee_idx on public.tickets (assignee_id);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  member_id uuid default auth.uid() references public.members (id) on delete set null,
  author text not null default '', -- The client's name. Empty when it is from the team.
  body text not null check (length(trim(body)) between 1 and 4000),
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index replies_ticket_idx on public.replies (ticket_id, created_at);
create index replies_member_idx on public.replies (member_id);

-- Each project can have a private page for its client. It stays closed until someone turns it on.
alter table public.projects add column portal boolean not null default false,
  add column token uuid not null default gen_random_uuid() unique;
-- Notifications older than this have been read.
alter table public.members add column seen_at timestamptz;
grant update (seen_at) on public.members to authenticated;

alter table public.settings add column next_ticket integer not null default 1;
create function public.number_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.settings set next_ticket = next_ticket + 1 returning next_ticket - 1 into new.number;
  return new;
end $$;
create trigger tickets_number before insert on public.tickets for each row execute function public.number_ticket();

-- An answer from the team waits for the client. An answer from the client opens the ticket again.
create function public.move_ticket() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.author <> '' then
    update public.tickets set status = 'open' where id = new.ticket_id;
  elsif not new.internal then
    update public.tickets set status = 'waiting' where id = new.ticket_id and status = 'open';
  end if;
  return null;
end $$;
create trigger replies_move_ticket after insert on public.replies for each row execute function public.move_ticket();

-- Who can do what --------------------------------------------------------------------------------------

alter table public.templates enable row level security;
alter table public.times enable row level security;
alter table public.tickets enable row level security;
alter table public.replies enable row level security;
do $$
declare t text;
begin
  foreach t in array array['templates', 'times', 'tickets', 'replies'] loop
    execute format('create policy "Team sees" on public.%I for select to authenticated using ((select private.is_member()))', t);
  end loop;
  foreach t in array array['templates', 'tickets'] loop
    execute format('create policy "Team adds" on public.%I for insert to authenticated with check ((select private.is_member()))', t);
    execute format('create policy "Team edits" on public.%I for update to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t);
    execute format('create policy "Admins delete" on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;
-- People log their own time. Admins can correct anyone's.
create policy "Log your own time" on public.times for insert to authenticated with check ((select private.is_member()) and member_id = (select auth.uid()));
create policy "Edit your own time, or any as admin" on public.times for update to authenticated
  using ((select private.is_admin()) or ((select private.is_member()) and member_id = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.is_member()) and member_id = (select auth.uid())));
create policy "Delete your own time, or any as admin" on public.times for delete to authenticated
  using ((select private.is_admin()) or ((select private.is_member()) and member_id = (select auth.uid())));
-- Replies can't be changed afterwards, and the team can't write as the client.
create policy "Reply as yourself" on public.replies for insert to authenticated with check ((select private.is_member()) and member_id = (select auth.uid()) and author = '');

revoke all on public.templates, public.times, public.tickets, public.replies from anon, authenticated;
grant select, insert, update, delete on public.templates, public.tickets to authenticated;
grant select, insert, delete, update (project_id, date, minutes, note) on public.times to authenticated;
grant select, insert on public.replies to authenticated;

-- The client's page ----------------------------------------------------------------------------------------
-- Like the other public pages: these check the secret link and return only what the page shows.

create function public.client_page(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'project', jsonb_build_object('name', p.name, 'company', p.company, 'status', p.status, 'start_date', p.start_date, 'due_date', p.due_date, 'milestones', p.milestones,
      'progress', case when p.status = 'done' then 100
        when exists (select 1 from public.tasks where project_id = p.id) then (select round(100.0 * count(*) filter (where status = 'done') / count(*)) from public.tasks where project_id = p.id)
        else coalesce((select round(100.0 * count(*) filter (where (m ->> 'done')::boolean) / nullif(count(*), 0)) from jsonb_array_elements(p.milestones) m), 0) end),
    'invoices', coalesce((select jsonb_agg(jsonb_build_object('number', i.number, 'customer', i.customer, 'company', i.company, 'email', i.email, 'status', i.status, 'issued', i.issued, 'due', i.due,
      'paid_on', i.paid_on, 'currency', i.currency, 'tax_name', i.tax_name, 'tax_rate', i.tax_rate, 'items', i.items, 'notes', i.notes) order by i.number)
      from public.invoices i where i.project_id = p.id and i.status <> 'draft'), '[]'),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'title', t.title, 'body', t.body, 'status', t.status, 'created_at', t.created_at,
      'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'from_client', r.author <> '', 'name', coalesce(nullif(r.author, ''), m.name, s.business_name), 'body', r.body, 'created_at', r.created_at) order by r.created_at)
        from public.replies r left join public.members m on m.id = r.member_id where r.ticket_id = t.id and not r.internal), '[]')) order by t.number desc)
      from public.tickets t where t.project_id = p.id), '[]'),
    'from', jsonb_build_object('business_name', s.business_name, 'address', s.address, 'email', s.email, 'phone', s.phone, 'tax_number', s.tax_number))
  from public.projects p cross join public.settings s
  where p.token = p_token and p.portal;
$$;

-- Starts a ticket, or answers one when p_ticket is given.
create function public.client_message(p_token uuid, p_ticket uuid, p_name text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  project uuid;
  who text := left(trim(coalesce(p_name, '')), 120);
  message text := left(trim(coalesce(p_body, '')), 4000);
begin
  -- Locking the row makes the hourly limit hold when many arrive at once.
  select id into project from public.projects where token = p_token and portal for update;
  if project is null then raise exception 'This page is no longer available.'; end if;
  if who = '' then raise exception 'Enter your name.'; end if;
  if message = '' then raise exception 'Write a message.'; end if;
  if (select count(*) from public.tickets where project_id = project and from_client and created_at > now() - interval '1 hour')
    + (select count(*) from public.replies r join public.tickets t on t.id = r.ticket_id where t.project_id = project and r.author <> '' and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That is a lot of messages. Please try again in an hour.';
  end if;

  if p_ticket is null then
    if trim(coalesce(p_title, '')) = '' then raise exception 'Enter a subject.'; end if;
    insert into public.tickets (project_id, title, body, customer, from_client) values (project, left(trim(p_title), 200), message, who, true);
  else
    if not exists (select 1 from public.tickets where id = p_ticket and project_id = project) then raise exception 'This ticket no longer exists.'; end if;
    insert into public.replies (ticket_id, member_id, author, body) values (p_ticket, null, who, message);
  end if;
end $$;

revoke execute on function public.client_page, public.client_message from public;
grant execute on function public.client_page, public.client_message to anon, authenticated;
