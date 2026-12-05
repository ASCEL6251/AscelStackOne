begin;

create table public.ascel_members (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null unique,
  email text not null unique check (email = lower(btrim(email))),
  display_name text not null check (char_length(display_name) between 1 and 100),
  role text not null check (role in ('CEO', 'CTO', 'CFO', 'COO', 'CMO', 'Staff')),
  active boolean not null default true
);
create unique index ascel_members_founder_role on public.ascel_members (role) where role <> 'Staff';

create table public.ascel_devices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.ascel_members (id),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (char_length(label) between 1 and 80),
  platform text not null check (platform in ('macos', 'windows')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'revoked')),
  created_at timestamptz not null default now(),
  unique (member_id, key_hash)
);

create table public.ascel_handoffs (
  id uuid primary key default gen_random_uuid(),
  verifier_hash text not null check (verifier_hash ~ '^[0-9a-f]{64}$'),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (char_length(label) between 1 and 80),
  platform text not null check (platform in ('macos', 'windows')),
  member_id uuid references public.ascel_members (id),
  device_id uuid references public.ascel_devices (id),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  consumed_at timestamptz,
  check ((member_id is null) = (device_id is null))
);
create index ascel_handoffs_expiration on public.ascel_handoffs (expires_at);

create table public.ascel_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  device_id uuid not null references public.ascel_devices (id),
  expires_at timestamptz not null default (now() + interval '8 hours')
);
create index ascel_sessions_expiration on public.ascel_sessions (expires_at);
create index ascel_sessions_device on public.ascel_sessions (device_id);

create table public.ascel_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  team text not null check (char_length(btrim(team)) between 1 and 80),
  status text not null default 'Planned' check (status in ('Planned', 'In progress', 'In review', 'Completed')),
  due_date date,
  created_by uuid not null references public.ascel_members (id),
  created_at timestamptz not null default now()
);
create index ascel_projects_order on public.ascel_projects (created_at desc, id desc);

create table public.ascel_project_assignments (
  member_id uuid not null references public.ascel_members (id),
  project_id uuid not null references public.ascel_projects (id) on delete cascade,
  primary key (member_id, project_id)
);

create table public.ascel_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.ascel_members (id),
  action text not null,
  subject_id uuid not null,
  related_member_id uuid references public.ascel_members (id),
  created_at timestamptz not null default now()
);

alter table public.ascel_members enable row level security;
alter table public.ascel_devices enable row level security;
alter table public.ascel_handoffs enable row level security;
alter table public.ascel_sessions enable row level security;
alter table public.ascel_projects enable row level security;
alter table public.ascel_project_assignments enable row level security;
alter table public.ascel_audit enable row level security;

revoke all on public.ascel_members, public.ascel_devices, public.ascel_handoffs, public.ascel_sessions,
  public.ascel_projects, public.ascel_project_assignments, public.ascel_audit from public, anon, authenticated, service_role;
grant select on public.ascel_members to service_role;
grant select, insert, delete on public.ascel_project_assignments to service_role;
grant select, insert, update on public.ascel_devices to service_role;
grant select, insert, update, delete on public.ascel_handoffs to service_role;
grant select, insert, delete on public.ascel_sessions to service_role;
grant select, insert on public.ascel_projects to service_role;
grant insert on public.ascel_audit to service_role;

create function public.ascel_start_handoff(p_verifier_hash text, p_device_key_hash text, p_label text, p_platform text)
returns uuid language sql set search_path = '' as $$
  insert into public.ascel_handoffs (verifier_hash, key_hash, label, platform)
    values (p_verifier_hash, p_device_key_hash, p_label, p_platform)
    returning id;
$$;

create function public.ascel_authorize_handoff(p_id uuid, p_clerk_user_id text, p_email text, p_founder_role text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  handoff public.ascel_handoffs;
  member public.ascel_members;
  device public.ascel_devices;
begin
  select * into handoff from public.ascel_handoffs
    where id = p_id and expires_at > clock_timestamp() and consumed_at is null for update;
  if not found then return 'expired'; end if;
  if handoff.member_id is not null then return 'already_authorized'; end if;

  select * into member from public.ascel_members where clerk_user_id = p_clerk_user_id
    and email = p_email and active for share;
  if not found or (member.role <> 'Staff' and member.role is distinct from p_founder_role) then return 'denied'; end if;

  insert into public.ascel_devices (member_id, key_hash, label, platform)
    values (member.id, handoff.key_hash, handoff.label, handoff.platform)
    on conflict (member_id, key_hash) do nothing;
  select * into device from public.ascel_devices where member_id = member.id and key_hash = handoff.key_hash for share;
  if device.status = 'revoked' then return 'denied'; end if;

  update public.ascel_handoffs set member_id = member.id, device_id = device.id where id = p_id;
  insert into public.ascel_audit (actor_id, action, subject_id) values (member.id, 'device.handoff_authorized', device.id);
  return 'authorized';
end;
$$;

create function public.ascel_exchange_handoff(p_id uuid, p_verifier_hash text, p_token_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  handoff public.ascel_handoffs;
  device_status text;
begin
  select * into handoff from public.ascel_handoffs where id = p_id and verifier_hash = p_verifier_hash
    and expires_at > clock_timestamp() and consumed_at is null for update;
  if not found then return 'expired'; end if;
  if handoff.device_id is null then return 'waiting'; end if;

  select d.status into device_status from public.ascel_members m join public.ascel_devices d on d.member_id = m.id
    where m.id = handoff.member_id and m.active and d.id = handoff.device_id for share of m, d;
  if not found or device_status = 'revoked' then return 'denied'; end if;
  if device_status = 'pending' then return 'approval_required'; end if;

  insert into public.ascel_sessions (token_hash, device_id) values (p_token_hash, handoff.device_id);
  update public.ascel_handoffs set consumed_at = clock_timestamp() where id = p_id;
  insert into public.ascel_audit (actor_id, action, subject_id) values (handoff.member_id, 'session.created', handoff.device_id);
  return 'ready';
end;
$$;

create function public.ascel_active_member(p_token_hash text)
returns public.ascel_members language sql security definer set search_path = '' as $$
  select m.* from public.ascel_sessions s
  join public.ascel_devices d on d.id = s.device_id
  join public.ascel_members m on m.id = d.member_id
  where s.token_hash = p_token_hash and s.expires_at > clock_timestamp() and d.status = 'approved' and m.active
  for share of m, d, s;
$$;

create function public.ascel_current_member(p_token_hash text)
returns jsonb language sql set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role)
    from public.ascel_active_member(p_token_hash) m where m.id is not null;
$$;

create function public.ascel_end_session(p_token_hash text)
returns void language sql set search_path = '' as $$
  with ended as (
    delete from public.ascel_sessions where token_hash = p_token_hash returning device_id
  )
  insert into public.ascel_audit (actor_id, action, subject_id)
  select d.member_id, 'session.ended', d.id from ended join public.ascel_devices d on d.id = ended.device_id;
$$;

create function public.ascel_list_projects(p_token_hash text, p_limit integer, p_before_at timestamptz, p_before_id uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
begin
  if member.id is null then return null; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(project) order by project.created_at desc, project.id desc), '[]'::jsonb)
    from (
      select p.id, p.name, p.team, p.status, p.due_date, p.created_at
      from public.ascel_projects p
      where (member.role <> 'Staff' or exists (
        select 1 from public.ascel_project_assignments a where a.member_id = member.id and a.project_id = p.id
      ))
      and (p_before_at is null or (p.created_at, p.id) < (p_before_at, p_before_id))
      order by p.created_at desc, p.id desc
      limit least(greatest(p_limit, 1), 101)
    ) project
  );
end;
$$;

create function public.ascel_create_project(p_token_hash text, p_id uuid, p_name text, p_team text, p_due_date date)
returns jsonb language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
  project public.ascel_projects;
begin
  if member.id is null then return null; end if;
  if member.role not in ('CEO', 'CTO', 'COO') then return jsonb_build_object('status', 'denied'); end if;

  insert into public.ascel_projects (id, name, team, due_date, created_by)
    values (p_id, p_name, p_team, p_due_date, member.id)
    on conflict (id) do nothing returning * into project;
  if found then
    insert into public.ascel_audit (actor_id, action, subject_id) values (member.id, 'project.created', project.id);
  else
    select * into project from public.ascel_projects where id = p_id and created_by = member.id;
    if not found or project.name is distinct from p_name or project.team is distinct from p_team
      or project.due_date is distinct from p_due_date then
      return jsonb_build_object('status', 'conflict');
    end if;
  end if;
  return jsonb_build_object('status', 'saved', 'project', to_jsonb(project) - 'created_by');
end;
$$;

create function public.ascel_project_assignments_get(p_token_hash text, p_project_id uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
begin
  if member.id is null then return null; end if;
  if member.role not in ('CEO', 'CTO', 'COO') then return jsonb_build_object('status', 'denied'); end if;
  if not exists (select 1 from public.ascel_projects where id = p_project_id) then
    return jsonb_build_object('status', 'missing');
  end if;
  return jsonb_build_object('status', 'ok', 'assignments', (
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'email', m.email, 'active', m.active)
      order by m.display_name, m.id), '[]'::jsonb)
    from public.ascel_project_assignments a join public.ascel_members m on m.id = a.member_id
    where a.project_id = p_project_id
  ));
end;
$$;

create function public.ascel_project_assignments_add(p_token_hash text, p_project_id uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
  assignee public.ascel_members;
begin
  if member.id is null then return null; end if;
  if member.role not in ('CEO', 'CTO', 'COO') then return jsonb_build_object('status', 'denied'); end if;
  perform 1 from public.ascel_projects where id = p_project_id for key share;
  if not found then return jsonb_build_object('status', 'missing'); end if;

  select * into assignee from public.ascel_members where role = 'Staff' and email = p_email and active for share;
  if not found then return jsonb_build_object('status', 'missing_staff'); end if;

  insert into public.ascel_project_assignments (member_id, project_id)
    values (assignee.id, p_project_id) on conflict do nothing;
  if found then
    insert into public.ascel_audit (actor_id, action, subject_id, related_member_id)
      values (member.id, 'project.staff_assigned', p_project_id, assignee.id);
  end if;
  return jsonb_build_object('status', 'saved', 'assignment',
    jsonb_build_object('id', assignee.id, 'name', assignee.display_name, 'email', assignee.email, 'active', assignee.active));
end;
$$;

create function public.ascel_project_assignments_remove(p_token_hash text, p_project_id uuid, p_member_id uuid)
returns text language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
begin
  if member.id is null then return 'unauthorized'; end if;
  if member.role not in ('CEO', 'CTO', 'COO') then return 'denied'; end if;

  delete from public.ascel_project_assignments where project_id = p_project_id and member_id = p_member_id;
  if found then
    insert into public.ascel_audit (actor_id, action, subject_id, related_member_id)
      values (member.id, 'project.staff_unassigned', p_project_id, p_member_id);
  end if;
  return 'saved';
end;
$$;

create function public.ascel_list_devices(p_token_hash text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  member public.ascel_members := public.ascel_active_member(p_token_hash);
begin
  if member.id is null then return null; end if;
  if member.role = 'Staff' then return jsonb_build_object('status', 'denied'); end if;
  return jsonb_build_object('status', 'ok', 'devices', (
    select coalesce(jsonb_agg(to_jsonb(device)), '[]'::jsonb)
    from (
      select d.id, d.label, d.platform, d.status, d.created_at, m.display_name as member
      from public.ascel_devices d join public.ascel_members m on m.id = d.member_id
      order by case d.status when 'pending' then 0 when 'approved' then 1 else 2 end, d.created_at desc, d.id limit 100
    ) device
  ));
end;
$$;

create function public.ascel_set_device_status(p_token_hash text, p_device_id uuid, p_status text)
returns text language plpgsql set search_path = '' as $$
declare
  member public.ascel_members;
  device public.ascel_devices;
begin
  -- Serialize device-management operations before taking shared session locks.
  perform pg_advisory_xact_lock(1402698504);
  member := public.ascel_active_member(p_token_hash);
  if member.id is null then return 'unauthorized'; end if;
  if member.role = 'Staff' or p_status not in ('approved', 'revoked') then return 'denied'; end if;

  select * into device from public.ascel_devices where id = p_device_id for update;
  if not found then return 'missing'; end if;
  if device.status = p_status then return 'saved'; end if;
  if device.status = 'revoked' then return 'conflict'; end if;

  update public.ascel_devices set status = p_status where id = p_device_id;
  if p_status = 'revoked' then delete from public.ascel_sessions where device_id = p_device_id; end if;
  insert into public.ascel_audit (actor_id, action, subject_id) values (member.id, 'device.' || p_status, p_device_id);
  return 'saved';
end;
$$;

create function public.ascel_prune_expired()
returns void language plpgsql set search_path = '' as $$
begin
  delete from public.ascel_handoffs where expires_at <= clock_timestamp();
  delete from public.ascel_sessions where expires_at <= clock_timestamp();
end;
$$;

revoke execute on function
  public.ascel_start_handoff(text,text,text,text), public.ascel_authorize_handoff(uuid,text,text,text),
  public.ascel_exchange_handoff(uuid,text,text), public.ascel_active_member(text),
  public.ascel_current_member(text), public.ascel_end_session(text),
  public.ascel_list_projects(text,integer,timestamptz,uuid),
  public.ascel_create_project(text,uuid,text,text,date), public.ascel_list_devices(text),
  public.ascel_project_assignments_get(text,uuid), public.ascel_project_assignments_add(text,uuid,text),
  public.ascel_project_assignments_remove(text,uuid,uuid), public.ascel_set_device_status(text,uuid,text), public.ascel_prune_expired()
  from public, anon, authenticated;
grant execute on function
  public.ascel_start_handoff(text,text,text,text), public.ascel_authorize_handoff(uuid,text,text,text),
  public.ascel_exchange_handoff(uuid,text,text), public.ascel_active_member(text),
  public.ascel_current_member(text), public.ascel_end_session(text),
  public.ascel_list_projects(text,integer,timestamptz,uuid),
  public.ascel_create_project(text,uuid,text,text,date), public.ascel_list_devices(text),
  public.ascel_project_assignments_get(text,uuid), public.ascel_project_assignments_add(text,uuid,text),
  public.ascel_project_assignments_remove(text,uuid,uuid), public.ascel_set_device_status(text,uuid,text), public.ascel_prune_expired()
  to service_role;

commit;
