import type { Highlight, Story, AppEventName, VenueNow, VenueFriendsNow, LiveVenueQuery, LiveVenuesResult, VenueTag,
  ReviewAspect,
  Venue,
  CreatePostInput,
  CrowdLevel,
  DateFilter,
  GeoBounds,
  GeoPoint,
  LiveStatus,
  MapEvent,
  MusicLevel,
  Neighborhood,
  PriceFilter,
  QueueLevel,
  VibeLevel,
  EventCategory,
  EventView,
  FeedTab,
  Page,
  PostView,
  ProfileView,
  ReviewView,
  CommentView,
  EventSubmission,
  LocalPhoto,
  NotificationView,
  ProfileSettings,
  UserProfile,
  ConversationPreview,
  GroupStatus,
  GroupView,
  Message,
  CheckinVisibility,
  CreateStoryInput,
  EventPresence,
  PersonSuggestion,
  StoryGroup,
  GroupLocation,
  ConversationInfo,
} from '@/types/domain';

/**
 * Contratos de acesso a dados. A UI depende SÓ destas interfaces.
 * Implementações: `mock/` (Fases 2–4) e `supabase/` (Fase 5).
 * Regras de visibilidade são responsabilidade da implementação (no Supabase: RLS).
 */

export type EventFilters = {
  categorySlug?: string | null;
  query?: string;
};

export type MapQuery = {
  /** Área visível do mapa — o backend só retorna eventos dentro dela (PostGIS). */
  bounds: GeoBounds;
  /** Origem para distância: localização autorizada ou centro do bairro escolhido. */
  origin: GeoPoint | null;
  categorySlug?: string | null;
  date?: DateFilter;
  maxDistanceKm?: number | null;
  price?: PriceFilter;
  query?: string;
  limit?: number;
};

export type ReportInput = {
  eventId: string;
  crowd: CrowdLevel;
  vibe: VibeLevel;
  music: MusicLevel | null;
  queue: QueueLevel;
  /** Leitura ÚNICA de localização no envio; não é armazenada, só comparada no servidor. */
  location: GeoPoint;
};

export type ReportResult = { accepted: true; xpPending: number; expiresAt: string; presenceVerified: boolean; presenceXp: number };

export interface LiveRepository {
  status(eventId: string): Promise<LiveStatus>;
  /** Valida distância, janela do evento e cooldown no servidor. Lança erro com mensagem amigável. */
  submit(input: ReportInput): Promise<ReportResult>;
}

export interface EventsRepository {
  /** Consulta por área visível + filtros. Nunca carrega todos os eventos. */
  listForMap(q: MapQuery): Promise<MapEvent[]>;
  listNeighborhoods(): Promise<Neighborhood[]>;
  listCategories(): Promise<EventCategory[]>;
  /** Apenas eventos aprovados e não encerrados. */
  listUpcoming(filters: EventFilters, cursor?: string | null): Promise<Page<EventView>>;
  getById(id: string): Promise<EventView | null>;
  listReviews(eventId: string): Promise<ReviewView[]>;
  toggleSave(eventId: string): Promise<boolean>;
  listSaved(): Promise<EventView[]>;
  /** Sugestão de rolê: entra sempre como `pending` (RLS impede outro status). */
  submit(input: EventSubmission): Promise<EventView>;
  /** Minhas sugestões (qualquer status). */
  listMine(): Promise<EventView[]>;
  /** Fila de moderação — só retorna algo para moderadores (RLS). */
  listPending(): Promise<EventView[]>;
  moderate(eventId: string, approve: boolean): Promise<void>;
  myReview(eventId: string): Promise<ReviewView | null>;
  /** Cria ou edita a minha avaliação (1 por rolê). */
  saveReview(eventId: string, rating: number, body: string | null, aspects?: ReviewAspect[]): Promise<ReviewView>;
}

export interface PostsRepository {
  feed(tab: FeedTab, cursor?: string | null): Promise<Page<PostView>>;
  getById(id: string): Promise<PostView | null>;
  listByAuthor(userId: string): Promise<PostView[]>;
  listByEvent(eventId: string): Promise<PostView[]>;
  /** Publicações com foto dos rolês destes ids (respeita quem pode ver). */
  listByEvents(eventIds: string[]): Promise<PostView[]>;
  toggleLike(postId: string): Promise<boolean>;
  toggleSave(postId: string): Promise<boolean>;
  listSaved(): Promise<PostView[]>;
  /** Envia fotos + cria o post (atômico no servidor). onProgress: 0–1. */
  create(input: CreatePostInput, onProgress?: (p: number) => void): Promise<PostView>;
  remove(postId: string): Promise<void>;
  report(postId: string, reason: string): Promise<void>;
}

export interface ProfilesRepository {
  me(): Promise<ProfileView>;
  getByUsername(username: string): Promise<ProfileView | null>;
  /** @ como está no banco, se existir (conta real, não demonstração); null se não existir. Funciona sem login. */
  canonicalUsername(username: string): Promise<string | null>;
  listReviews(userId: string): Promise<ReviewView[]>;
  /** Retorna o novo status: público → 'accepted'; privado → 'pending'; null = deixou de seguir. */
  toggleFollow(userId: string): Promise<'pending' | 'accepted' | null>;
  settings(): Promise<ProfileSettings>;
  updateSettings(patch: Partial<Omit<ProfileSettings, 'isModerator'>>): Promise<ProfileSettings>;
  /** Envia o avatar (comprimido) e devolve a URL pública. */
  uploadAvatar(photo: LocalPhoto): Promise<string>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  report(userId: string, reason: string): Promise<void>;
  /** Troca o @ (1 grátis; depois "username_change_paid"). */
  changeUsername(username: string): Promise<UserProfile>;
  search(query: string): Promise<UserProfile[]>;
  followers(userId: string): Promise<UserProfile[]>;
  following(userId: string): Promise<UserProfile[]>;
  /** Tira alguém dos MEUS seguidores. */
  removeFollower(userId: string): Promise<void>;
  /** Sugestões de amizade com o motivo ("Segue você", "2 amigos em comum"...). */
  suggestions(limit?: number): Promise<PersonSuggestion[]>;
  setDiscreetMode(on: boolean): Promise<void>;
}

export interface CheckinsRepository {
  presence(eventId: string): Promise<EventPresence>;
  /** revealMinutes > 0: ninguém vê até lá (a presença conta no número na hora). */
  checkIn(eventId: string, visibility: CheckinVisibility, revealMinutes: number): Promise<EventPresence>;
  checkOut(eventId: string): Promise<void>;
}

export interface StoriesRepository {
  tray(): Promise<StoryGroup[]>;
  create(input: CreateStoryInput, onProgress?: (p: number) => void): Promise<void>;
  view(storyId: string): Promise<void>;
  viewers(storyId: string): Promise<{ profile: UserProfile; viewedAt: string; liked: boolean }[]>;
  /** Curte/descurte. Devolve se ficou curtido. */
  like(storyId: string): Promise<boolean>;
  /** Responde no direct do autor. Devolve o id da conversa. */
  reply(storyId: string, body: string): Promise<string>;
  remove(storyId: string): Promise<void>;
  /** Memórias: todos os seus stories, inclusive os que já saíram das 24 h (só você vê). */
  archive(): Promise<Story[]>;
  /** Destaques fixados no perfil de alguém (cada story respeita a própria visibilidade). */
  highlights(userId: string): Promise<Highlight[]>;
  /** Cria (sem id) ou atualiza um destaque. Devolve o id. */
  saveHighlight(input: { id?: string; title: string; storyIds: string[]; coverId?: string }): Promise<string>;
  deleteHighlight(id: string): Promise<void>;
}

export interface MessagesRepository {
  inbox(): Promise<ConversationPreview[]>;
  /** Abre (ou reaproveita) a conversa 1:1 com alguém. */
  open(userId: string): Promise<string>;
  peer(conversationId: string): Promise<UserProfile | null>;
  list(conversationId: string): Promise<Message[]>;
  send(conversationId: string, body: string): Promise<Message>;
  markRead(conversationId: string): Promise<void>;
  subscribe(conversationId: string, onMessage: (m: Message) => void): () => void;
  info(conversationId: string): Promise<ConversationInfo | null>;
  /** Grupo no direct: só entra quem você segue ou te segue. */
  createGroup(title: string, memberIds: string[]): Promise<string>;
  addMembers(conversationId: string, memberIds: string[]): Promise<number>;
  leave(conversationId: string): Promise<void>;
}

export interface GroupsRepository {
  mine(): Promise<GroupView[]>;
  get(groupId: string): Promise<GroupView | null>;
  create(eventId: string, name: string, invitees: string[]): Promise<string>;
  respond(groupId: string, status: Exclude<GroupStatus, 'invited'>): Promise<void>;
  invite(groupId: string, invitees: string[]): Promise<number>;
  leave(groupId: string): Promise<void>;
  createPoll(groupId: string, question: string, options: string[]): Promise<void>;
  vote(pollId: string, option: number): Promise<void>;
  /** Pessoas que eu sigo e que vão ao rolê (só o que eu já poderia ver). */
  friendsGoing(eventId: string): Promise<UserProfile[]>;
  /** "Cheguei bem": avisa o grupo. Devolve quantas pessoas foram avisadas (0 = já tinha avisado). */
  arrivedHome(groupId: string): Promise<number>;
  /** Localização ao vivo do grupo (só de quem compartilhou e só enquanto não vence). */
  locations(groupId: string): Promise<GroupLocation[]>;
  /** minutes: só na primeira vez (define até quando). Depois, só atualiza a posição. */
  shareLocation(groupId: string, point: GeoPoint, accuracyM: number | null, minutes?: number): Promise<string>;
  stopSharing(groupId: string): Promise<void>;
}

export interface SocialRepository {
  listComments(postId: string): Promise<CommentView[]>;
  addComment(postId: string, body: string): Promise<CommentView>;
  deleteComment(commentId: string): Promise<void>;
  notifications(): Promise<NotificationView[]>;
  unreadCount(): Promise<number>;
  markAllRead(): Promise<void>;
  /** Tempo real: chama `onChange` quando chega notificação nova. Retorna o "unsubscribe". */
  subscribe(onChange: () => void): () => void;
  followRequests(): Promise<UserProfile[]>;
  respondFollow(followerId: string, accept: boolean): Promise<void>;
}

export interface VenuesRepository {
  inBounds(bounds: GeoBounds, origin: GeoPoint | null): Promise<Venue[]>;
  /** Mapa vivo: lugares ativos da área com estado ao vivo (servidor agrega; ao vivo e perto primeiro). */
  liveInBounds(q: LiveVenueQuery): Promise<LiveVenuesResult>;
  /** Bloco "Agora" da ficha do lugar; null se o lugar não existe ou saiu do mapa. */
  live(venueId: string): Promise<VenueNow | null>;
  /** Amigos com check-in neste lugar agora (presença de até 3 h ou até a pessoa sair). */
  friendsNow(venueId: string): Promise<VenueFriendsNow | null>;
  /** "Saí daqui": encerra a própria presença no lugar. */
  leave(venueId: string): Promise<void>;
  /** Chips da taxonomia controlada, na ordem de exibição. */
  tags(): Promise<VenueTag[]>;
  getById(id: string): Promise<Venue | null>;
  /** Rolês aprovados e não encerrados ligados a este lugar (ou a até 120 m dele). */
  upcomingEvents(venue: Venue): Promise<EventView[]>;
  /** "Tô aqui": rolê aberto agora neste lugar (abre a noite dele se não houver). Retorna o id do rolê. */
  openNight(venueId: string): Promise<string>;
  /** "Tô aqui e não tem no mapa": cria (ou reaproveita) o lugar onde a pessoa está. Retorna o id do lugar. */
  addPlace(p: NewPlace): Promise<string>;
  /** Moderação: tira o lugar do ar (ou devolve). */
  moderate(venueId: string, active: boolean): Promise<void>;
  /** Rolês (inclusive passados, até 180 dias) ligados a este lugar — base das fotos da galera. */
  recentEventIds(venue: Venue): Promise<string[]>;
  /** Quem colocou o lugar no mapa (só lugares da comunidade). */
  credit(venueId: string): Promise<{ username: string; userId: string } | null>;
  /**
   * R4 · Lugares salvos (privados). `null` = recurso ainda indisponível neste banco (migração 20261225000100 não
   * aplicada): a interface esconde o botão em vez de mostrar erro.
   */
  savedVenues(): Promise<Venue[] | null>;
  /** Salva ou tira dos salvos; devolve o estado novo (true = salvo). */
  toggleSavedVenue(venueId: string): Promise<boolean>;
}

export type NewPlace = {
  name: string; latitude: number; longitude: number; address: string | null; kind: string | null;
  neighborhood: string | null; osmRef: string | null; me: GeoPoint;
};

export type NightRankItem = { id: string; title: string; venueName: string | null; people: number | null; peak: number | null };

export type StatusCounts = { credibility: number; verifiedCheckins: number; reviews: number; posts: number; places: number; accountDays: number };
export type MyStatus = { level: number; xp: number; nextLevel: number | null; counts: StatusCounts; need: StatusCounts & { xp: number } };
export type HallEntry = { rank: number; id: string; username: string; displayName: string; avatarUrl: string | null; level: number; credibility: number; xp: number };
export type Honor = { kind: 'hall_of_fame' | 'night_top' | 'ambassador' | 'explorer'; year: number | null; rank: number | null; label: string; expiresAt: string | null };
export type InviteStats = { joined: number; active: number; goal: number };

export type Preferences = {
  categories: string[]; styles: string[]; setAt: string | null; nearby: boolean; nearbyAt: string | null;
  /** Aceite dos Termos (privado; só a própria pessoa vê). Ausente antes da migração 20261207000100. */
  termsAcceptedAt?: string | null; termsVersion?: string | null;
  /** Versão que o servidor exige e se a pessoa está em dia. Ausentes antes da migração terms_gate. */
  termsRequiredVersion?: string; termsCurrent?: boolean;
};
export type BetaWeek = Record<string, number | string>;

export type GoingInfo = { total: number; people: { id: string; username: string; displayName: string; avatarUrl: string | null }[] };
export type MyYear = { year: number; checkins: number; nights: number; places: number; posts: number; stories: number; reports: number; xp: number; level: number; hallRank: number | null; topPlace: string | null; topMonth: string | null };

export interface GrowthRepository {
  eventGoing(eventId: string): Promise<GoingInfo>;
  hallShowcase(): Promise<HallEntry[]>;
  myYear(year?: number): Promise<MyYear | null>;
  /** Resposta ao convite de um rolê: salva/remove em "Quero ir" e avisa quem chamou. */
  answerInvite(eventId: string, inviter: string | null, going: boolean): Promise<void>;
  myInviteAnswer(eventId: string): Promise<boolean | null>;
  myPreferences(): Promise<Preferences>;
  /** Aceita os Termos (com 18+) na versão que o servidor exige. */
  acceptTerms(version: string): Promise<void>;
  setPreferences(categories: string[], styles: string[]): Promise<void>;
  /** Liga com localização aproximada (o servidor arredonda a ~1 km) ou desliga e apaga. */
  setNearby(on: boolean, lat?: number, lng?: number): Promise<void>;
  /** Uma linha por semana (moderação). */
  betaMetrics(weeks?: number): Promise<BetaWeek[]>;
  /** Seu caminho até o próximo nível: números reais e o que o servidor exige. */
  myStatus(): Promise<MyStatus | null>;
  /** Hall da Fama do ano (top 10 por XP no ano, só perfis públicos com credibilidade ≥ 50). */
  hallOfFame(year?: number): Promise<HallEntry[]>;
  /** Selos públicos do perfil (respeita perfil privado). */
  honors(userId: string): Promise<Honor[]>;
  inviteStats(): Promise<InviteStats | null>;
  /** Recém-cadastrado diz quem chamou (o servidor valida: 1 vez, até 3 dias, não vale a si mesmo). */
  claimInvite(username: string): Promise<boolean>;
  /** Top 3 da noite de ontem (só contagens; número exato a partir de 3 pessoas). */
  nightRanking(): Promise<NightRankItem[]>;
  /** Ids dos rolês acontecendo agora com algum fundador presente. */
  founderSpots(): Promise<string[]>;
}

/** Instrumentação mínima: sem coordenadas nem texto livre; nunca bloqueia a tela (falha em silêncio). */
export interface AnalyticsRepository {
  log(name: AppEventName, props?: Record<string, string | number | boolean>): void;
  /** Registros de uso ligados para esta conta? (recusa = direito de oposição, LGPD art. 18 §2) */
  usageEnabled(): Promise<boolean>;
  /** Liga/desliga. Desligar apaga na hora os registros de uso já feitos. */
  setUsageEnabled(enabled: boolean): Promise<boolean>;
}

export type Repositories = {
  analytics: AnalyticsRepository;
  growth: GrowthRepository;
  events: EventsRepository;
  venues: VenuesRepository;
  live: LiveRepository;
  posts: PostsRepository;
  profiles: ProfilesRepository;
  social: SocialRepository;
  messages: MessagesRepository;
  groups: GroupsRepository;
  checkins: CheckinsRepository;
  stories: StoriesRepository;
};
