# B1 · Medição real da cidade de São Paulo (23/12/2026)

Workflow `.github/workflows/medir-lugares.yml` (runs 51468594630 e 51469723239, ambos verdes no fim).
Só leitura de dados públicos. Nada foi importado ou salvo em banco.

## Método

- **Overture** release `2026-12-16.0`, tema places, lido com DuckDB direto do S3 público.
- **Polígono do município**: Overture divisions, `locality` `7c96524b-ce3a-47dd-9fa4-8490a8d688fa`, 1.524,2 km²
  (IBGE: ~1.521 km²). O tema divisions tem dados sob ODbL: o polígono serve só para filtrar e não é salvo.
- **Conferência externa**: no retângulo Centro e Pinheiros usado pelo Open Places, a medição bate exatamente
  com a deles para o mesmo release: 2.149 bares, 8.650 restaurantes, 90.726 lugares (confiança ≥ 0,6).
- **OpenStreetMap**: só contagens pelo Overpass (`out count`), área administrativa nível 8 com wikidata Q174.

## Overture: município inteiro

Total de lugares de qualquer tipo: 516.733 (299.564 com confiança ≥ 0,6).

| Categoria FOMO | Todos | Confiança ≥ 0,6 | Confiança ≥ 0,8 |
| --- | ---: | ---: | ---: |
| Bares | 11.545 | 7.608 | 4.335 |
| Música ao vivo (`music_venue`) | 1.845 | 1.026 | 487 |
| Baladas | 738 | 369 | 180 |
| Shows | 132 | 99 | 64 |
| **Noite (total)** | **14.260** | **9.102** | **5.066** |
| Restaurantes (fora desta fase) | 34.613 | 23.684 | 14.649 |

Por categoria do Overture (confiança ≥ 0,6): bar 7.011 · music_venue 1.026 · lounge 295 · dance_club 285 · brewery 190 ·
alcoholic_beverage_venue 112 · nightlife_venue 84 · performing_arts_venue 64 · comedy_club 35.

**Candidatos ao piloto** (noite, confiança ≥ 0,6): 9.102 na cidade, 3.639 no centro expandido
(longitude −46,75 a −46,60, latitude −23,62 a −23,52).

### Fontes e licenças por registro (noite, confiança ≥ 0,6)

O schema do release traz a licença em cada fonte do registro (`sources[].license`).

| Fonte | Licença | Registros |
| --- | --- | ---: |
| Overture (registro conflado) | CDLA-Permissive-2.0 | 9.102 |
| Meta | CDLA-Permissive-2.0 | 7.742 |
| Foursquare | Apache-2.0 | 1.291 |
| Microsoft | CDLA-Permissive-2.0 | 68 |
| Uberall | CDLA-Permissive-2.0 | 1 |

Nenhum registro de noite tem fonte OpenStreetMap ou ODbL. Um registro pode ter mais de uma fonte.

### Preenchimento (noite, confiança ≥ 0,6)

| Campo | Preenchido |
| --- | ---: |
| Endereço | 100% |
| Redes sociais | 88,7% |
| Telefone | 79,3% |
| Site | 28,6% |
| Marca | 4,9% |
| Horário de funcionamento | não existe no tema |
| Fotos | não existem no tema |
| `operating_status` | vazio em quase todos (1 "open" em 14.260): não serve para filtrar fechados |

## OpenStreetMap: município inteiro (só contagem)

| Filtro | Total |
| --- | ---: |
| amenity=bar | 461 |
| amenity=pub | 583 |
| amenity=nightclub | 70 |
| amenity=music_venue | 1 |
| amenity=biergarten | 2 |
| bar, pub ou nightclub com `opening_hours` | 119 |
| bar, pub ou nightclub com "samba" no nome | 1 |
| bar, pub ou nightclub com `live_music=yes` | 3 |
| amenity=restaurant (referência) | 2.506 |

## Leitura

- O Overture tem cerca de 8 vezes mais lugares de noite que o OpenStreetMap na cidade (9.102 com confiança ≥ 0,6
  contra ~1.117 bar/pub/nightclub/music_venue/biergarten). Isso confirma a decisão de importar do Overture.
- Rooftop e samba não existem como categoria em nenhuma das duas bases: continuam por curadoria.
- `music_venue` (1.026) mistura casas de show e bares com palco; precisa de revisão antes de virar "música ao vivo".
- Como não há status confiável de funcionamento, o piloto precisa de outro sinal para "fechou":
  registro que some do release seguinte, ou a galera marcando.
- O piloto proposto (centro expandido, 3.639) é 53 vezes os 69 lugares de hoje.
