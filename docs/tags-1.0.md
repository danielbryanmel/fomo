# 1.0 · Auditoria das tags dos lugares (19/12/2026)

Regra: tag só com fonte pública atual (2025–2026) que confirme a característica. Sem fonte atual → fica de fora.
Os chips Bares, Baladas, Samba e Shows já saem do tipo do lugar (`venues.kind`); as tags cobrem só o que o tipo não diz.
Os 20 nomes e bairros abaixo foram conferidos no fomo-dev, e todos existem e estão ativos. Arquivo: `supabase/data/venue-tags-1.0.sql`.

## Rooftops (7) — mantidas
| Lugar | Evidência |
|---|---|
| Domi Rooftop (Baixo Augusta) | Bar em rooftop na Rua Augusta, 1246 (São Paulo Secreto) |
| Esther Rooftop (República) | Edifício Esther, vista para a Praça da República (QuintoAndar 2026, The Rooftop Guide) |
| High Line Bar (Vila Madalena) | Listas de rooftops do Foursquare |
| Rooftop Augusta (Jardins) | 3º andar da Galeria Ouro Fino, Rua Augusta, 2690 (Guia da Semana) |
| Terraço Itália (República) | 41º andar do Edifício Itália (The Rooftop Guide) |
| Tetto Rooftop Lounge (Jardins) | Topo do WZ Hotel, Av. Rebouças, 955 (BaresSP, Guia da Semana) |
| A Balsa (Santa Ifigênia) | 4º andar, vista para o Anhangabaú (The Rooftop Guide) |

## Música ao vivo (9) — 8 mantidas e 1 nova
| Lugar | Evidência |
|---|---|
| Blue Note São Paulo (Paulista) | Shows diários em 2026, segunda sala inaugurada no Conjunto Nacional |
| Bourbon Street Music Club (Moema) | Agenda de shows em 2026, incluindo os 33 anos em 12 e 13/12 |
| Casa de Francisca (Centro) + **samba** | Shows diários; rodas de samba frequentes no Porão (2026) |
| Casa Natura Musical (Pinheiros) | Agenda de shows o ano todo em 2026 |
| Mundo Pensante (Bixiga) | Shows e festas com banda em 2026 (Shotgun, Catraca Livre) |
| Bar Brahma (Centro) | Música ao vivo todos os dias (programação de junho de 2026) |
| Bar Templo (Mooca) | Samba ao vivo nos fins de semana (BaresSP) |
| Ó do Borogodó (Pinheiros) | Samba e choro ao vivo todas as noites desde 2001 |
| **Villa Country (Água Branca)** — nova | Shows sertanejos semanais em 2026, com Matheus & Kauan em 17/12 |

## Fora (sem fonte atual)
- **Augusta 472 Rock Bar:** a última fonte com música ao vivo é de 2022. Fica de fora até haver confirmação recente.
- **Tropical Butantã:** nenhuma fonte encontrada.
- **Bar Carmem e Sala Bar:** a fonte fala de DJ, e DJ não conta como música ao vivo.

Resultado: 16 lugares com tag (antes eram 15), nenhuma tag existente foi removida, e o Villa Country foi acrescentado.
No fomo-dev, o Villa Country já está atualizado. Em produção, o arquivo roda no Bloco A da 1.0.
