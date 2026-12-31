// Sample data for `npm run dev:local`. Answers the same paths as the backend so
// the whole app runs without a server, Supabase or a Microsoft login. Edits are
// kept in localStorage; clear the STORE_KEY entry to get the seed back.
import type {
  Booking,
  BookingRequest,
  CapacitySize,
  ChatMessage,
  ChatThread,
  DirectoryRoom,
  Room,
  RoomScout,
  ScheduleResponse,
  ScheduleRoom,
  UserProfile,
} from "./api";

const STORE_KEY = "vng-local-data-v3";
const EMAIL = "cuongdm4@vng.com.vn";
const SLOT_MINUTES = 30;
// Days past this offset aren't open for instant booking yet.
const INSTANT_DAYS = 15;

// Start the clock at the sample data's "today" (it still ticks), so the seeded
// week always looks the same. This module loads with the first API call, after
// hydration, so the server and the first client render still agree on the date.
if (typeof window !== "undefined") {
  const RealDate = Date;
  const offset = RealDate.parse("2026-12-23T08:30:00+07:00") - RealDate.now();
  window.Date = class extends RealDate {
    constructor(...args: any[]) {
      // @ts-expect-error forwarding Date's overloads
      super(...(args.length ? args : [RealDate.now() + offset]));
    }
    static now() {
      return RealDate.now() + offset;
    }
  } as DateConstructor;
}

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};
const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const roomEmail = (office: string, name: string) =>
  `${office}.${name.toLowerCase().replace(/\s+/g, "")}@vng.com.vn`;
const newId = () => `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// --- Rooms -------------------------------------------------------------------
const CAPACITY: Record<CapacitySize, number> = { small: 4, medium: 6, large: 12 };

function makeRooms(
  office: string,
  size: CapacitySize,
  names: string,
  building?: string,
  floor?: string,
): Room[] {
  return names.split(", ").map((name) => ({
    id: roomEmail(office, name),
    name,
    email: roomEmail(office, name),
    office,
    building,
    floor,
    capacity: CAPACITY[size],
    capacity_size: size,
    has_tv: true,
  }));
}

const ROOMS: Room[] = [
  ...makeRooms("campus", "large", "Jakarta, Beijing, Yangoon, Lyon, Nottingham", "V1", "F1"),
  ...makeRooms("campus", "large", "San Francisco, Seattle", "V1", "F2"),
  ...makeRooms("campus", "large", "Tokyo, Las Vegas, Shenzhen", "V1", "F3"),
  ...makeRooms("campus", "medium", "Cornell, Helsinki, Nairobi, Silicon Valley, Singapore, Sydney, Tel Aviv, Yale", "V1", "F1"),
  ...makeRooms("campus", "medium", "Oslo, Seoul, Shanghai, Taipei", "V1", "F3"),
  ...makeRooms("campus", "medium", "Athens, Barcelona, Dubai, Madrid, Manchester, Paris, Rome, Venice, Zurich", "V2", "F3"),
  ...makeRooms("campus", "small", "Sao Paulo", "V1", "F1"),
  ...makeRooms("campus", "small", "Amsterdam, Berlin", "V2", "F3"),
  ...makeRooms("sala", "large", "Broadway, Columbus Circle, Times Square, Wall Street"),
  ...makeRooms("tnr", "medium", "Atlanta, Bali, Cairo, Dubai, Everest, Fansipan, Geneva, Incheon, Kentucky, New York"),
];

const findRoom = (email: string) =>
  ROOMS.find((r) => r.email === email.toLowerCase());

// --- Other people's bookings ---------------------------------------------------
const MAIN_DAY = "2026-12-28";
const MAIN_DAY_BUSY: Record<string, [string, string][]> = {
  Jakarta: [["11:00", "12:00"], ["15:00", "17:00"]],
  "San Francisco": [["09:00", "12:00"], ["14:00", "17:00"]],
  Seattle: [["10:00", "12:00"], ["14:00", "16:00"]],
  Cornell: [["10:00", "12:00"], ["14:00", "17:00"]],
  Helsinki: [["10:00", "12:00"], ["13:00", "16:00"]],
  Nairobi: [["10:00", "12:00"], ["15:00", "17:00"]],
  "Silicon Valley": [["10:00", "12:00"], ["14:00", "18:00"]],
  Singapore: [["10:00", "12:00"], ["13:00", "15:30"]],
  Sydney: [["09:30", "11:30"], ["14:00", "16:00"]],
};

/** Busy ranges for a room and day: fixed on MAIN_DAY, otherwise derived from the
 *  room and date so they never change between loads. */
function othersBusy(room: Room, date: string): [number, number][] {
  const fixed = date === MAIN_DAY && room.office === "campus" && MAIN_DAY_BUSY[room.name];
  if (fixed) return fixed.map(([a, b]) => [minutes(a), minutes(b)]);
  const weekday = new Date(`${date}T00:00:00`).getDay();
  if (weekday === 0 || weekday === 6) return [];
  let hash = 7;
  for (const c of room.email + date) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const morning = 540 + ((hash >>> 4) % 4) * 30;
  const afternoon = 810 + ((hash >>> 9) % 5) * 30;
  return [
    [morning, morning + 60 + ((hash >>> 13) % 3) * 30],
    [afternoon, afternoon + 60 + ((hash >>> 17) % 4) * 30],
  ];
}

// --- Store ---------------------------------------------------------------------
interface Store {
  signedIn: boolean;
  profile: UserProfile;
  bookings: Booking[];
  scouts: RoomScout[];
  threads: ChatThread[];
  messages: Record<string, ChatMessage[]>;
}

function booking(
  id: string,
  room: string,
  date: string,
  start: string,
  end: string,
  subject: string,
  createdAt: string,
  extra: Partial<Booking> = {},
): Booking {
  return {
    id,
    room_email: roomEmail("campus", room),
    room_name: room,
    date,
    start_time: start,
    end_time: end,
    booking_type: "instant",
    method: "chatbot",
    subject,
    attendees: [],
    body: "",
    status: "success",
    created_at: createdAt,
    ...extra,
  };
}

// One chat per need, titled the way the backend titles them
// ("<intent> | <date> | <time>", see _compose_thread_title in chat.py).
const CHATS: { title: string; at: string; ask: string; reply: string }[] = [
  {
    title: "Đặt phòng | 28/12 | 09:00",
    at: "2026-12-22T16:40:00+07:00",
    ask: "Đặt giúp mình phòng Jakarta sáng thứ 2 tuần sau, từ 9h đến 11h",
    reply:
      "Đã đặt phòng **Jakarta** cho bạn.\n\n- Thời gian: 09:00–11:00, thứ 2 ngày 28/12\n- Vị trí: V1, tầng 1\n- Sức chứa: phòng lớn (9+ người)",
  },
  {
    title: "Săn phòng | 29/12 | 14:00",
    at: "2026-12-22T11:15:00+07:00",
    ask: "Chiều 29/12 hết phòng lớn rồi, săn giúp mình 1 tiếng trong khoảng 14h đến 18h nhé",
    reply:
      "Đã bật Săn phòng cho chiều 29/12 và giữ được phòng **Seattle** lúc 17:00–18:00. Bạn xem lại ở [Săn phòng](/room-scout) nhé.",
  },
  {
    title: "Đặt hẹn giờ | 07/01 | 10:00",
    at: "2026-12-21T15:49:00+07:00",
    ask: "Đặt trước phòng Helsinki 10h đến 11h ngày 7/1 giúp mình",
    reply:
      "Ngày 07/01 chưa mở lịch đặt. Mình đã hẹn giờ và sẽ tự đặt phòng **Helsinki** 10:00–11:00 ngay khi lịch mở.",
  },
  {
    title: "Đổi lịch | 30/12 | 12:00",
    at: "2026-12-18T17:55:00+07:00",
    ask: "Dời buổi họp ở phòng Cornell ngày 30/12 sang 12h trưa giúp mình",
    reply: "Đã đổi lịch phòng **Cornell** ngày 30/12 sang 12:00–13:00.",
  },
  {
    title: "Huỷ lịch | 24/12 | 16:00",
    at: "2026-12-18T15:49:00+07:00",
    ask: "Huỷ phòng Singapore 16h ngày 24/12 giúp mình, team không họp nữa",
    reply: "Đã huỷ phòng **Singapore** 16:00–17:00 ngày 24/12.",
  },
];

// Fills the booking history up to 20 rows, mostly past meetings.
const OTHER_BOOKINGS: [
  room: string,
  date: string,
  start: string,
  end: string,
  subject: string,
  extra?: Partial<Booking>,
][] = [
  ["Yale", "2026-12-23", "08:00", "09:00", "Daily standup", { status: "ongoing" }],
  ["Tokyo", "2026-12-25", "08:00", "09:00", "Chốt kế hoạch quý 1", { status: "ok", created_at: "2026-12-22T09:00:00+07:00" }],
  ["Sydney", "2026-12-31", "08:00", "09:00", "Tổng kết cuối năm", { status: "success", created_at: "2026-12-22T09:05:00+07:00" }],
  ["Jakarta", "2026-12-22", "14:00", "15:30", "Sprint planning"],
  ["Nairobi", "2026-12-22", "09:00", "10:00", "Phỏng vấn ứng viên", { method: "chatbot" }],
  ["San Francisco", "2026-12-21", "10:00", "11:30", "Demo sản phẩm với đối tác thanh toán", { booking_type: "scout" }],
  ["Berlin", "2026-12-18", "15:00", "15:30", "1:1 với quản lý"],
  ["Las Vegas", "2026-12-17", "13:30", "15:00", "Workshop thiết kế", { booking_type: "scheduled" }],
  ["Silicon Valley", "2026-12-16", "09:30", "10:30", "Đồng bộ dự án"],
  ["Beijing", "2026-12-15", "16:00", "17:00", "Họp với khách hàng", { status: "failed", booking_type: "scheduled" }],
  ["Helsinki", "2026-12-14", "09:00", "10:00", "Họp team đầu tuần"],
  ["Lyon", "2026-12-11", "14:00", "16:00", "Retro sprint", { method: "chatbot" }],
  ["Tel Aviv", "2026-12-10", "11:00", "12:00", "Review ngân sách", { status: "canceled" }],
  ["Shenzhen", "2026-12-08", "10:00", "11:00", "Đào tạo nội bộ", { booking_type: "scout" }],
  ["Amsterdam", "2026-12-07", "15:00", "16:00", "Phỏng vấn ứng viên"],
];

function seed(): Store {
  const threads = CHATS.map((c, i) => ({
    id: `local-chat-${i + 1}`,
    title: c.title,
    created_at: c.at,
    updated_at: c.at,
  }));
  const seattle = findRoom(roomEmail("campus", "Seattle"))!;
  return {
    signedIn: true,
    profile: {
      email: EMAIL,
      email_username: EMAIL.split("@")[0],
      office: "campus",
      floor: "F1",
      building: "V1",
      preferred_rooms: [roomEmail("campus", "San Francisco"), seattle.email],
      book_without_confirmation: false,
      theme: "light",
      language: "vi",
      role: "user",
      lunch_break_end: "13:30",
    },
    bookings: [
      booking("local-b1", "Jakarta", MAIN_DAY, "09:00", "11:00", "Họp team đầu tuần", CHATS[0].at),
      booking("local-b2", "Seattle", "2026-12-29", "17:00", "18:00", "Họp dự án", CHATS[1].at, { booking_type: "scout" }),
      booking("local-b3", "Helsinki", "2027-01-07", "10:00", "11:00", "Kick-off đầu năm", CHATS[2].at, { booking_type: "scheduled", status: "pending" }),
      booking("local-b4", "Cornell", "2026-12-30", "12:00", "13:00", "Review thiết kế", CHATS[3].at),
      booking("local-b5", "Singapore", "2026-12-24", "16:00", "17:00", "Họp nhóm", CHATS[4].at, { status: "canceled" }),
      ...OTHER_BOOKINGS.map(([room, date, start, end, subject, extra], i) =>
        booking(`local-b${i + 6}`, room, date, start, end, subject, `${date}T07:30:00+07:00`, {
          method: "manual",
          status: "finished",
          ...extra,
        }),
      ),
    ],
    scouts: [
      {
        id: "local-s1",
        email: EMAIL,
        scout_date: "2026-12-29",
        duration_minutes: 60,
        capacity_size: "large",
        capacity_sizes: ["large"],
        scout_start_time: "14:00",
        scout_end_time: "18:00",
        office: "campus",
        status: "success",
        expires_at: "2026-12-29T18:00:00+07:00",
        created_at: CHATS[1].at,
        booked_room_email: seattle.email,
        booked_start_time: "17:00",
        booked_end_time: "18:00",
        acknowledged_at: CHATS[1].at,
        booked_room: { ...seattle },
      },
    ],
    threads,
    messages: Object.fromEntries(
      CHATS.map((c, i) => [
        threads[i].id,
        [
          { id: `local-m${i}-1`, role: "user", content: c.ask, created_at: c.at },
          { id: `local-m${i}-2`, role: "assistant", content: c.reply, created_at: c.at },
        ] satisfies ChatMessage[],
      ]),
    ),
  };
}

let store: Store | null = null;

function load(): Store {
  if (store) return store;
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) store = JSON.parse(saved) as Store;
  } catch {
    /* unreadable: start from the seed */
  }
  return (store ??= seed());
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* storage full or blocked: keep going in memory */
  }
}

// --- Schedule ------------------------------------------------------------------
const isActive = (b: Booking) => b.status !== "canceled" && b.status !== "failed";

function schedule(dayCount: number): ScheduleResponse {
  const { bookings } = load();
  const days = Array.from({ length: dayCount }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return iso(d);
  });
  const times = Array.from({ length: (24 * 60) / SLOT_MINUTES }, (_, i) => clock(i * SLOT_MINUTES));
  const rooms = ROOMS.map((room): ScheduleRoom => {
    const mine = bookings.filter((b) => b.room_email === room.email && isActive(b));
    const busy = days.map((day) => othersBusy(room, day));
    const grid = times.map((time) =>
      days.map((day, di) => {
        const at = minutes(time);
        const isMine = mine.some(
          (b) => b.date === day && at >= minutes(b.start_time) && at < minutes(b.end_time),
        );
        const status = isMine ? 2 : busy[di].some(([a, b]) => at >= a && at < b) ? 1 : 0;
        return di < INSTANT_DAYS ? status : status + 3;
      }),
    ) as ScheduleRoom["grid"];
    return {
      ...room,
      grid,
      meetings: mine.map((b) => ({
        date: b.date,
        start: b.start_time,
        end: b.end_time,
        role: "owner",
        bookedBy: EMAIL,
        subject: b.subject ?? "",
        attendees: b.attendees ?? [],
        body: b.body ?? "",
      })),
    };
  });
  return { timezone: "Asia/Ho_Chi_Minh", slotMinutes: SLOT_MINUTES, days, times, rooms };
}

function assertFree(email: string, date: string, start: string, end: string, ignoreId?: string) {
  const room = findRoom(email);
  if (!room) throw new Error("404: Không tìm thấy phòng");
  const from = minutes(start);
  const to = minutes(end);
  const taken =
    othersBusy(room, date).some(([a, b]) => from < b && to > a) ||
    load().bookings.some(
      (b) =>
        b.id !== ignoreId &&
        isActive(b) &&
        b.room_email === room.email &&
        b.date === date &&
        from < minutes(b.end_time) &&
        to > minutes(b.start_time),
    );
  if (taken) throw new Error("409: Phòng đã có người đặt trong khung giờ này");
  return room;
}

// --- Request handler -------------------------------------------------------------
const option = (value: string, label = value, parentValue?: string) => ({
  value,
  label,
  parentField: parentValue ? "office" : null,
  parentValue: parentValue ?? null,
});

function find<T extends { id: string }>(list: T[], id: string): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Error("404: Không tìm thấy");
  return item;
}

function handle(method: string, url: URL, body: any): unknown {
  const s = load();
  const route = `${method} ${url.pathname}`;
  const [, , resource, id, action] = url.pathname.split("/");
  const now = new Date().toISOString();

  if (route === "POST /api/auth/token") {
    s.signedIn = true;
    return { ok: true, username: EMAIL };
  }
  if (route === "POST /api/auth/logout") {
    s.signedIn = false;
    return { ok: true };
  }
  if (!s.signedIn) throw new Error("UNAUTHENTICATED");

  switch (route) {
    case "GET /api/auth/me":
      return {
        authenticated: true,
        username: EMAIL,
        email: EMAIL,
        graphLinked: true,
        profile: s.profile,
        profileComplete: true,
        tokenExpiresAt: null,
      };
    case "POST /api/users/me/activity":
      return { ok: true };
    case "GET /api/users/profile-options":
      return {
        office: [option("campus", "Campus"), option("sala", "Sala"), option("tnr", "TNR")],
        floor: ["F1", "F2", "F3"].map((f) => option(f, f, "campus")),
        building: ["V1", "V2"].map((b) => option(b, b, "campus")),
        preferredRooms: ROOMS.map((r) => option(r.email, r.name, r.office)),
      };
    case "PATCH /api/users/me/profile":
      Object.assign(s.profile, body);
      return { ok: true, profile: { ...s.profile }, profileComplete: true };
    case "GET /api/rooms":
      return ROOMS;
    case "GET /api/rooms/directory":
      return {
        // The Room list only shows rooms with a map; use the floor plan.
        rooms: ROOMS.map((r): DirectoryRoom => ({
          ...r,
          image: null,
          map: r.floor ? `/campus-map/floor-${r.floor.slice(1)}.jpg` : null,
        })),
      };
    case "GET /api/availability":
    case "GET /api/schedule":
      return schedule(Number(url.searchParams.get("days")) || 16);
    case "GET /api/bookings": {
      const key = url.searchParams.get("sort") === "date" ? "date" : "created_at";
      const dir = url.searchParams.get("order") === "asc" ? 1 : -1;
      const sortKey = (b: Booking) =>
        key === "date" ? `${b.date} ${b.start_time}` : new Date(b.created_at).toISOString();
      const limit = Number(url.searchParams.get("limit")) || 200;
      const offset = Number(url.searchParams.get("offset")) || 0;
      return {
        bookings: [...s.bookings]
          .sort((a, b) => dir * sortKey(a).localeCompare(sortKey(b)))
          .slice(offset, offset + limit),
        has_more: s.bookings.length > offset + limit,
      };
    }
    case "POST /api/bookings": {
      const p = body as BookingRequest;
      const room = assertFree(p.room_email, p.date, p.start_time, p.end_time);
      const scheduled = p.booking_type === "scheduled";
      const created: Booking = {
        id: newId(),
        room_email: room.email,
        room_name: room.name,
        date: p.date,
        start_time: p.start_time,
        end_time: p.end_time,
        booking_type: scheduled ? "scheduled" : "instant",
        method: p.method ?? "manual",
        subject: p.subject,
        attendees: p.attendees ?? [],
        body: p.body ?? "",
        status: scheduled ? "pending" : "success",
        created_at: now,
      };
      s.bookings.push(created);
      return { ok: true, id: created.id, subject: created.subject };
    }
    case "GET /api/room-scouts":
      return { scouts: s.scouts, can_send_mail: true };
    case "POST /api/room-scouts": {
      const scout: RoomScout = {
        ...body,
        id: newId(),
        email: EMAIL,
        status: "active",
        expires_at: `${body.scout_date}T${body.scout_end_time}:00+07:00`,
        created_at: now,
      };
      s.scouts.unshift(scout);
      return { ok: true, scout };
    }
    case "POST /api/room-scouts/acknowledge-all":
      s.scouts.forEach((x) => (x.acknowledged_at ??= now));
      return { ok: true };
    case "POST /api/room-scouts/process":
      return { ok: true, checked: 0, notified: 0, matches: 0, errors: 0 };
    case "GET /api/chat/threads":
      return {
        threads: [...s.threads].sort(
          (a, b) => Date.parse(b.updated_at ?? "") - Date.parse(a.updated_at ?? ""),
        ),
      };
    case "POST /api/chat/messages": {
      let thread = s.threads.find((x) => x.id === body.thread_id);
      if (!thread) {
        const [, m, d] = iso(new Date()).split("-");
        const time = clock(new Date().getHours() * 60 + new Date().getMinutes());
        thread = { id: newId(), title: `Thông tin | ${d}/${m} | ${time}`, created_at: now };
        s.threads.push(thread);
        s.messages[thread.id] = [];
      }
      thread.updated_at = now;
      const messages: ChatMessage[] = [
        { id: newId(), role: "user", content: body.content, created_at: now },
        {
          id: newId(),
          role: "assistant",
          content:
            "App đang chạy bằng dữ liệu local nên mình chưa kết nối AI để trả lời. Bạn có thể đặt thử phòng ở [Tìm phòng](/browse).",
          created_at: now,
        },
      ];
      s.messages[thread.id].push(...messages);
      return { thread: { ...thread }, messages };
    }
  }

  if (resource === "bookings" && id) {
    const item = find(s.bookings, id);
    if (method === "PATCH") {
      const next = { ...item, ...body };
      assertFree(next.room_email, next.date, next.start_time, next.end_time, id);
      Object.assign(item, next);
      return { ok: true, booking: { ...item } };
    }
    if (method === "DELETE") {
      item.status = "canceled";
      return { ok: true };
    }
  }
  if (resource === "room-scouts" && id) {
    const item = find(s.scouts, id);
    if (method === "PATCH") {
      Object.assign(item, body);
      return { ok: true, scout: { ...item } };
    }
    if (method === "DELETE") {
      item.status = url.searchParams.get("outcome") === "success" ? "success" : "canceled";
      return { ok: true, status: item.status, booking: null };
    }
    if (action === "acknowledge") {
      item.acknowledged_at = now;
      return { ok: true };
    }
  }
  const chat = url.pathname.match(/^\/api\/chat\/(threads|messages)\/([^/]+)(\/\w+)?$/);
  if (chat?.[1] === "threads") {
    const thread = find(s.threads, chat[2]);
    if (method === "GET") return { messages: s.messages[thread.id] ?? [] };
    if (method === "PATCH") {
      thread.title = body.title;
      return { thread: { ...thread } };
    }
    if (method === "DELETE") {
      s.threads = s.threads.filter((x) => x !== thread);
      delete s.messages[thread.id];
      return { ok: true };
    }
  }
  if (chat?.[1] === "messages" && chat[3] === "/feedback") {
    const message = find(Object.values(s.messages).flat(), chat[2]);
    message.feedback = body.feedback;
    return { message: { ...message } };
  }
  // Recap, ratings, minigame and the admin dashboard have no sample data.
  throw new Error(`501: ${route} chưa có dữ liệu local`);
}

export function localRequest(path: string, init?: RequestInit): unknown {
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  const result = handle(init?.method ?? "GET", new URL(path, "http://local"), body);
  save();
  // Hand out copies so the UI can't mutate the store by accident.
  return structuredClone(result);
}
