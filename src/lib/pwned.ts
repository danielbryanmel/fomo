/**
 * Senha vazada? Consulta a base pública do Have I Been Pwned por k-anonimato:
 * só os 5 primeiros caracteres do hash SHA-1 saem do aparelho, nunca a senha.
 * (Equivale à proteção do Supabase, que só existe no plano pago.) Sem internet ou se a
 * consulta falhar, não bloqueia o cadastro.
 */
import * as Crypto from 'expo-crypto';

export async function isPwnedPassword(password: string): Promise<boolean> {
  try {
    const hash = (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, password)).toUpperCase();
    const prefix = hash.slice(0, 5), suffix = hash.slice(5);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { 'Add-Padding': 'true' }, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const body = await res.text();
    return body.split('\n').some((line) => {
      const [suf, count] = line.trim().split(':');
      return suf === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}
