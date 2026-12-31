import { supabase } from "./supabase";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  // Local-data mode (npm run dev:local): answer from sample data in the browser,
  // never from a server. Stripped from normal builds.
  if (process.env.NEXT_PUBLIC_LOCAL_DATA === "1") {
    const { localRequest } = await import("./localData");
    return localRequest(path, init) as T;
  }
  // Supabase path: attach the session JWT. Manual path: rely on the session cookie.
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const send = (bearer: string | undefined) =>
    fetch(`${API_URL}${path}`, {
      credentials: "include",
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
    });
  let res = await send(token);
  // A 401 with a Supabase session usually means the access token lapsed just
  // before (or while) the request went out — e.g. right after the tab was
  // hidden or the laptop slept, when supabase-js's auto-refresh was paused.
  // The refresh token is still valid, so refresh once and retry before telling
  // the caller the session is gone.
  if (res.status === 401 && supabase && token) {
    const { data } = await supabase.auth.refreshSession().catch(() => ({
      data: { session: null },
    }));
    const fresh = data.session?.access_token;
    if (fresh && fresh !== token) res = await send(fresh);
  }
  if (res.status === 401) {
    throw new Error("UNAUTHENTICATED");
  }
  if (!res.ok) {
    throw new Error(`${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

// Mail.Send removed — Room Scout auto-books via Calendars.ReadWrite instead of
// emailing. Requesting a scope the tenant admin hasn't consented to forces the
// Microsoft "Approval required" wall on every login. Keep this list in sync with
// backend/app/config.py `scopes`.
const SCOPES =
  "offline_access openid email profile Calendars.Read.Shared Calendars.ReadWrite User.Read";

export interface Me {
  authenticated: boolean;
  username?: string;
  email?: string;
  graphLinked?: boolean;
  profile?: UserProfile | null;
  profileComplete?: boolean;
  // Unix seconds at which the current auth token expires (Supabase JWT `exp` or
  // the pasted Graph token's `exp`). Used by the Settings session countdown.
  tokenExpiresAt?: number | null;
}

export type ThemeMode = "system" | "light" | "dark";

export type Language = "en" | "vi";

export type UserRole = "admin" | "user";

// Default lunch-break end; lunch runs 12:00 → profile.lunch_break_end.
export const DEFAULT_LUNCH_END = "13:30";
// Lunch-break end choices: 12:00-13:00 or 12:00-13:30.
export const LUNCH_END_OPTIONS = ["13:00", "13:30"];

export interface UserProfile {
  email: string;
  email_username: string;
  office: string;
  floor: string;
  building: string;
  preferred_rooms: string[];
  book_without_confirmation: boolean;
  theme: ThemeMode;
  language: Language;
  role: UserRole;
  // Lunch break end "HH:MM" — lunch is 12:00 → this time (default 13:30).
  lunch_break_end?: string;
}

export interface UserProfileOption {
  value: string;
  label: string;
  parentField?: string | null;
  parentValue?: string | null;
}

export interface UserProfileOptions {
  office: UserProfileOption[];
  floor: UserProfileOption[];
  building: UserProfileOption[];
  preferredRooms: UserProfileOption[];
}

export interface Room {
  id: string;
  name: string;
  email: string;
  building?: string;
  floor?: string;
  capacity?: number;
  capacity_size?: "small" | "medium" | "large";
  has_tv?: boolean | null; // false → "No TV" label; missing = assume it has one
  zone?: string;
  office?: string;
  thumbnail_link?: string;
  direction?: string;
}

export interface ScheduleRoom extends Room {
  // Instant days: 0 free, 1 busy, 2 your booking.
  // Scheduled days (room_availability slots still seeded at -1, i.e. beyond the
  // live Graph window): 3 free/schedule-bookable, 4 scheduled by other, 5 your scheduled.
  // 0/1/2 instant band, 3/4/5 schedule band, 6 = instant pending, 7 = schedule
  // pending, 8 = meeting I'm invited to (instant), 9 = invited meeting (schedule).
  grid: Array<Array<0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9>>;
  // The current user's meetings in this room (organizer OR invited), with explicit
  // per-event start/end ("HH:MM") so adjacent bookings stay distinct. Powers the
  // read-only "Booked by …" view, block boundaries, and date-picker dots.
  meetings?: Array<{
    date: string;
    start: string;
    end: string;
    role: "owner" | "attendee";
    bookedBy: string | null; // organizer email
    subject: string;
    attendees: string[];
    body: string;
  }>;
}

export interface ScheduleResponse {
  timezone: string;
  slotMinutes: number;
  days: string[];
  times: string[];
  rooms: ScheduleRoom[];
}

export interface BookingRequest {
  room_email: string;
  room_name?: string;
  date: string; // "2026-06-11"
  start_time: string; // "09:00"
  end_time: string; // "10:00"
  booking_type?: "instant" | "scheduled";
  method?: "manual" | "chatbot";
  subject: string;
  attendees?: string[];
  body?: string;
}

export interface UpdateBookingPayload {
  date?: string; // "2026-06-11"
  start_time?: string; // "09:00"
  end_time?: string; // "10:00"
  subject?: string;
  attendees?: string[];
  body?: string;
}

export interface BookingResult {
  ok: boolean;
  id: string;
  webLink?: string;
  subject?: string;
}

export interface Booking {
  id: string;
  room_email: string;
  room_name?: string | null;
  date: string; // "2026-06-11"
  start_time: string; // "09:00"
  end_time: string; // "10:00"
  booking_type: "instant" | "scheduled" | "scout";
  method: "manual" | "chatbot";
  subject?: string | null;
  attendees?: string[] | null;
  body?: string | null;
  // Room-usage lifecycle (backend availability._reconcile_room_usage):
  // pending -> ok -> success -> ongoing -> finished, with canceled/failed as the
  // other terminal outcomes.
  status:
    | "ok"
    | "failed"
    | "pending"
    | "canceled"
    | "success"
    | "ongoing"
    | "finished";
  web_link?: string | null;
  created_at: string;
}

export type CapacitySize = "small" | "medium" | "large";

// One row of /api/rooms/directory (meeting_room_metadata, no in_use filter) —
// the Room Wiki's source: thumbnail, location, directions text and map image.
export interface DirectoryRoom {
  name: string;
  email?: string | null;
  building?: string | null;
  floor?: string | null;
  capacity?: number | null;
  capacity_size?: CapacitySize | null;
  has_tv?: boolean | null;
  office?: string | null;
  image?: string | null; // thumbnail_link
  direction?: string | null; // English directions, one paragraph per line
  direction_vi?: string | null; // Vietnamese directions (may be missing)
  map?: string | null; // map_link — route map image
}

export interface RoomScout {
  id: string;
  email: string;
  scout_date: string; // "YYYY-MM-DD"
  duration_minutes: number;
  capacity_size?: CapacitySize | null;
  capacity_sizes?: CapacitySize[] | null;
  scout_start_time?: string | null; // "HH:MM"
  scout_end_time?: string | null; // "HH:MM"
  ignore_lunch_break?: boolean;
  require_tv?: boolean; // only scout rooms with a TV
  office?: string | null;
  status: "active" | "stopped" | "expired" | "failed" | "canceled" | "success";
  last_checked_at?: string | null;
  last_notified_at?: string | null;
  expires_at: string;
  created_at: string;
  // Set once an auto-book lands; drives the "we found a room" success screen.
  booked_room_email?: string | null;
  booked_start_time?: string | null; // "HH:MM"
  booked_end_time?: string | null; // "HH:MM"
  acknowledged_at?: string | null;
  booked_room?: {
    name?: string | null;
    email?: string | null;
    building?: string | null;
    floor?: string | null;
    zone?: string | null;
    capacity_size?: CapacitySize | null;
    has_tv?: boolean | null;
    thumbnail_link?: string | null;
    map_link?: string | null;
  } | null;
}

export interface RoomScoutPayload {
  scout_date: string; // "YYYY-MM-DD"
  duration_minutes: number;
  capacity_sizes: CapacitySize[];
  scout_start_time: string; // "HH:MM"
  scout_end_time: string; // "HH:MM"
  ignore_lunch_break?: boolean;
  require_tv?: boolean; // only scout rooms with a TV
  office?: string | null;
}

export interface ChatThread {
  id: string;
  title?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
  metadata?: Record<string, unknown>;
  feedback?: "positive" | "negative" | null;
}

export interface ChatBookingActionPayload {
  thread_id: string;
  confirmation_id: string;
  action: "accept" | "reject" | "expire";
  booking?: BookingRequest;
  book_without_confirmation?: boolean;
}

export type MinigameKind = "guess" | "recall" | "quiz";

// --- Year recap (backend/app/recap.py) -------------------------------------
/** Booking style (backend/app/recap.py pick_persona). */
export type RecapPersonaKey = "principled" | "nomad" | "habit" | "spontaneous" | "loading";

export interface RecapRoom {
  name: string;
  flag: string | null;
  count: number;
  hours: number;
  thumbnail: string | null;
  building: string | null;
  floor: string | null;
}

export interface Recap {
  year: number;
  /** First 8 characters of the user's profile id. */
  passportNo: string;
  /** Local date the account was created. */
  memberSince?: string | null;
  /** Last local date counted (today, or Dec 31). */
  through: string;
  bookings: number;
  hours: number;
  /** Longest run of consecutive weeks with at least one booking. */
  weekStreak: number;
  firstBooking: string | null;
  topRooms: RecapRoom[];
  passport: {
    visited: number;
    total: number;
    /** Distinct countries among the visited rooms. */
    countries: number;
    /** Visited first (by first visit), then the rest by name. */
    stamps: { name: string; flag: string; visited: boolean; count?: number; firstVisit?: string }[];
  };
  persona: RecapPersonaKey;
  /** Rooms released because nobody checked in, since Sep 2026. */
  unusedHolds: number;
}

// --- Ratings (backend/app/ratings.py) --------------------------------------
/** The caller's latest score for one thing, and how many submissions are left. */
export interface RatingState {
  score: number | null;
  remaining: number;
}

// --- Admin dashboard (backend/app/admin.py) --------------------------------
export type AdminLevel = "ok" | "warn" | "down";
export type AdminBookingType = "instant" | "scheduled" | "scout";

export interface AdminKpi {
  value: number | null;
  prev: number | null;
  /** One value per week in `AdminOverview.weeks`; the last week is partial. */
  series: (number | null)[];
}

export interface AdminActivityRow {
  id: string;
  createdAt: string | null;
  email: string | null;
  room: string | null;
  date: string | null;
  startTime: string | null;
  bookingType: AdminBookingType | null;
  method: "manual" | "chatbot" | null;
  status: string | null;
  error: string | null;
}

export interface AdminHealth {
  availability: { updatedAt: string | null; ageMinutes: number | null; level: AdminLevel };
  tokenPool: {
    active: number;
    expired: number;
    invalid: number;
    lastError: { error: string; at: string | null } | null;
    level: AdminLevel;
  };
  failures24h: { failed: number; total: number; rate: number | null; level: AdminLevel };
  stuckPending: { count: number; rows: AdminActivityRow[]; level: AdminLevel };
}

/** Who cancelled a booking, from user_activity.note. */
export type AdminCancelKind = "user" | "outlook" | "auto" | "unknown";
export type AdminScoutOutcome = "success" | "canceled_user" | "canceled_auto" | "active";
export type AdminChatIntent = "book" | "schedule" | "scout" | "update" | "delete" | "info" | "none";
export type AdminGranularity = "hour" | "day" | "week" | "month" | "year";
/** 0 = Monday … 6 = Sunday. */
export type AdminWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface AdminOverview {
  generatedAt: string;
  range: {
    start: string;
    end: string;
    days: number;
    prevStart: string;
    prevEnd: string;
    granularity: AdminGranularity;
    granularities: AdminGranularity[];
    /** The period reaches today, so its last bucket is still filling up. */
    lastPartial: boolean;
  };
  health: AdminHealth;
  kpis: Record<"activeUsers" | "bookings" | "successRate" | "scoutSuccess", AdminKpi>;
  /** Bucket starts for the KPI sparklines and `trend`. */
  buckets: string[];
  bookingOutcomes: {
    success: number;
    canceled: { total: number } & Record<AdminCancelKind, number>;
    /** System errors only; room declines are in `declined`. */
    failed: number;
    declined: number;
    /** Of `declined`, the ones a Room Scout booked (its retries). */
    declinedScout: number;
  };
  /** The period split by `range.granularity`; `start` is the bucket's first
   *  day (the first bucket may start before `range.start`). */
  trend: {
    start: string;
    success: Record<AdminBookingType, number>;
    canceled: Record<AdminCancelKind, number>;
    /** Cancelled by user / Outlook / auto, by booking type ("unknown" left out). */
    canceledByType: Record<AdminBookingType, number>;
    declined: number;
    newUsers: number;
    scouts: { success: number; canceledUser: number; canceledAuto: number };
  }[];
  /** Top users by bookings Outlook auto-released (no check-in) in the range. */
  hallOfShame: { email: string | null; autoCanceled: number; booked: number; rate: number | null }[];
  users: {
    total: number;
    /** Cohorts by first-booking month, last 6 months oldest first. `cells[k-1]` is
     *  month M+k (null = still in the future; `partial` = month in progress). */
    retention: {
      month: string;
      cohort: number;
      cells: ({ returned: number; rate: number | null; partial: boolean } | null)[];
      /** Mean of the finished months' rates. */
      avg: number | null;
    }[];
    /** Every cohort above pooled (weighted by size), finished months only. */
    retentionAll: {
      cohort: number;
      cells: ({ returned: number; users: number; rate: number | null } | null)[];
      avg: number | null;
    };
  };
  chatbot: {
    conversations: number;
    chatbotBookings: number;
    rate: number | null;
    intents: { intent: AdminChatIntent; count: number }[];
    feedback: { positive: number; negative: number };
    recentNegative: { at: string | null; email: string | null; content: string }[];
  };
  scouts: {
    total: number;
    outcomes: Record<AdminScoutOutcome, number>;
    successRate: number | null;
    /** Rooms that declined a scout before it got one, over scouts that found a room. */
    declinesBeforeFound: { avg: number | null; max: number; withDeclines: number; found: number };
    demandBySize: { size: string; count: number; unmet: number }[];
    /** Scouts whose [start, end) window touches each clock hour. */
    demandByHour: { hour: number; count: number }[];
  };
  recentFailures: AdminActivityRow[];
  offices: string[];
}

export interface MinigameQuestion {
  index: number;
  // guess: masked name. quiz: what's asked, the room, and the 4 options.
  hint?: string;
  kind?: "floor" | "building" | "direction";
  roomName?: string;
  // floor: "1" | "2" | "3" | "unknown"; building: "V1" | "V2"; direction: the
  // English text, with `optionsVi` the same options in Vietnamese.
  options?: string[];
  optionsVi?: string[] | null;
  image?: string | null;
  office?: string | null;
  building?: string | null;
  floor?: string | null;
  zone?: string | null;
  capacity?: number | null;
}

export interface MinigameSummary {
  score: number;
  correct: number;
  close: number;
  attempted: number;
}

export interface MinigamePlayer {
  // Admins type in the player's domain before each round; everyone else plays
  // as `domain` (their own email username).
  isAdmin: boolean;
  domain: string;
}

export interface MinigameStart {
  gameId: string;
  game: MinigameKind;
  domain: string;
  durationSeconds: number;
  totalRooms: number;
  question: MinigameQuestion | null;
}

export interface MinigameAnswerResult extends MinigameSummary {
  // "unknown": the quiz's "don't know" option, worth a consolation point.
  result?: "correct" | "close" | "wrong" | "skipped" | "duplicate" | "unknown";
  points?: number;
  roomName?: string;
  correctIndex?: number;
  found?: number;
  totalRooms?: number;
  // recall: rooms the player never named, revealed at the end.
  missed?: string[];
  finished: boolean;
  timeUp?: boolean;
  question?: MinigameQuestion | null;
}

export interface MinigameLeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  correct: number;
  close: number;
  isMe: boolean;
}

export interface MinigameLeaderboard {
  entries: MinigameLeaderboardEntry[];
  me: MinigameLeaderboardEntry | null;
}

// Profile options (offices/floors/buildings/rooms) are effectively static for a
// session, so cache the in-flight/resolved promise and reuse it across Settings
// remounts and the page-level prefetch instead of re-hitting the endpoint.
let profileOptionsCache: Promise<UserProfileOptions> | null = null;

export const api = {
  // Supabase path (only when configured): OAuth via Azure (Microsoft) provider.
  signIn: () =>
    supabase?.auth.signInWithOAuth({
      provider: "azure",
      options: { scopes: SCOPES, redirectTo: window.location.origin },
    }),
  signOut: () => supabase?.auth.signOut(),
  // Persist the latest Microsoft refresh/access tokens after OAuth.
  link: (provider_refresh_token: string, provider_access_token?: string | null) =>
    req<{ ok: boolean }>("/api/auth/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider_refresh_token, provider_access_token }),
    }),
  // Manual path: paste a Graph access token (no admin / no Supabase needed).
  setToken: (access_token: string) =>
    req<{ ok: boolean; username?: string }>("/api/auth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token }),
    }),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  me: () => req<Me>("/api/auth/me"),
  userProfileOptions: (force?: boolean) => {
    if (force) profileOptionsCache = null;
    if (!profileOptionsCache) {
      profileOptionsCache = req<UserProfileOptions>(
        "/api/users/profile-options"
      ).catch((e) => {
        // Don't cache failures so the next caller can retry.
        profileOptionsCache = null;
        throw e;
      });
    }
    return profileOptionsCache;
  },
  updateUserProfile: (
    payload: Pick<UserProfile, "office" | "floor" | "building" | "preferred_rooms"> & {
      book_without_confirmation?: boolean;
      theme?: ThemeMode;
      language?: Language;
      lunch_break_end?: string;
    }
  ) =>
    req<{ ok: boolean; profile: UserProfile | null; profileComplete: boolean }>(
      "/api/users/me/profile",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),
  touchUserActivity: () =>
    req<{ ok: boolean }>("/api/users/me/activity", { method: "POST" }),
  rooms: () => req<Room[]>("/api/rooms"),
  minigamePlayer: () => req<MinigamePlayer>("/api/minigame/player"),
  minigameStart: (game: MinigameKind, domain?: string) =>
    req<MinigameStart>("/api/minigame/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ game, domain }),
    }),
  minigameAnswer: (gameId: string, answer: string) =>
    req<MinigameAnswerResult>("/api/minigame/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId, answer }),
    }),
  minigameFinish: (gameId: string) =>
    req<MinigameAnswerResult>("/api/minigame/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId }),
    }),
  minigameLeaderboard: (game: MinigameKind, attempt?: string | null) =>
    req<MinigameLeaderboard>(
      `/api/minigame/leaderboard?game=${game}${attempt ? `&attempt=${attempt}` : ""}`,
    ),
  // The caller's own 2026 recap.
  recap2026: () => req<Recap>("/api/recap/2026"),
  rating: (source: string, ref: string) =>
    req<RatingState>(`/api/ratings?source=${encodeURIComponent(source)}&ref=${encodeURIComponent(ref)}`),
  submitRating: (source: string, ref: string, score: number) =>
    req<RatingState>("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, ref, score }),
    }),
  // Admin dashboard (/admin). 403 for anyone whose profile role isn't "admin".
  adminMe: () => req<{ isAdmin: boolean }>("/api/admin/me"),
  adminOverview: (q: { from: string; to: string; gran: AdminGranularity; office?: string | null }) =>
    req<AdminOverview>(
      `/api/admin/overview?from=${q.from}&to=${q.to}&gran=${q.gran}${q.office ? `&office=${encodeURIComponent(q.office)}` : ""}`,
    ),
  // Cached availability served from Supabase. The backend refreshes it on demand
  // with the current user's delegated Graph token when rows are older than 5 min.
  // Same shape as schedule() — preferred for the browse grid.
  availability: (days: number, emails?: string, force?: boolean) =>
    req<ScheduleResponse>(
      `/api/availability?days=${days}&full_day=true${emails ? `&emails=${encodeURIComponent(emails)}` : ""}${force ? "&sync=force" : ""}`
    ),
  // Live Graph query (kept as a fallback; needs a valid Graph token).
  schedule: (days: number, emails?: string) =>
    req<ScheduleResponse>(
      `/api/schedule?days=${days}${emails ? `&emails=${encodeURIComponent(emails)}` : ""}`
    ),
  // Caller's own booking history. The owner id is derived server-side from the
  // auth token, so this only ever returns the current user's rows.
  // Newest first, a chunk at a time (the API returns at most 200 rows). `meta=0`
  // skips the room metadata only the Mini App uses.
  myBookings: (limit = 200, offset = 0) =>
    req<{ bookings: Booking[]; has_more?: boolean }>(
      `/api/bookings?sort=date&order=desc&meta=0&limit=${limit}&offset=${offset}`,
    ),
  book: (payload: BookingRequest) =>
    req<BookingResult>("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  // Edit a booking. Instant bookings update the real calendar event via Graph;
  // scheduled (pending) bookings only update the stored request.
  updateBooking: (id: string, payload: UpdateBookingPayload) =>
    req<{ ok: boolean; booking: Booking }>(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  // Cancel a booking. Instant bookings are cancelled on the calendar; the
  // history row is kept with its status flipped to "canceled".
  cancelBooking: (id: string) =>
    req<{ ok: boolean }>(`/api/bookings/${id}`, { method: "DELETE" }),
  roomsDirectory: () => req<{ rooms: DirectoryRoom[] }>("/api/rooms/directory"),
  roomScouts: () =>
    req<{ scouts: RoomScout[]; can_send_mail: boolean }>("/api/room-scouts"),
  createRoomScout: (payload: RoomScoutPayload) =>
    req<{ ok: boolean; scout: RoomScout }>("/api/room-scouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateRoomScout: (id: string, payload: RoomScoutPayload) =>
    req<{ ok: boolean; scout: RoomScout }>(`/api/room-scouts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  stopRoomScout: (id: string, outcome: "canceled" | "success" = "canceled") =>
    req<{ ok: boolean; status: string; booking: "booked" | "canceled" | "cancel_failed" | null }>(
      `/api/room-scouts/${id}?outcome=${outcome}`,
      { method: "DELETE" },
    ),
  acknowledgeRoomScout: (id: string) =>
    req<{ ok: boolean }>(`/api/room-scouts/${id}/acknowledge`, { method: "POST" }),
  acknowledgeAllRoomScouts: () =>
    req<{ ok: boolean }>(`/api/room-scouts/acknowledge-all`, { method: "POST" }),
  processRoomScouts: () =>
    req<{ ok: boolean; checked: number; notified: number; matches: number; errors: number }>(
      "/api/room-scouts/process",
      { method: "POST" }
    ),
  chatThreads: () => req<{ threads: ChatThread[] }>("/api/chat/threads"),
  renameChatThread: (threadId: string, title: string) =>
    req<{ thread: ChatThread }>(`/api/chat/threads/${threadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  deleteChatThread: (threadId: string) =>
    req<{ ok: boolean }>(`/api/chat/threads/${threadId}`, { method: "DELETE" }),
  chatMessages: (threadId: string) =>
    req<{ messages: ChatMessage[] }>(`/api/chat/threads/${threadId}/messages`),
  sendChatMessage: (payload: { thread_id?: string | null; content: string }) =>
    req<{ thread: ChatThread; messages: ChatMessage[] }>("/api/chat/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  setChatMessageFeedback: (
    messageId: string,
    feedback: "positive" | "negative" | null
  ) =>
    req<{ message: ChatMessage }>(`/api/chat/messages/${messageId}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback }),
    }),
  chatBookingAction: (payload: ChatBookingActionPayload) =>
    req<{ ok: boolean; message: ChatMessage }>("/api/chat/bookings/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
