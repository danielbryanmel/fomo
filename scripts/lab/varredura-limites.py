# Catraca da varredura de telas (CI): falha se a acessibilidade ou a responsividade PIORAR.
# Uso: python3 scripts/lab/varredura-limites.py <varredura.json>
#  - axe sério/crítico: 0 em todas as telas;
#  - rolagem lateral: nenhuma tela;
#  - alvos < 44 px: só os da lista abaixo (cada exceção com motivo). Alvo novo pequeno = CI vermelho.
import json, sys
PERMITIDOS = {
    # catálogo do design system: demonstração do estado pressionado (escala 0,95 de um botão de 44)
    'Salvar (pressionado)': 'demo de estado no /design-system',
    # perfil antigo: selos de 37 px. O Perfil novo (PR #25) troca esses selos; sai desta lista quando o #25 entrar.
    'Hall da Fama 2026 · 1º': 'perfil antigo (#25 substitui)',
    'Tava no rolê nº1 da noite': 'perfil antigo (#25 substitui)',
}
d = json.load(open(sys.argv[1]))
falhas = []
for tela, v in d.items():
    if 'erro' in v: falhas.append(f'{tela}: não abriu ({v["erro"][:80]})'); continue
    for a in v.get('axe', []): falhas.append(f'{tela}: axe {a["id"]} ({a["n"]})')
    if v.get('rolagemLateral'): falhas.append(f'{tela}: rolagem lateral')
    for t in v.get('pequenos', []):
        if t['l'] not in PERMITIDOS: falhas.append(f'{tela}: alvo {t["w"]}x{t["h"]} "{t["l"]}"')
print(f'{len(d)} telas · {len(falhas)} problemas')
for f in falhas[:60]: print(' ✘', f)
sys.exit(1 if falhas else 0)
