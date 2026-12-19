-- Additive migration. Keep a private snapshot before enabling the new UI.
create schema if not exists naka_private;
revoke all on schema naka_private from public, anon, authenticated;
create table naka_private.before_v2 as select now() saved_at, w.* from public.naka_workspace w;
create table naka_private.preferences (
 member uuid primary key references public.naka_members(user_id) on delete cascade,
 owner text not null default '' check(length(owner)<=120),
 mail boolean not null default false,
 digest text unique, kinds jsonb, mine boolean not null default false
);
create table naka_private.deliveries (
 member uuid references public.naka_members(user_id) on delete cascade,
 day date not null, primary key(member,day)
);
revoke all on all tables in schema naka_private from public,anon,authenticated;

create function public.naka_profile(action text, settings jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token text; p naka_private.preferences;
begin
 if not exists(select from public.naka_members where user_id=uid) then raise exception 'Membership required'; end if;
 insert into naka_private.preferences(member) values(uid) on conflict do nothing;
 select * into p from naka_private.preferences where member=uid for update;
 if action='save' then
   if (settings->>'mail')::boolean and nullif(trim(settings->>'owner'),'') is null then raise exception 'Missing owner'; end if;
   update naka_private.preferences set owner=trim(settings->>'owner'),mail=(settings->>'mail')::boolean,
    digest=case when mine and owner<>trim(settings->>'owner') then null else digest end where member=uid returning * into p;
 elsif action='issue' then
   if jsonb_array_length(settings->'kinds') not between 1 and 4 or not (settings->'kinds' <@ '["tasks","plan","meetings","agms"]'::jsonb)
    or ((settings->>'mine')::boolean and p.owner='') then raise exception 'Invalid selection'; end if;
   token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   update naka_private.preferences set digest=encode(sha256(convert_to(token,'UTF8')),'hex'),kinds=settings->'kinds',mine=(settings->>'mine')::boolean where member=uid;
   return to_jsonb(token);
 elsif action='revoke' then
   update naka_private.preferences set digest=null where member=uid;
 elsif action!='get' then raise exception 'Invalid action';
 end if;
 return jsonb_build_object('owner',p.owner,'mail',p.mail,'ready',(select count(*)=2 from vault.decrypted_secrets where name in ('resend_api_key','naka_sender')));
end $$;
revoke all on function public.naka_profile from public,anon;
grant execute on function public.naka_profile to authenticated;

create function public.naka_feed(hash text) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('payload',w.payload,'owner',p.owner,'mine',p.mine,'kinds',p.kinds)
 from naka_private.preferences p join public.naka_members m on m.user_id=p.member cross join public.naka_workspace w
 where p.digest=hash and w.id='main'
$$;
revoke all on function public.naka_feed from public,anon,authenticated;
grant execute on function public.naka_feed to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret(gen_random_uuid()::text,'naka_cron_token');
create function public.naka_digest(secret text) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('payload',w.payload,
 'key',(select decrypted_secret from vault.decrypted_secrets where name='resend_api_key'),
 'sender',(select decrypted_secret from vault.decrypted_secrets where name='naka_sender'),
 'people',(select jsonb_agg(jsonb_build_object('id',p.member,'email',u.email,'owner',p.owner))
   from naka_private.preferences p join auth.users u on u.id=p.member join public.naka_members m on m.user_id=p.member
   where p.mail and u.email_confirmed_at is not null and not exists(select from naka_private.deliveries d where d.member=p.member and d.day=(now() at time zone 'Europe/Zurich')::date)))
 from public.naka_workspace w where w.id='main' and secret=(select decrypted_secret from vault.decrypted_secrets where name='naka_cron_token')
$$;
create function public.naka_sent(uid uuid, sent_day date) returns void language sql security definer set search_path='' as $$
 insert into naka_private.deliveries values(uid,sent_day) on conflict do nothing
$$;
revoke all on function public.naka_digest,public.naka_sent from public,anon,authenticated;
grant execute on function public.naka_digest,public.naka_sent to service_role;
select cron.schedule('naka-reminders','0,30 7 * * *',$job$
 select net.http_post(url:='https://ubuwstptroyarcuglpig.supabase.co/functions/v1/naka-calendar',
 headers:=jsonb_build_object('Content-Type','application/json','x-naka-cron',decrypted_secret),body:='{}'::jsonb,timeout_milliseconds:=30000)
 from vault.decrypted_secrets where name='naka_cron_token'
 and (select count(*) from vault.decrypted_secrets where name in ('resend_api_key','naka_sender'))=2
$job$);
