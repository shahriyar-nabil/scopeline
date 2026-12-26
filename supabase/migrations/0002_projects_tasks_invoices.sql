-- What happens after a deal is won: projects, tasks and invoices, shared by the team like everything else.

create type public.project_status as enum ('planning', 'active', 'paused', 'done');
create type public.task_status as enum ('todo', 'doing', 'review', 'done');
create type public.task_priority as enum ('high', 'normal', 'low');
create type public.invoice_status as enum ('draft', 'sent', 'paid');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads (id) on delete set null,
  owner_id uuid default auth.uid() references public.members (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 160),
  company text not null default '',
  type public.project_type not null default 'other',
  status public.project_status not null default 'planning',
  start_date date,
  due_date date,
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  milestones jsonb not null default '[]' check (jsonb_typeof(milestones) = 'array'),
  notes text not null default '',
  created_at timestamptz not null default now(),
  check (due_date >= start_date)
);
create index projects_lead_idx on public.projects (lead_id);
create index projects_owner_idx on public.projects (owner_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  assignee_id uuid references public.members (id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 200),
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'normal',
  due date,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_assignee_idx on public.tasks (assignee_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique,
  project_id uuid references public.projects (id) on delete set null,
  quote_id uuid references public.quotes (id) on delete set null,
  customer text not null check (length(trim(customer)) > 0),
  company text not null default '',
  email text not null default '',
  status public.invoice_status not null default 'draft',
  issued date not null,
  due date not null check (due >= issued),
  paid_on date,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  tax_name text not null default 'VAT',
  tax_rate numeric(5, 2) not null default 0 check (tax_rate between 0 and 100),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  notes text not null default '',
  created_at timestamptz not null default now(),
  check ((status = 'paid') = (paid_on is not null))
);
create index invoices_project_idx on public.invoices (project_id);
create index invoices_quote_idx on public.invoices (quote_id);

-- Numbers only go up, so a deleted invoice's number is never reused. Staff can't change settings, hence the owner's rights.
alter table public.settings add column next_invoice integer not null default 1;
create function public.number_invoice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.settings set next_invoice = next_invoice + 1 returning next_invoice - 1 into new.number;
  return new;
end $$;
create trigger invoices_number before insert on public.invoices for each row execute function public.number_invoice();

-- Renaming a company renames it on its projects too.
create function public.rename_project_company() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.projects set company = new.name where lower(trim(company)) = lower(old.name);
  return null;
end $$;
create trigger companies_rename_projects after update of name on public.companies
  for each row when (old.name is distinct from new.name) execute function public.rename_project_company();

alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.invoices enable row level security;
do $$
declare t text;
begin
  foreach t in array array['projects', 'tasks', 'invoices'] loop
    execute format('create policy "Team sees" on public.%I for select to authenticated using ((select private.is_member()))', t);
    execute format('create policy "Team adds" on public.%I for insert to authenticated with check ((select private.is_member()))', t);
    execute format('create policy "Team edits" on public.%I for update to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t);
  end loop;
end $$;
create policy "Admins delete" on public.projects for delete to authenticated using ((select private.is_admin()));
create policy "Admins delete" on public.invoices for delete to authenticated using ((select private.is_admin()));
create policy "Team deletes" on public.tasks for delete to authenticated using ((select private.is_member()));
revoke all on public.projects, public.tasks, public.invoices from anon, authenticated;
grant select, insert, update, delete on public.projects, public.tasks, public.invoices to authenticated;
