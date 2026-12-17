// SÓ no fomo-dev. Recebe, ao fim de cada build de Preview na Vercel, o resultado da conferência do pacote
// publicado (scripts/build-web.mjs + verify-bundle.mjs) e grava nos logs da função (lidos por query_logs).
// Não grava em tabela, não lê nada, não devolve dados. Campos validados e limitados.
const HEX = /^[0-9a-f]{40}$/;
const HOST = /^[a-z0-9-]+-fomo-7d70\.vercel\.app$/;

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  if (Deno.env.get('SUPABASE_URL')?.includes('eecdustglctcjirfbsrr')) return new Response('off', { status: 404 }); // nunca em produção
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return new Response('invalid', { status: 400 });
  }
  const s = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : null);
  const bundle = (b.bundle ?? {}) as Record<string, unknown>;
  const report = {
    tipo: 'build_beacon',
    commit: HEX.test(String(b.commit)) ? String(b.commit) : null,
    vercelEnv: ['preview', 'development'].includes(String(b.vercelEnv)) ? String(b.vercelEnv) : null,
    branch: s(b.branch),
    deploymentUrl: HOST.test(String(b.deploymentUrl)) ? String(b.deploymentUrl) : null,
    branchUrl: HOST.test(String(b.branchUrl)) ? String(b.branchUrl) : null,
    deploymentId: s(b.deploymentId, 64),
    bundle: {
      arquivos: Number(bundle.arquivos) || 0,
      urlsSupabase: Array.isArray(bundle.urlsSupabase) ? bundle.urlsSupabase.slice(0, 5).map((x) => s(x, 60)) : [],
      chavesPublicaveis: Array.isArray(bundle.chavesPublicaveis) ? bundle.chavesPublicaveis.slice(0, 5).map((x) => s(x, 24)) : [],
      urlProducao: Number(bundle.urlProducao) || 0,
      urlDev: Number(bundle.urlDev) || 0,
      segredos: Number(bundle.segredos) || 0,
      ok: bundle.ok === true,
    },
    origemIp: req.headers.get('x-forwarded-for')?.split(',')[0] ?? null,
    userAgent: s(req.headers.get('user-agent'), 80),
  };
  console.log(JSON.stringify(report));
  return new Response(JSON.stringify({ recebido: true }), { status: 202, headers: { 'content-type': 'application/json' } });
});
