-- Recompute counters and chat previews from migrated child rows (triggers fired while importing).
update public.posts p
set like_count = (select count(*) from public.post_likes l where l.post_id = p.id),
    comment_count = (select count(*) from public.comments c where c.post_id = p.id),
    view_count = (select count(*) from public.post_views v where v.post_id = p.id);

update public.chats c
set last_message = m.preview,
    last_message_kind = m.kind,
    last_sender = m.uid,
    updated_at = m.created_at
from (
  select distinct on (chat_id)
    chat_id, uid, kind, created_at,
    case kind
      when 'image' then left(case when btrim(coalesce(text, '')) <> '' then 'Foto · ' || btrim(text) else 'Foto' end, 80)
      when 'audio' then 'Mensagem de voz'
      when 'document' then left('Documento · ' || coalesce(file_name, 'ficheiro'), 80)
      when 'poll' then left('Sondagem · ' || coalesce(poll ->> 'question', ''), 80)
      else left(btrim(coalesce(text, '')), 80)
    end as preview
  from public.messages
  order by chat_id, created_at desc
) m
where c.id = m.chat_id;

delete from public.chat_activity;
