-- 1.0 Mapa vivo · tags extras dos lugares curados (PROPOSTA — revisão do dono antes de produção).
-- Bares/Baladas/Samba/Shows já vêm do tipo (venues.kind); aqui só o que o tipo não diz.
-- Critério: o nome ou a fonte curada já confirmam. Na dúvida, fica de fora (lista "a confirmar" no fim).
-- Idempotente: define a lista inteira de tags de cada lugar citado. Conferência: 15 linhas afetadas (7 rooftops, 8 música ao vivo).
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
  ('Ó do Borogodó', 'Pinheiros', array['musica_ao_vivo'])
)
update public.venues v set tags = p.tags from p
where v.name = p.name and v.neighborhood = p.neighborhood and v.is_active;
commit;
-- A confirmar pelo dono (não incluídos): Augusta 472 Rock Bar (bandas ao vivo?), Villa Country (shows ao vivo?),
-- Tropical Butantã (samba ao vivo?), Bar Carmem e Sala Bar (fonte = evento de DJ, não música ao vivo).
