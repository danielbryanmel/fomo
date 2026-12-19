-- 1.0 Mapa vivo · tags extras dos lugares curados. Auditadas uma a uma em 19/12/2026 (relatório: docs/tags-1.0.md).
-- Bares/Baladas/Samba/Shows já vêm do tipo (venues.kind); aqui só o que o tipo não diz.
-- Critério: o nome ou a fonte curada já confirmam. Na dúvida, fica de fora (lista "a confirmar" no fim).
-- Idempotente: define a lista inteira de tags de cada lugar citado. Conferência: 16 linhas afetadas (7 rooftops, 9 música ao vivo).
begin;
with p(name, neighborhood, tags) as (values
  -- Rooftops (7)
  ('Domi Rooftop', 'Baixo Augusta', array['rooftops']),
  ('Esther Rooftop', 'República', array['rooftops']),
  ('High Line Bar', 'Vila Madalena', array['rooftops']),       -- fonte: lista de rooftops
  ('Rooftop Augusta', 'Jardins', array['rooftops']),
  ('Terraço Itália', 'República', array['rooftops']),
  ('Tetto Rooftop Lounge', 'Jardins', array['rooftops']),
  ('A Balsa', 'Santa Ifigênia', array['rooftops']),            -- fonte: lista de rooftops
  -- Música ao vivo (8)
  ('Blue Note São Paulo', 'Paulista', array['musica_ao_vivo']),
  ('Bourbon Street Music Club', 'Moema', array['musica_ao_vivo']),
  ('Casa de Francisca', 'Centro', array['musica_ao_vivo', 'samba']), -- fonte: casas de samba e pagode
  ('Casa Natura Musical', 'Pinheiros', array['musica_ao_vivo']),
  ('Mundo Pensante', 'Bixiga', array['musica_ao_vivo']),
  ('Bar Brahma', 'Centro', array['musica_ao_vivo']),
  ('Bar Templo', 'Mooca', array['musica_ao_vivo']),            -- fonte: bares com samba ao vivo
  ('Ó do Borogodó', 'Pinheiros', array['musica_ao_vivo']),
  ('Villa Country', 'Água Branca', array['musica_ao_vivo'])      -- fonte: agenda de shows sertanejos 2026
)
update public.venues v set tags = p.tags from p
where v.name = p.name and v.neighborhood = p.neighborhood and v.is_active;
commit;
-- Fora (sem fonte atual de música ao vivo): Augusta 472 Rock Bar (última fonte de 2022), Tropical Butantã (sem fonte),
-- Bar Carmem e Sala Bar (fonte = evento de DJ, não música ao vivo).
