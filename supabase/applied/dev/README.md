# Aplicações no fomo-dev (wxgedfotamcfqvewbfxh) — 16/12/2026

Ambiente de desenvolvimento. **Nada aqui foi aplicado em produção.**

| Ordem | Migração | Versão no fomo-dev | Esperado | Mudou | Veredito |
|---|---|---|---|---|---|
| 1 | 20261207000100_terms_and_account_deletion | 20261216041855 | 8 | 8 | ok |
| 2 | 20261207000200_sync_with_production | 20261216041936 | 8 (já presentes) | 0 | ok (sem efeito, como previsto: só registra o que produção já tem) |
| 3 | 20261216000100_terms_gate | 20261216042121 | 41 | 41 | ok |
| 4 | 20261217000100_venue_night_privacy (17/12) | 20261217034719 | 4 | 4 | ok — estado final 772 objetos `919cc454…` = repositório |

- `*.expected.json`: `node scripts/schema-diff.mjs --expect <arquivo>` (simulado no PGlite).
- `*.result.json`: diferença entre os retratos antes/depois guardados no próprio fomo-dev (`ops.schema_snapshots`:
  00-antes-m2, 01-depois-m2, 02-depois-m3, 03-depois-gate). Em terms_gate só os códigos "depois".
- SQL gravado no histórico do fomo-dev = arquivo byte a byte (md5 conferido).
- Estado final: 774 objetos, impressão digital `13926ad07672992b4745f07ead977f6a` = repositório (PGlite).
- Base de 15/12 (igual a produção, 748 objetos, `37e20eec…`) foi carregada sem registro em schema_migrations.
