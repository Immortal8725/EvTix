-- LOCAL TEST DATABASE ONLY. Seeds 100 000 people into the waiting room for one event (lottery positions, as early joiners).
-- psql -v E=<event-id> -f loadtest/onsale_100k_seed.sql ; clean up afterwards with the block at the bottom.
insert into users(phone) select '+2760' || lpad(g::text,7,'0') from generate_series(1,100000) g on conflict do nothing;
insert into drop_queue_entries(event_id,user_id,position,status,early)
  select :'E', id, (1+floor(random()*999999998))::int, 'waiting', true from users where phone like '+2760%' on conflict do nothing;
update events set big_onsale=true, queue_enabled=false, prewarmed_at=null, onsale_at=now()+interval '60 seconds',
  room_opens_minutes=20, admit_per_minute=6000 where id=:'E';
-- Clean up:
-- delete from drop_queue_entries where event_id=:'E'; delete from users where phone like '+2760%';
-- update events set big_onsale=false, onsale_at=null, queue_enabled=false where id=:'E';
