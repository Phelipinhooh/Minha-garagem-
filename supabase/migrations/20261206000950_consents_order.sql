-- Desempate estável do estado atual dos consentimentos.
-- created_at (now()) é igual para registros gravados na mesma transação; o
-- desempate por id (UUID aleatório) podia escolher o registro mais antigo.
-- A sequência de inserção garante que o último registro gravado vale.
alter table public.user_consents add column seq bigint generated always as identity;

create or replace view public.current_user_consents
with (security_invoker = true)
as
select distinct on (user_id, consent_type)
  user_id, consent_type, document_version, accepted, accepted_at, revoked_at, created_at
from public.user_consents
order by user_id, consent_type, created_at desc, seq desc;
