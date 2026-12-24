-- B2a · Base importada de lugares (FOMO 2.0). Aplicada primeiro só no fomo-dev.
-- Lugares de bases abertas ficam FORA de public.venues: os lugares curados não são tocados, o app atual não vê nada
-- disto (schema private, sem permissão para anon/authenticated) e a base só vira "lugar conhecido" por promoção explícita.
-- Rastreabilidade: cada lugar guarda lote, provedor, ID externo, release e datas; cada FONTE do registro (dataset,
-- ID, propriedade, licença, data) fica numa linha própria, sem misturar registros. Só licenças permissivas entram:
-- a restrição de licença recusa ODbL (OpenStreetMap) e qualquer outra.

create table private.place_import_batches (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('overture')),
  release text not null check (release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+$'),
  scope text not null check (char_length(scope) between 3 and 60),
  filter jsonb not null,
  attribution text not null check (char_length(attribution) >= 10),
  imported_at timestamptz not null default now(),
  row_count integer not null default 0 check (row_count >= 0),
  unique (provider, release, scope)
);

create table private.base_places (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references private.place_import_batches (id) on delete cascade,
  provider text not null check (provider in ('overture')),
  external_id text not null check (char_length(external_id) between 8 and 80),
  name text not null check (char_length(name) between 1 and 200),
  source_category text not null,
  fomo_kind text check (fomo_kind in ('bar', 'balada', 'pub', 'casa_de_show', 'musica_ao_vivo')),
  confidence numeric(5, 4) not null check (confidence between 0 and 1),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  address text check (char_length(address) <= 300),
  locality text check (char_length(locality) <= 120),
  postcode text check (char_length(postcode) <= 20),
  websites text[] not null default '{}',
  phones text[] not null default '{}',
  socials text[] not null default '{}',
  release text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_release text not null,
  status text not null default 'candidate'
    check (status in ('candidate', 'duplicate_curated', 'duplicate_internal', 'needs_review', 'rejected', 'promoted')),
  matched_venue_id uuid references public.venues (id) on delete set null,
  duplicate_of uuid references private.base_places (id) on delete set null,
  match_score numeric(5, 4) check (match_score between 0 and 1),
  match_reason text,
  review_flags text[] not null default '{}',
  unique (provider, external_id),
  check ((status = 'duplicate_curated') = (matched_venue_id is not null)),
  check ((status = 'duplicate_internal') = (duplicate_of is not null))
);
create index base_places_batch_idx on private.base_places (batch_id);
create index base_places_geo_idx on private.base_places (latitude, longitude) where status in ('candidate', 'needs_review');

create table private.base_place_sources (
  base_place_id uuid not null references private.base_places (id) on delete cascade,
  dataset text not null check (char_length(dataset) between 2 and 40),
  record_id text,
  property text not null default '',
  license text not null check (license in ('CDLA-Permissive-2.0', 'Apache-2.0', 'CC0-1.0')),
  source_update_time timestamptz,
  primary key (base_place_id, dataset, property)
);

alter table private.place_import_batches enable row level security;
alter table private.base_places enable row level security;
alter table private.base_place_sources enable row level security;
revoke all on private.place_import_batches, private.base_places, private.base_place_sources from public, anon, authenticated;
