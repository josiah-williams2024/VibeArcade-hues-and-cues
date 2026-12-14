begin;

create schema if not exists hues_private;

create table hues_private.rooms (
    id uuid primary key default gen_random_uuid(),
    invite uuid not null unique default gen_random_uuid(),
    host_id uuid not null references auth.users(id),
    created_at timestamptz not null default now()
);

create table hues_private.members (
    room_id uuid not null references hues_private.rooms(id) on delete cascade,
    user_id uuid not null references auth.users(id),
    name text not null check (char_length(name) between 1 and 30),
    position smallint not null check (position between 0 and 9),
    primary key (room_id, user_id),
    unique (room_id, position)
);

alter table hues_private.rooms enable row level security;
alter table hues_private.members enable row level security;

create function public.create_hues_room(player_name text)
returns table (room_id uuid, invite_token uuid, is_host boolean)
language plpgsql security definer set search_path = ''
as $$
declare player uuid := auth.uid();
begin
    if player is null then raise exception 'Sign in before creating a room'; end if;
    if nullif(trim(player_name), '') is null or char_length(trim(player_name)) > 30 then
        raise exception 'Choose a name between 1 and 30 characters';
    end if;

    insert into hues_private.rooms (host_id) values (player)
    returning id, invite into room_id, invite_token;
    insert into hues_private.members (room_id, user_id, name, position)
    values (room_id, player, trim(player_name), 0);
    is_host := true;
    return next;
end;
$$;

create function public.join_hues_room(invite_token uuid, player_name text)
returns table (room_id uuid, is_host boolean)
language plpgsql security definer set search_path = ''
as $$
declare
    player uuid := auth.uid();
    next_position smallint;
    room_host uuid;
begin
    if player is null then raise exception 'Sign in before joining a room'; end if;
    if nullif(trim(player_name), '') is null or char_length(trim(player_name)) > 30 then
        raise exception 'Choose a name between 1 and 30 characters';
    end if;

    select r.id, r.host_id into room_id, room_host from hues_private.rooms r
    where r.invite = invite_token for update;
    if room_id is null then raise exception 'Invalid room invite'; end if;

    select m.position into next_position from hues_private.members m
    where m.room_id = join_hues_room.room_id and m.user_id = player;

    if next_position is null then
        select count(*)::smallint into next_position from hues_private.members m
        where m.room_id = join_hues_room.room_id;
        if next_position >= 10 then raise exception 'Hues room is full'; end if;
        insert into hues_private.members (room_id, user_id, name, position)
        values (room_id, player, trim(player_name), next_position);
    end if;

    is_host := room_host = player;
    return next;
end;
$$;

create function public.hues_room_roster(target_room uuid)
returns table (user_id uuid, name text, "position" smallint)
language sql stable security definer set search_path = ''
as $$
    select m.user_id, m.name, m.position from hues_private.members m
    where m.room_id = target_room
      and exists (select 1 from hues_private.members caller
          where caller.room_id = target_room and caller.user_id = auth.uid())
    order by m.position;
$$;

revoke execute on function public.create_hues_room(text) from public, anon;
revoke execute on function public.join_hues_room(uuid, text) from public, anon;
revoke execute on function public.hues_room_roster(uuid) from public, anon;
grant execute on function public.create_hues_room(text) to authenticated;
grant execute on function public.join_hues_room(uuid, text) to authenticated;
grant execute on function public.hues_room_roster(uuid) to authenticated;

create function hues_private.can_broadcast_on(topic text, sending boolean)
returns boolean language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from hues_private.members me
        join hues_private.rooms r on r.id = me.room_id
        where me.user_id = auth.uid() and (
            (topic = 'hues:' || r.id || ':state:' || me.user_id and not sending)
            or (sending and r.host_id = me.user_id and exists (
                select 1 from hues_private.members recipient
                where recipient.room_id = r.id
                  and topic = 'hues:' || r.id || ':state:' || recipient.user_id
            ))
            or (topic = 'hues:' || r.id || ':action:' || me.user_id)
            or (not sending and r.host_id = me.user_id and exists (
                select 1 from hues_private.members sender
                where sender.room_id = r.id
                  and topic = 'hues:' || r.id || ':action:' || sender.user_id
            ))
        )
    );
$$;

revoke execute on function hues_private.can_broadcast_on(text, boolean) from public, anon;
grant execute on function hues_private.can_broadcast_on(text, boolean) to authenticated;

create policy "Hues players receive permitted broadcasts"
on realtime.messages for select to authenticated
using (extension = 'broadcast' and hues_private.can_broadcast_on(realtime.topic(), false));
create policy "Hues players send permitted broadcasts"
on realtime.messages for insert to authenticated
with check (extension = 'broadcast' and hues_private.can_broadcast_on(realtime.topic(), true));

commit;
