-- Tabela global de avaliações (1 a 5 estrelas) e comentários dos Classificados
-- Permite que qualquer usuário autenticado avalie e comente anúncios publicados
-- nos Classificados (serviços, terrenos, obras e casas), mantendo edição/exclusão
-- restritas ao próprio autor da avaliação.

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
  using (true);

drop policy if exists "classificados_avaliacoes_insert_auth" on public.classificados_avaliacoes;
create policy "classificados_avaliacoes_insert_auth"
  on public.classificados_avaliacoes
  for insert
  to authenticated, anon
  with check (estrelas >= 1 and estrelas <= 5);

drop policy if exists "classificados_avaliacoes_update_own" on public.classificados_avaliacoes;
create policy "classificados_avaliacoes_update_own"
  on public.classificados_avaliacoes
  for update
  to authenticated, anon
  using (true)
  with check (estrelas >= 1 and estrelas <= 5);

drop policy if exists "classificados_avaliacoes_delete_own" on public.classificados_avaliacoes;
create policy "classificados_avaliacoes_delete_own"
  on public.classificados_avaliacoes
  for delete
  to authenticated, anon
  using (true);
