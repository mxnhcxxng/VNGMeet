"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Key,
} from "react";
import {
  Button,
  Chip,
  EmptyState,
  ListBox,
  ListBoxItem,
  Pagination,
  SearchField,
  Select,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
  Tabs,
  Tooltip,
  toast,
} from "@heroui/react";
import {
  ArrowsRotateRight,
  Ban,
  Binoculars,
  Clock,
  Comments,
  Magnifier,
  Pencil,
} from "@gravity-ui/icons";
import { api, type Booking, type Room } from "@/lib/api";
import { roomFlag } from "@/lib/roomFlags";
import { useLanguage, useT } from "@/app/providers";
import type { TFunction, TranslationKey } from "@/lib/i18n";
import { CancelBookingModal } from "./CancelBookingModal";
import { EditBookingModal } from "./EditBookingModal";
import { patchUrlParams, readUrlParams } from "@/lib/urlState";

const STATUS_COLOR: Record<
  Booking["status"],
  "success" | "warning" | "danger" | "default"
> = {
  success: "success",
  ok: "warning",
  pending: "warning",
  // A meeting in progress reads as live-and-well, same as a confirmed booking.
  // Once it's over it keeps a positive read (blue, via STATUS_CHIP_CLASS below);
  // only a cancelation drops to neutral.
  ongoing: "success",
  finished: "default",
  failed: "danger",
  canceled: "default",
};

// HeroUI chips only ship accent/success/warning/danger/default, and the app accent
// is orange — so the blue "finished" chip comes from a local class (globals.css).
const STATUS_CHIP_CLASS: Partial<Record<Booking["status"], string>> = {
  finished: "chip-finished",
};

const STATUS_LABEL_KEY: Record<Booking["status"], TranslationKey> = {
  success: "bh.statusSuccess",
  ok: "bh.statusAwaiting",
  pending: "bh.statusPending",
  ongoing: "bh.statusOngoing",
  finished: "bh.statusFinished",
  failed: "bh.statusFailed",
  canceled: "bh.statusCanceled",
};

// By default a page holds exactly as many rows as fit the screen, so the table
// never leaves a blank gap above the pagination bar. The fixed sizes are only
// offered when they're longer than that (the list then scrolls).
const PAGE_SIZE_OPTS = [20, 50, 100];
// Heights of the table's header and of its one-line rows (see the TableCell
// classes below); rows stretch slightly to absorb the remainder.
const TABLE_HEADER_HEIGHT = 36;
const MIN_ROW_HEIGHT = 57;
const MIN_FIT_ROWS = 5;
// Tighter cells below `xl`, so all six columns fit beside the sidebar.
const TABLE_CLASS =
  "hidden lg:block max-xl:[&_td]:px-2 max-xl:[&_th]:px-2 max-xl:[&_th:first-child]:pl-4";
// Phones show cards in a scrolling list, where fitting the screen makes no sense.
const CARDS_PER_PAGE = 10;

// Background poll cadence. Matches the backend calendar-sync throttle (~1/min),
// so polling faster wouldn't surface fresher room responses anyway.
const REFRESH_INTERVAL_MS = 60 * 1000;

// Module-level cache so switching tabs doesn't refetch every time. Survives
// remounts within a session; cleared on full reload. Call clearBookingHistoryCache()
// on logout to drop another user's data.
let cachedBookings: Booking[] | null = null;

// The newest bookings load first; older ones are fetched a chunk at a time, only
// once the user gets to them (see `needsOlder`).
const CHUNK_SIZE = 200;
let cachedChunks = 1;
let cachedHasMore = false;

const fetchChunk = (index: number) =>
  api.myBookings(CHUNK_SIZE, index * CHUNK_SIZE);

type SortState = { column: string; direction: "ascending" | "descending" };

export function clearBookingHistoryCache() {
  cachedBookings = null;
  cachedChunks = 1;
  cachedHasMore = false;
}

// Every booking is in exactly one group besides "all".
const TABS = ["all", "upcoming", "past", "canceled"] as const;
type TabKey = (typeof TABS)[number];
const TAB_LABEL_KEY: Record<TabKey, TranslationKey> = {
  all: "bh.all",
  upcoming: "bh.tabUpcoming",
  past: "bh.tabPast",
  canceled: "bh.tabCanceled",
};

function bookingTab(b: Booking): Exclude<TabKey, "all"> {
  if (b.status === "canceled" || b.status === "failed") return "canceled";
  return b.status === "finished" || isPastBooking(b) ? "past" : "upcoming";
}

// Upcoming meetings read best nearest-first, everything else newest-first.
function defaultSort(tab: TabKey): SortState {
  return {
    column: "date",
    direction: tab === "upcoming" ? "ascending" : "descending",
  };
}

// "2026-12-28" -> "T2, 28/12/2026" ("Hôm nay, …" for today).
function formatDate(iso: string, t: TFunction): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const day =
    d.toDateString() === new Date().toDateString()
      ? t("common.today")
      : t(`admin.weekday.${(d.getDay() + 6) % 7}` as TranslationKey);
  return `${day}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

// Case- and accent-insensitive, so "hop" finds "Họp".
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

// Every word must appear in the room, subject or date. Dates typed without
// leading zeros ("7/1") are padded to match the displayed "07/01/2027".
function matchesQuery(b: Booking, query: string, t: TFunction): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = fold(
    `${b.room_name || b.room_email} ${b.subject ?? ""} ${formatDate(b.date, t)}`,
  );
  return words.every((w) =>
    text.includes(w.includes("/") ? w.replace(/\b\d\b/g, "0$&") : w),
  );
}

// Later lists win, so a refetched booking replaces its older copy.
function mergeBookings(...lists: Booking[][]): Booking[] {
  return [...new Map(lists.flat().map((b) => [b.id, b])).values()];
}

// Build a compact page list with ellipses, e.g. [1, '...', 4, 5, 6, '...', 12].
function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const window: number[] = [];
  for (
    let i = Math.max(2, current - 1);
    i <= Math.min(total - 1, current + 1);
    i++
  )
    window.push(i);
  const out: (number | "…")[] = [1];
  if (window[0] > 2) out.push("…");
  out.push(...window);
  if (window[window.length - 1] < total - 1) out.push("…");
  out.push(total);
  return out;
}

// A booking is "past" once its end datetime is before now — those can no longer
// be edited or cancelled.
function isPastBooking(b: Booking): boolean {
  const end = new Date(`${b.date}T${b.end_time}:00`);
  if (Number.isNaN(end.getTime())) return false;
  return end.getTime() < Date.now();
}

// Past, canceled, failed and finished bookings can no longer be edited or
// canceled — the same rule drives the desktop table row and the mobile card.
function bookingActionsDisabled(b: Booking): boolean {
  return (
    b.status === "failed" ||
    b.status === "canceled" ||
    b.status === "finished" ||
    isPastBooking(b)
  );
}

// Replaces the (hidden) booking-type and method columns with small orange icons
// shown beside the subject. Type and method are independent, so a booking can
// carry two icons: a clock (scheduled) or binoculars (scout) for the type, plus
// a comment bubble when it was created via the chatbot. Instant / manual add no
// icon. Each icon keeps its own label available on hover so no info is lost.
function bookingIndicators(
  b: Booking,
  t: TFunction,
): { key: string; Icon: typeof Clock; label: string }[] {
  const out: { key: string; Icon: typeof Clock; label: string }[] = [];
  if (b.booking_type === "scheduled")
    out.push({ key: "type", Icon: Clock, label: t("bh.typeScheduled") });
  else if (b.booking_type === "scout")
    out.push({ key: "type", Icon: Binoculars, label: t("bh.typeScout") });
  if (b.method === "chatbot")
    out.push({ key: "method", Icon: Comments, label: t("bh.methodChatbot") });
  return out;
}

// Mobile rendering of one booking. The desktop table's six columns can't fit a
// phone, so below `lg` every row becomes a card: subject + status on top, then
// room and time, with the same edit / cancel actions the table row offers.
function BookingCard({
  booking,
  t,
  onEdit,
  onCancel,
}: {
  booking: Booking;
  t: TFunction;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const disabled = bookingActionsDisabled(booking);
  const flag = roomFlag(booking.room_name);
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[color:var(--separator)] bg-white p-4 dark:bg-[#13161b]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          {bookingIndicators(booking, t).map(({ key, Icon, label }) => (
            <Icon
              key={key}
              width={16}
              height={16}
              className="shrink-0 text-[#f97316]"
              aria-label={label}
            />
          ))}
          <span className="min-w-0 truncate text-sm font-semibold text-[#181d27] dark:text-[#f7f7f7]">
            {booking.subject || "—"}
          </span>
        </div>
        <Chip
          size="sm"
          variant="soft"
          color={STATUS_COLOR[booking.status] ?? "warning"}
          className={`shrink-0 ${STATUS_CHIP_CLASS[booking.status] ?? ""}`}
        >
          {STATUS_LABEL_KEY[booking.status]
            ? t(STATUS_LABEL_KEY[booking.status])
            : booking.status}
        </Chip>
      </div>

      <div className="flex flex-col gap-1 text-sm text-[#71717a] dark:text-[#94979c]">
        <span className="truncate">
          {flag && <span className="mr-1.5">{flag}</span>}
          {booking.room_name || booking.room_email}
        </span>
        <span className="tabular-nums">
          {formatDate(booking.date, t)} · {booking.start_time} –{" "}
          {booking.end_time}
        </span>
      </div>

      <div className="flex items-center justify-end gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="rounded-full"
          isDisabled={disabled}
          onPress={onEdit}
        >
          <Pencil width={16} height={16} />
          {t("common.edit")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="rounded-full text-danger"
          isDisabled={disabled}
          onPress={onCancel}
        >
          <Ban width={16} height={16} />
          {t("bh.cancelBooking")}
        </Button>
      </div>
    </div>
  );
}

export function BookingHistory() {
  const t = useT();
  const { language } = useLanguage();
  const [bookings, setBookings] = useState<Booking[]>(cachedBookings ?? []);
  const [loading, setLoading] = useState(cachedBookings === null);
  const [error, setError] = useState<string | null>(null);

  // Seed the filters / sort / pagination from the URL query once, so a shared
  // link or a refresh reproduces the same view. Reading window here is safe:
  // this screen only ever mounts on the client (it's gated behind auth), so it
  // is never part of the server-rendered HTML.
  const [initialParams] = useState(() => readUrlParams());

  const [tab, setTab] = useState<TabKey>(() => {
    const value = initialParams.get("tab") as TabKey;
    return TABS.includes(value) ? value : "all";
  });
  const [query, setQuery] = useState(() => initialParams.get("q") ?? "");

  // null = the tab's default order.
  const [sort, setSort] = useState<SortState | null>(() => {
    const column = initialParams.get("sort");
    if (!column) return null;
    return {
      column,
      direction:
        initialParams.get("order") === "asc" ? "ascending" : "descending",
    };
  });
  const sortDescriptor = sort ?? defaultSort(tab);

  // Pagination. The position is kept as a row index rather than a page number so
  // the same rows stay in view when the page size follows a window resize.
  const [chosenSize, setChosenSize] = useState<number | null>(() => {
    const n = Number(initialParams.get("size"));
    return PAGE_SIZE_OPTS.includes(n) ? n : null;
  });
  const [firstRow, setFirstRow] = useState(() => {
    const n = Number(initialParams.get("from"));
    return Number.isInteger(n) && n >= 1 ? n - 1 : 0;
  });

  // Measure the list area to know how many table rows fill it.
  const listRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({
    rows: CARDS_PER_PAGE,
    rowHeight: MIN_ROW_HEIGHT,
  });
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => {
      // Same breakpoint as the `lg:` classes that swap the cards for the table.
      const isTable = window.matchMedia("(min-width: 1024px)").matches;
      const space = el.clientHeight - TABLE_HEADER_HEIGHT;
      const rows = isTable
        ? Math.max(MIN_FIT_ROWS, Math.floor(space / MIN_ROW_HEIGHT))
        : CARDS_PER_PAGE;
      const rowHeight = Math.max(MIN_ROW_HEIGHT, Math.floor(space / rows));
      setFit((prev) =>
        prev.rows === rows && prev.rowHeight === rowHeight
          ? prev
          : { rows, rowHeight },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const fitsScreen = chosenSize === null || chosenSize <= fit.rows;
  const pageSize = fitsScreen ? fit.rows : chosenSize;
  const rowHeight = fitsScreen ? fit.rowHeight : MIN_ROW_HEIGHT;

  // Rooms by email so the edit card can show the photo and room chips.
  const [roomsByEmail, setRoomsByEmail] = useState<Record<string, Room>>({});

  // Row actions.
  const [editing, setEditing] = useState<Booking | null>(null);
  const [canceling, setCanceling] = useState<Booking | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [hasMore, setHasMore] = useState(cachedHasMore);
  const [olderFailed, setOlderFailed] = useState(false);
  const loadingOlderRef = useRef(false);
  const store = useCallback(
    (rows: Booking[], chunks: number, more: boolean) => {
      cachedBookings = rows;
      cachedChunks = chunks;
      cachedHasMore = more;
      setBookings(rows);
      setHasMore(more);
      setOlderFailed(false);
    },
    [],
  );

  // Full refetch of everything loaded so far.
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const chunks = await Promise.all(
        Array.from({ length: cachedChunks }, (_, i) => fetchChunk(i)),
      );
      store(
        mergeBookings(...chunks.map((c) => c.bookings)),
        chunks.length,
        chunks[chunks.length - 1].has_more ?? false,
      );
    } catch (e: any) {
      const expired = e.message === "UNAUTHENTICATED";
      setError(expired ? t("bh.sessionExpired") : t("bh.loadFailedDesc"));
      toast.danger(t("bh.loadFailed"), {
        description: expired
          ? t("bh.loadFailedAuthDesc")
          : t("bh.loadFailedDesc"),
      });
    } finally {
      setLoading(false);
    }
  }, [store]);

  // Silent background refetch — updates the rows in place without the skeleton or
  // the dimmed-loading state, so it never interrupts what the user is doing.
  // Only the newest chunk is polled: older bookings no longer change.
  const silentRefresh = useCallback(async () => {
    try {
      const res = await fetchChunk(0);
      store(
        mergeBookings(cachedBookings ?? [], res.bookings),
        cachedChunks,
        cachedChunks === 1 ? (res.has_more ?? false) : cachedHasMore,
      );
      setError(null);
    } catch {
      /* keep showing current rows; manual refresh surfaces errors */
    }
  }, [store]);

  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    const index = cachedChunks;
    try {
      const res = await fetchChunk(index);
      store(
        mergeBookings(cachedBookings ?? [], res.bookings),
        index + 1,
        res.has_more ?? false,
      );
    } catch {
      setOlderFailed(true); // retried after the next successful refresh
    } finally {
      loadingOlderRef.current = false;
    }
  }, [store]);

  useEffect(() => {
    if (cachedBookings === null) {
      load();
      return;
    }
    // Stale-while-revalidate: render the cached rows instantly, then refetch in
    // the background (no spinner) so statuses changed server-side — e.g. a booking
    // deleted in Outlook and auto-canceled by the calendar sync — show up on every
    // visit to this tab without needing a manual refresh.
    silentRefresh();
  }, [load, silentRefresh]);

  // Keep the list fresh while the tab stays open: async room responses (pending
  // -> success/failed, declined -> canceled) land without a manual refresh. Poll
  // on an interval and whenever the tab regains visibility, but only while
  // visible so a backgrounded tab doesn't hammer the API.
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") silentRefresh();
    };
    const interval = window.setInterval(
      refreshWhenVisible,
      REFRESH_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [silentRefresh]);

  // Load rooms once so the edit card can render the room photo and chips.
  useEffect(() => {
    api
      .rooms()
      .then((rooms) => {
        const map: Record<string, Room> = {};
        for (const r of rooms) {
          map[r.email.toLowerCase()] = r;
        }
        setRoomsByEmail(map);
      })
      .catch(() => {});
  }, []);

  const confirmCancel = useCallback(async () => {
    if (!canceling) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      await api.cancelBooking(canceling.id);
      setCanceling(null);
      toast.success(t("bh.canceled"), {
        description: t("bh.canceledDesc"),
      });
      await load();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const expired = msg === "UNAUTHENTICATED";
      setCancelError(
        expired ? t("bh.cancelErrorAuth") : t("bh.cancelErrorGeneric", { msg }),
      );
      toast.danger(t("bh.cancelFailed"), {
        description: expired
          ? t("bh.cancelFailedAuthDesc")
          : t("bh.cancelFailedDesc"),
      });
    } finally {
      setCancelLoading(false);
    }
  }, [canceling, load]);

  // Any change to what's listed starts again from the first row.
  const changeTab = (next: TabKey) => {
    setTab(next);
    setSort(null);
    setFirstRow(0);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    setFirstRow(0);
  };
  const handleSortChange = (desc: {
    column?: Key;
    direction?: "ascending" | "descending";
  }) => {
    setSort({
      column: String(desc.column ?? "date"),
      direction: desc.direction ?? "ascending",
    });
    setFirstRow(0);
  };

  const { column: sortColumn, direction: sortDirection } = sortDescriptor;
  const filtered = useMemo(() => {
    const when = (b: Booking) => `${b.date} ${b.start_time}`;
    const sortValue = (b: Booking) => {
      switch (sortColumn) {
        case "room":
          return b.room_name || b.room_email;
        case "time":
          return b.start_time;
        case "subject":
          return b.subject ?? "";
        case "status":
          return STATUS_LABEL_KEY[b.status]
            ? t(STATUS_LABEL_KEY[b.status])
            : b.status;
        default:
          return when(b);
      }
    };
    const dir = sortDirection === "ascending" ? 1 : -1;
    return bookings
      .filter(
        (b) =>
          (tab === "all" || bookingTab(b) === tab) && matchesQuery(b, query, t),
      )
      .sort(
        (a, b) =>
          dir * sortValue(a).localeCompare(sortValue(b), language) ||
          when(b).localeCompare(when(a)),
      );
  }, [bookings, query, tab, sortColumn, sortDirection, language, t]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.floor(firstRow / pageSize) + 1, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + pageSize);
  const rangeEnd = Math.min(startIdx + pageSize, total);

  // Older bookings are needed on the last loaded page, or when the newest ones
  // alone can't answer (search, any order but newest-first). Upcoming meetings
  // are all loaded as soon as a past one is.
  const needsOlder =
    hasMore &&
    !loading &&
    !olderFailed &&
    (tab === "upcoming"
      ? !bookings.some(isPastBooking)
      : query.trim() !== "" ||
        sortColumn !== "date" ||
        sortDirection === "ascending" ||
        safePage >= totalPages);
  useEffect(() => {
    if (needsOlder) loadOlder();
  }, [needsOlder, bookings, loadOlder]);

  const goToPage = (page: number) => {
    setFirstRow((page - 1) * pageSize);
    listRef.current?.scrollTo({ top: 0 });
  };

  // Mirror the current view back into the URL. Defaults are written as null so
  // they drop out and the URL stays clean.
  useEffect(() => {
    patchUrlParams({
      tab: tab === "all" ? null : tab,
      q: query.trim() || null,
      sort: sort?.column,
      order: sort && (sort.direction === "ascending" ? "asc" : "desc"),
      size: chosenSize === null ? null : String(chosenSize),
      from: startIdx === 0 ? null : String(startIdx + 1),
    });
  }, [tab, query, sort, chosenSize, startIdx]);

  // Show the skeleton table only on the very first load. Subsequent refetches
  // (sort / refresh) keep the existing rows on screen and just dim them, so the
  // table doesn't flash an empty state on every sort.
  const initialLoading = loading && bookings.length === 0;
  // Placeholder rows for the loading skeleton: one screenful.
  const skeletonRows = useMemo(
    () =>
      Array.from({ length: fit.rows }, (_, i) => ({
        id: `skeleton-${i}`,
      })),
    [fit.rows],
  );

  return (
    <div className="flex h-full flex-col gap-3 p-3 sm:gap-4 sm:p-4">
      {/* Wraps on phones: tabs on their own row, search + refresh below. */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Tabs
          className="w-full min-w-0 xl:w-auto"
          selectedKey={tab}
          onSelectionChange={(k) => changeTab(k as TabKey)}
        >
          <Tabs.ListContainer className="overflow-x-auto [scrollbar-width:none]">
            <Tabs.List aria-label={t("bh.tableLabel")}>
              {TABS.map((key) => (
                <Tabs.Tab
                  key={key}
                  id={key}
                  className="whitespace-nowrap max-sm:px-2"
                >
                  {t(TAB_LABEL_KEY[key])}
                  <Tabs.Indicator />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
        <SearchField
          aria-label={t("bh.searchPlaceholder")}
          variant="secondary"
          className="min-w-0 flex-1 xl:ml-auto xl:max-w-[320px]"
          value={query}
          onChange={changeQuery}
        >
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input
              className="min-w-0"
              placeholder={t("bh.searchPlaceholder")}
            />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <Button
          isIconOnly
          size="sm"
          variant="tertiary"
          aria-label={t("bh.refresh")}
          className="shrink-0 rounded-full"
          onPress={load}
          isDisabled={loading}
        >
          <ArrowsRotateRight width={16} height={16} />
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-2 text-sm text-danger">
          {error}
        </div>
      )}

      <div
        ref={listRef}
        className={`min-h-0 flex-1 overflow-auto transition-opacity duration-200 ${
          loading && !initialLoading
            ? "pointer-events-none opacity-60"
            : "opacity-100"
        }`}
      >
        {initialLoading ? (
          <div aria-hidden>
            <div className="flex flex-col gap-3 lg:hidden">
              {skeletonRows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[color:var(--separator)] bg-white p-4 dark:bg-[#13161b]"
                >
                  <div className="h-4 w-2/3 animate-pulse rounded-full bg-default" />
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-default" />
                  <div className="h-3 w-2/5 animate-pulse rounded-full bg-default" />
                </div>
              ))}
            </div>
            <Table variant="secondary" className={TABLE_CLASS}>
              <TableContent aria-label={t("bh.tableLabel")}>
                <TableHeader>
                  <TableColumn id="date" isRowHeader>
                    {t("bh.colDate")}
                  </TableColumn>
                  <TableColumn id="room">{t("bh.colRoom")}</TableColumn>
                  <TableColumn id="time">{t("bh.colTime")}</TableColumn>
                  <TableColumn id="subject">{t("bh.colSubject")}</TableColumn>
                  <TableColumn id="status">{t("bh.colStatus")}</TableColumn>
                  <TableColumn id="actions">{t("bh.colActions")}</TableColumn>
                </TableHeader>
                <TableBody items={skeletonRows} dependencies={[rowHeight]}>
                  {(row) => (
                    <TableRow id={row.id} style={{ height: rowHeight }}>
                      <TableCell>
                        <div className="h-3 w-20 animate-pulse rounded-full bg-default" />
                      </TableCell>
                      <TableCell>
                        <div className="h-3 w-28 animate-pulse rounded-full bg-default" />
                      </TableCell>
                      <TableCell>
                        <div className="h-3 w-24 animate-pulse rounded-full bg-default" />
                      </TableCell>
                      <TableCell>
                        <div className="h-3 w-40 animate-pulse rounded-full bg-default" />
                      </TableCell>
                      <TableCell>
                        <div className="h-5 w-16 animate-pulse rounded-full bg-default" />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <div className="size-8 animate-pulse rounded-full bg-default" />
                          <div className="size-8 animate-pulse rounded-full bg-default" />
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </TableContent>
            </Table>
          </div>
        ) : total === 0 ? (
          <EmptyState className="flex h-full flex-col items-center justify-center gap-1 py-0 text-center">
            <Magnifier
              width={28}
              height={28}
              className="mb-2 text-[#a4a7ae] dark:text-[#94979c]"
            />
            <p className="text-base font-semibold text-[#181d27] dark:text-[#f7f7f7]">
              {t(
                needsOlder
                  ? "bh.loading"
                  : bookings.length > 0
                    ? "bh.noResults"
                    : error
                      ? "bh.loadFailed"
                      : "bh.noBookings",
              )}
            </p>
            {bookings.length > 0 && !needsOlder && (
              <Button
                size="sm"
                variant="tertiary"
                className="mt-2 rounded-full"
                onPress={() => {
                  changeQuery("");
                  changeTab("all");
                }}
              >
                {t("bh.showAll")}
              </Button>
            )}
          </EmptyState>
        ) : (
          <>
            <div className="flex flex-col gap-3 lg:hidden">
              {pageItems.map((b) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  t={t}
                  onEdit={() => setEditing(b)}
                  onCancel={() => {
                    setCancelError(null);
                    setCanceling(b);
                  }}
                />
              ))}
            </div>

            <Table variant="secondary" className={TABLE_CLASS}>
              <TableContent
                aria-label={t("bh.tableLabel")}
                sortDescriptor={sortDescriptor}
                onSortChange={handleSortChange}
              >
                <TableHeader>
                  <TableColumn id="date" isRowHeader allowsSorting>
                    {({ sortDirection }) => (
                      <Table.SortableColumnHeader sortDirection={sortDirection}>
                        {t("bh.colDate")}
                      </Table.SortableColumnHeader>
                    )}
                  </TableColumn>
                  <TableColumn id="room" allowsSorting>
                    {({ sortDirection }) => (
                      <Table.SortableColumnHeader sortDirection={sortDirection}>
                        {t("bh.colRoom")}
                      </Table.SortableColumnHeader>
                    )}
                  </TableColumn>
                  <TableColumn id="time" allowsSorting>
                    {({ sortDirection }) => (
                      <Table.SortableColumnHeader sortDirection={sortDirection}>
                        {t("bh.colTime")}
                      </Table.SortableColumnHeader>
                    )}
                  </TableColumn>
                  <TableColumn id="subject" allowsSorting>
                    {({ sortDirection }) => (
                      <Table.SortableColumnHeader sortDirection={sortDirection}>
                        {t("bh.colSubject")}
                      </Table.SortableColumnHeader>
                    )}
                  </TableColumn>
                  <TableColumn id="status" allowsSorting>
                    {({ sortDirection }) => (
                      <Table.SortableColumnHeader sortDirection={sortDirection}>
                        {t("bh.colStatus")}
                      </Table.SortableColumnHeader>
                    )}
                  </TableColumn>
                  <TableColumn id="actions">{t("bh.colActions")}</TableColumn>
                </TableHeader>
                {/* Rows are cached per item; dependencies re-render them. */}
                <TableBody items={pageItems} dependencies={[rowHeight, t]}>
                  {(b) => (
                    <TableRow id={b.id} style={{ height: rowHeight }}>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {formatDate(b.date, t)}
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate xl:max-w-[240px]">
                        {roomFlag(b.room_name) && (
                          <span className="mr-2">{roomFlag(b.room_name)}</span>
                        )}
                        {b.room_name || b.room_email}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {b.start_time} – {b.end_time}
                      </TableCell>
                      <TableCell className="max-w-[130px] xl:max-w-[240px]">
                        <div className="flex items-center gap-1.5">
                          {bookingIndicators(b, t).map(
                            ({ key, Icon, label }) => (
                              <Tooltip key={key} delay={200}>
                                <Tooltip.Trigger className="inline-flex shrink-0">
                                  <Icon
                                    width={16}
                                    height={16}
                                    className="text-[#f97316]"
                                    aria-label={label}
                                  />
                                </Tooltip.Trigger>
                                <Tooltip.Content>{label}</Tooltip.Content>
                              </Tooltip>
                            ),
                          )}
                          <span
                            className="block truncate"
                            title={b.subject || undefined}
                          >
                            {b.subject || "—"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="sm"
                          variant="soft"
                          color={STATUS_COLOR[b.status] ?? "warning"}
                          className={`whitespace-nowrap ${STATUS_CHIP_CLASS[b.status] ?? ""}`}
                        >
                          {STATUS_LABEL_KEY[b.status]
                            ? t(STATUS_LABEL_KEY[b.status])
                            : b.status}
                        </Chip>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const actionsDisabled = bookingActionsDisabled(b);
                          return (
                            <div className="flex items-center gap-1">
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label={t("bh.editBooking")}
                                className="rounded-full"
                                isDisabled={actionsDisabled}
                                onPress={() => setEditing(b)}
                              >
                                <Pencil width={16} height={16} />
                              </Button>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label={t("bh.cancelBooking")}
                                className="rounded-full text-danger"
                                isDisabled={actionsDisabled}
                                onPress={() => {
                                  setCancelError(null);
                                  setCanceling(b);
                                }}
                              >
                                <Ban width={16} height={16} />
                              </Button>
                            </div>
                          );
                        })()}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </TableContent>
            </Table>
          </>
        )}
      </div>

      {/* Keeps its space while hidden: the page size depends on the list height. */}
      <Pagination className={total === 0 ? "invisible" : undefined}>
        <Pagination.Summary>
          <div className="flex items-center gap-2 whitespace-nowrap text-sm text-[#71717a] dark:text-[#94979c]">
            <span>{t("bh.showing")}</span>
            <Select
              aria-label={t("bh.rowsPerPage")}
              variant="secondary"
              selectedKey={fitsScreen ? "auto" : String(chosenSize)}
              onSelectionChange={(k) =>
                setChosenSize(k === "auto" ? null : Number(k))
              }
            >
              <Select.Trigger className="min-w-[72px]">
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBoxItem id="auto">{t("bh.pageSizeAuto")}</ListBoxItem>
                  {PAGE_SIZE_OPTS.filter((n) => n > fit.rows).map((n) => (
                    <ListBoxItem key={n} id={String(n)}>
                      {String(n)}
                    </ListBoxItem>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
            <span>
              {t("bh.resultsRange", {
                start: startIdx + 1,
                end: rangeEnd,
                total: hasMore && tab !== "upcoming" ? `${total}+` : total,
              })}
            </span>
          </div>
        </Pagination.Summary>
        {totalPages > 1 && (
          <Pagination.Content>
            <Pagination.Item>
              <Pagination.Previous
                onPress={() => goToPage(safePage - 1)}
                isDisabled={safePage <= 1}
              >
                <Pagination.PreviousIcon />
                {t("bh.previous")}
              </Pagination.Previous>
            </Pagination.Item>
            {pageList(safePage, totalPages).map((p, i) => (
              <Pagination.Item key={`${p}-${i}`}>
                {p === "…" ? (
                  <Pagination.Ellipsis />
                ) : (
                  <Pagination.Link
                    isActive={p === safePage}
                    onPress={() => goToPage(p)}
                  >
                    {p}
                  </Pagination.Link>
                )}
              </Pagination.Item>
            ))}
            <Pagination.Item>
              <Pagination.Next
                onPress={() => goToPage(safePage + 1)}
                isDisabled={safePage >= totalPages}
              >
                {t("bh.next")}
                <Pagination.NextIcon />
              </Pagination.Next>
            </Pagination.Item>
          </Pagination.Content>
        )}
      </Pagination>

      <EditBookingModal
        isOpen={editing !== null}
        booking={editing}
        room={editing ? roomsByEmail[editing.room_email.toLowerCase()] : null}
        onClose={() => setEditing(null)}
        onSaved={load}
      />

      {canceling && (
        <CancelBookingModal
          booking={canceling}
          room={roomsByEmail[canceling.room_email.toLowerCase()]}
          dateLabel={formatDate(canceling.date, t)}
          loading={cancelLoading}
          error={cancelError}
          onClose={() => setCanceling(null)}
          onConfirm={confirmCancel}
        />
      )}
    </div>
  );
}
