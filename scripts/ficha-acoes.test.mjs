// node --test scripts/ficha-acoes.test.mjs
// Ficha do lugar: salvar e compartilhar no topo (antes só existiam no cartão do mapa).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const venue = read('src/app/venue/[id].tsx');
const actions = read('src/features/venues/VenueHeaderActions.tsx');

test('a ficha tem salvar e compartilhar no topo', () => {
  assert.match(venue, /headerRight: \(\) => <VenueHeaderActions venue=\{v\} \/>/);
  assert.match(actions, /label=\{isSaved \? 'Tirar dos salvos' : 'Salvar lugar'\}/);
  assert.match(actions, /label="Compartilhar lugar"/);
});

test('salvar é o mesmo do cartão (um estado só) e some se a migração não estiver aplicada', () => {
  assert.match(actions, /toggleSaved\(venue\)/);
  assert.match(actions, /saved\.available \?/);
});

test('compartilhar: link público da ficha; sem compartilhamento nativo, copia o link e avisa', () => {
  assert.match(actions, /shareOrCopy\(venueShareText\(venue\.name\), publicUrl\(`\/venue\/\$\{venue\.id\}`\)\)/);
  const ext = read('src/lib/external.ts');
  assert.match(ext, /export async function shareOrCopy/);
  assert.match(ext, /navigator\.clipboard\.writeText/);
  assert.match(actions, /'Link copiado\.'/);
  assert.match(actions, /'Não deu para compartilhar daqui\.'/);
});

test('depois do relato: "Chamar a galera" compartilha o rolê com o que a pessoa contou (sem marcar ninguém)', () => {
  const report = read('src/app/report/[id].tsx');
  assert.match(report, /label="Chamar a galera"/);
  assert.match(report, /inviteFriends\(place, crowd, e\.id\)/);
  const inv = read('src/features/share/inviteFromReport.ts');
  assert.match(inv, /`Tô no \$\{place\}: \$\{CROWD_LABEL\[crowd\]\.toLowerCase\(\)\} agora\. Bora\?`/);
  assert.match(inv, /publicUrl\(`\/event\/\$\{eventId\}`\)/);
});

test('eventos de compartilhar só depois de compartilhar de fato, e na lista da migração RC', () => {
  assert.match(actions, /if \(r !== 'failed'\) repositories\.analytics\.log\('venue_shared', \{ venue_id: venue\.id \}\)/);
  assert.match(read('src/features/share/inviteFromReport.ts'), /if \(r !== 'failed'\) repositories\.analytics\.log\('invite_shared', \{ event_id: eventId \}\)/);
  const mig = read('supabase/migrations/20261227000100_app_events_share.sql');
  assert.match(mig, /'venue_shared', 'invite_shared', 'base_place_opened'\) then/);
});
