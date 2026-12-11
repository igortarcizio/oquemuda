-- Dispara o workflow "Selecionar destaques do dia" à meia-noite de Brasília.
-- O cron do GitHub atrasa horas ou pula disparos; o pg_cron do Supabase é pontual.
-- O seletor ignora disparos repetidos no mesmo dia, então os horários do GitHub
-- continuam como reserva sem girar os destaques duas vezes.
--
-- Antes de rodar: guardar no Vault (Dashboard > Project Settings > Vault, ou
-- Database > Vault) um segredo chamado github_dispatch_token com um token do GitHub
-- que tenha só "Actions: Read and write" no repositório igortarcizio/oquemuda.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.disparar_destaques_diarios()
returns bigint
language sql
security definer
set search_path = public, extensions
as $$
  select net.http_post(
    url := 'https://api.github.com/repos/igortarcizio/oquemuda/actions/workflows/destaques-diarios.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'github_dispatch_token'),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'oquemuda-pg-cron',
      'Content-Type', 'application/json'),
    body := jsonb_build_object('ref', 'main')
  );
$$;

-- Só o próprio banco chama a função; o site (anon) não pode disparar o workflow.
revoke all on function public.disparar_destaques_diarios() from public, anon, authenticated;

-- pg_cron usa UTC: 03:05 UTC = 00:05 em Brasília.
select cron.schedule('oqm-destaques-diarios', '5 3 * * *', $$select public.disparar_destaques_diarios()$$);
