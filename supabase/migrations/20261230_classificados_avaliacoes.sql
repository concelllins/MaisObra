-- Tabela global de avaliações (1 a 5 estrelas) e comentários dos Classificados
-- Permite leitura global e escrita segura via RPCs que validam campos e autoria.

create table if not exists public.classificados_avaliacoes (
  id text primary key,
  classificado_id text not null,
  autor_id text not null,
  autor_nome text not null,
  autor_perfil text not null default 'gestor',
  estrelas integer not null check (estrelas >= 1 and estrelas <= 5),
  comentario text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_classificados_avaliacoes_classificado_id
  on public.classificados_avaliacoes (classificado_id);

create unique index if not exists idx_classificados_avaliacoes_unique_autor
  on public.classificados_avaliacoes (classificado_id, autor_id);

alter table public.classificados_avaliacoes enable row level security;

drop policy if exists "classificados_avaliacoes_select_all" on public.classificados_avaliacoes;
create policy "classificados_avaliacoes_select_all"
  on public.classificados_avaliacoes
  for select
  to anon, authenticated
  using (true);

drop policy if exists "classificados_avaliacoes_insert_auth" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_update_own" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_delete_own" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_no_direct_insert" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_no_direct_update" on public.classificados_avaliacoes;
drop policy if exists "classificados_avaliacoes_no_direct_delete" on public.classificados_avaliacoes;

create policy "classificados_avaliacoes_no_direct_insert"
  on public.classificados_avaliacoes
  for insert
  to anon, authenticated
  with check (false);

create policy "classificados_avaliacoes_no_direct_update"
  on public.classificados_avaliacoes
  for update
  to anon, authenticated
  using (false)
  with check (false);

create policy "classificados_avaliacoes_no_direct_delete"
  on public.classificados_avaliacoes
  for delete
  to anon, authenticated
  using (false);
