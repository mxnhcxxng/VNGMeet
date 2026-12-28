"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Autocomplete,
  Button,
  Chip,
  EmptyState,
  type Key,
  Label,
  ListBox,
  ListBoxItem,
  SearchField,
  Select,
  Spinner,
  Tag,
  TagGroup,
  toast,
  useFilter,
} from "@heroui/react";
import {
  api,
  LUNCH_END_OPTIONS,
  type ChatThread,
  type Me,
  type RatingState,
  type Recap,
  type ScheduleResponse,
  type UserProfileOption,
  type UserProfileOptions,
} from "@/lib/api";
import { Bars, PencilToSquare } from "@gravity-ui/icons";
import { supabase, supabaseEnabled } from "@/lib/supabase";
import { linkMicrosoft, relinkFromStoredSession } from "@/lib/linkMicrosoft";
import { isZaloMiniAppFlow } from "@/lib/zaloReturn";
import ZaloReturnScreen from "@/components/ZaloReturnScreen";
import { Sidebar, type View } from "@/components/Sidebar";
import { AdminDashboard } from "@/components/AdminDashboard";
import { Recap2026Deck, RecapOverlay } from "@/components/Recap2026";
import { TokenExpiryProvider } from "@/components/TokenExpiryProvider";
import { BrowseRooms } from "@/components/BrowseRooms";
import {
  ChatPanel,
  clearChatMessagesCache,
  deleteCachedChatThread,
  prefetchChatThread,
} from "@/components/ChatPanel";
import { SettingsScreen } from "@/components/SettingsScreen";
import { BrandIcon } from "@/components/BrandIcon";
import { useTheme, useLanguage, useT } from "@/app/providers";
import type { TFunction, TranslationKey } from "@/lib/i18n";
import {
  BookingHistory,
  clearBookingHistoryCache,
} from "@/components/BookingHistory";
import { RoomScout, clearRoomScoutCache } from "@/components/RoomScout";
import { RoomWiki } from "@/components/RoomWiki";
import { prefetchRoomThumbs } from "@/components/RoomThumb";
import { usePathname } from "next/navigation";

// Keep the browse range aligned with backend availability_days.
const RANGE_DAYS = 16;
// Matches the backend's one-minute availability cron (see main.py
// refresh_availability_pool): polling any slower just shows a cache the server
// has already rewritten.
const BROWSE_REFRESH_INTERVAL_MS = 60 * 1000;
// Retries of /api/auth/me before conceding that a session is really gone. Only
// used while Supabase still reports a session, to ride out the window where its
// access token has lapsed but the refresh hasn't landed — that window is what made
// the login screen flash before the app snapped back to home.
const ME_RETRY_ATTEMPTS = 2;
const ME_RETRY_DELAY_MS = 600;
const ROOM_LAYOUT_COUNTS_BY_OFFICE = {
  campus: 32,
  sala: 4,
  tnr: 10,
};

function formatLocalIsoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildBrowsePlaceholderData(): ScheduleResponse {
  const today = new Date();
  const days = Array.from({ length: RANGE_DAYS }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    return formatLocalIsoDate(date);
  });
  const times = Array.from({ length: 18 }, (_, index) => {
    const minutes = 9 * 60 + index * 30;
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
      minutes % 60,
    ).padStart(2, "0")}`;
  });
  return {
    timezone: "Asia/Ho_Chi_Minh",
    slotMinutes: 30,
    days,
    times,
    rooms: [],
  };
}

// URL <-> view mapping. The whole app lives on a single client page, so instead
// of separate route files we mirror the active `view` into the path (and a
// chat thread id into /chat/<id>) so links are shareable and survive a refresh.
// The optional catch-all route ([[...slug]]) resolves every path back to here.
const VIEW_TO_PATH: Record<Exclude<View, "chat">, string> = {
  browse: "/browse",
  settings: "/settings",
  bookingHistory: "/booking-history",
  roomScout: "/room-scout",
  roomWiki: "/room-list",
  dashboard: "/dashboard",
};
const SEGMENT_TO_VIEW: Record<string, View> = {
  browse: "browse",
  settings: "settings",
  "booking-history": "bookingHistory",
  "room-scout": "roomScout",
  "room-list": "roomWiki",
  "room-wiki": "roomWiki", // old URL, kept so shared links still work
  dashboard: "dashboard",
  admin: "dashboard", // the dashboard used to be its own /admin page
  chat: "chat",
};

function routeForView(view: View, threadId: string | null): string {
  if (view === "chat") return threadId ? `/chat/${threadId}` : "/chat";
  return VIEW_TO_PATH[view];
}

function parseRoute(pathname: string | null): {
  view: View;
  threadId: string | null;
} {
  const [first, second] = (pathname ?? "/").split("/").filter(Boolean);
  if (first === "chat") return { view: "chat", threadId: second ?? null };
  const view = first ? SEGMENT_TO_VIEW[first] : undefined;
  return { view: view ?? "chat", threadId: null };
}

// The recap opens over the current view, so /recap is only a link into it.
const isRecapPath = (pathname: string | null) => pathname === "/recap";

// Token-paste login is switched off: Microsoft is the only way in for now.
// Kept commented out (here and in LoginScreen) so it can be brought back.
// const GRAPH_EXPLORER_URL =
//   "https://developer.microsoft.com/en-us/graph/graph-explorer";
//
// function CopyLinkButton({ text }: { text: string }) {
//   const t = useT();
//   const [copied, setCopied] = useState(false);
//
//   const copy = async () => {
//     let ok = false;
//
//     if (navigator.clipboard && window.isSecureContext) {
//       try {
//         await navigator.clipboard.writeText(text);
//         ok = true;
//       } catch {
//         /* fall through to the execCommand fallback below */
//       }
//     }
//
//     if (!ok) {
//       // Fallback for non-secure contexts (e.g. http over a LAN IP) or when the
//       // async clipboard API rejects.
//       try {
//         const textarea = document.createElement("textarea");
//         textarea.value = text;
//         textarea.style.position = "fixed";
//         textarea.style.opacity = "0";
//         document.body.appendChild(textarea);
//         textarea.focus();
//         textarea.select();
//         ok = document.execCommand("copy");
//         document.body.removeChild(textarea);
//       } catch {
//         /* ignore copy failures */
//       }
//     }
//
//     if (ok) {
//       setCopied(true);
//       window.setTimeout(() => setCopied(false), 1500);
//     }
//   };
//
//   return (
//     <button
//       type="button"
//       aria-label={copied ? t("login.linkCopied") : t("login.copyLink")}
//       onClick={copy}
//       className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/60"
//     >
//       <Chip
//         color="default"
//         variant="soft"
//         size="sm"
//         className="inline-flex cursor-pointer items-center gap-1"
//       >
//         {copied ? <Check width={14} /> : <Copy width={14} />}
//         <Chip.Label>{copied ? t("login.copied") : t("login.copy")}</Chip.Label>
//       </Chip>
//     </button>
//   );
// }
//
// function ArrowIcon({ direction }: { direction: "left" | "right" }) {
//   return (
//     <svg
//       viewBox="0 0 24 24"
//       fill="none"
//       stroke="currentColor"
//       strokeWidth={2}
//       strokeLinecap="round"
//       strokeLinejoin="round"
//       className="size-6"
//       aria-hidden
//     >
//       {direction === "left" ? (
//         <>
//           <path d="M19 12H5" />
//           <path d="m12 19-7-7 7-7" />
//         </>
//       ) : (
//         <>
//           <path d="M5 12h14" />
//           <path d="m12 5 7 7-7 7" />
//         </>
//       )}
//     </svg>
//   );
// }
//
// function CarouselArrow({
//   direction,
//   label,
//   onPress,
// }: {
//   direction: "left" | "right";
//   label: string;
//   onPress: () => void;
// }) {
//   return (
//     <button
//       type="button"
//       aria-label={label}
//       onClick={onPress}
//       className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/50 text-white transition hover:bg-white/10 sm:size-14"
//     >
//       <ArrowIcon direction={direction} />
//     </button>
//   );
// }
//
// // Full-bleed slide backgrounds exported from Figma (node 32:4966 / 32:4986 /
// // 32:5113). Each image already bakes in the device mockup and highlight
// // annotations at the design's 3:4 frame ratio, so it just needs to cover the
// // panel with a dark gradient on top for the caption.
// const SLIDE_BACKGROUNDS: Record<LoginStepKey, string> = {
//   graph: "/auth/graph.webp",
//   account: "/auth/account.webp",
//   token: "/auth/token.webp",
// };
//
// function SlideBackground({ stepKey }: { stepKey: LoginStepKey }) {
//   return (
//     // translateZ(0) + isolate promote this container to its own compositing
//     // layer so the rounded clip survives while the <img> layers cross-fade —
//     // otherwise the corner radius flickers off mid-transition.
//     <div className="absolute inset-0 overflow-hidden [isolation:isolate] [transform:translateZ(0)] lg:rounded-l-[80px]">
//       {(Object.keys(SLIDE_BACKGROUNDS) as LoginStepKey[]).map((key) => (
//         <img
//           key={key}
//           src={SLIDE_BACKGROUNDS[key]}
//           alt=""
//           // All three slides stay mounted for the cross-fade, so they're all in
//           // the viewport and loading="lazy" would be a no-op. fetchPriority is
//           // the lever that actually works here: the visible slide wins the
//           // connection, the two hidden ones trail behind it.
//           fetchPriority={key === stepKey ? "high" : "low"}
//           decoding="async"
//           className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ease-out ${
//             key === stepKey ? "opacity-100" : "opacity-0"
//           }`}
//         />
//       ))}
//       <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0)_0%,rgba(0,0,0,0.4)_79.24%)]" />
//     </div>
//   );
// }
//
// type LoginStepKey = "graph" | "account" | "token";
//
// function buildLoginSteps(t: TFunction): {
//   key: LoginStepKey;
//   title: ReactNode;
//   description: ReactNode;
// }[] {
//   return [
//     {
//       key: "graph",
//       title: (
//         <span className="flex flex-col items-start">
//           <span>{t("login.graphTitlePre")}</span>
//           <a
//             href={GRAPH_EXPLORER_URL}
//             target="_blank"
//             rel="noreferrer"
//             className="underline decoration-2 underline-offset-2 [text-underline-position:from-font] transition hover:text-white/80"
//           >
//             {t("login.graphLinkText")}
//           </a>
//         </span>
//       ),
//       description: (
//         <div className="flex flex-col gap-0.5">
//           <p className="hidden sm:block">{t("login.graphFallback")}</p>
//           <div className="hidden items-center gap-2 sm:flex">
//             <span className="break-all font-semibold">{GRAPH_EXPLORER_URL}</span>
//             <CopyLinkButton text={GRAPH_EXPLORER_URL} />
//           </div>
//         </div>
//       ),
//     },
//     {
//       key: "account",
//       title: t("login.accountTitle"),
//       description: t("login.accountDesc"),
//     },
//     {
//       key: "token",
//       title: t("login.tokenTitle"),
//       description: t("login.tokenDesc"),
//     },
//   ];
// }

// Login artwork (Figma 697:8502). Every layer keeps its place from the 720×960
// frame, as a percentage of a stage that follows the panel's height; on short,
// wide panels it follows the width instead so the background still covers.
const LOGIN_LAYERS: { src: string; x: number; y: number; w: number; h: number; className?: string }[] = [
  { src: "background.webp", x: -122, y: 0, w: 1720, h: 960 },
  { src: "screen-border-color.svg", x: 70.15, y: 70, w: 1715.668, h: 1142.65 },
  { src: "screen-support.svg", x: 80.95, y: 80.43, w: 1694.089, h: 1127.009 },
  { src: "screen-border.svg", x: 75.53, y: 75.21, w: 1704.878, h: 1137.437 },
  // The app in the visitor's own theme.
  { src: "screen-light.webp", x: 109.7, y: 103.89, w: 1636.54, h: 1027.951, className: "bg-white dark:hidden object-cover object-top [border-radius:1.27%_1.27%_0_0/2.03%_2.03%_0_0]" },
  { src: "screen-dark.webp", x: 109.7, y: 103.89, w: 1636.54, h: 1027.951, className: "hidden bg-[#0c0e12] dark:block object-cover object-top [border-radius:1.27%_1.27%_0_0/2.03%_2.03%_0_0]" },
  { src: "notch.svg", x: 810.18, y: 103.87, w: 236.49, h: 34.757 },
  { src: "camera.svg", x: 915.45, y: 98.67, w: 25.057, h: 24.33 },
];

function LoginArtwork() {
  return (
    <div className="absolute inset-0 overflow-hidden [container-type:size]" aria-hidden>
      <div className="absolute left-0 top-0 aspect-[3/4] w-[max(75cqh,60cqw)]">
        {LOGIN_LAYERS.map((layer) => (
          <img
            key={layer.src}
            src={`/auth/login/${layer.src}`}
            alt=""
            // Decode with the paint, or the laptop shows an empty screen first.
            decoding="sync"
            className={`absolute max-w-none ${layer.className ?? ""}`}
            style={{
              left: `${(layer.x / 720) * 100}%`,
              top: `${(layer.y / 960) * 100}%`,
              width: `${(layer.w / 720) * 100}%`,
              height: `${(layer.h / 960) * 100}%`,
            }}
          />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[31.25%] bg-gradient-to-b from-[#fd784300] to-[#fd7843]" />
    </div>
  );
}

const LOCAL_DATA = process.env.NEXT_PUBLIC_LOCAL_DATA === "1";

function LoginScreen({ onAuthed }: { onAuthed: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const signIn = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (LOCAL_DATA) {
        // No Microsoft in local-data mode: just open the sample session.
        await api.setToken("local");
        onAuthed();
        return;
      }
      // Leaves the page for Microsoft on success.
      const res = await api.signIn();
      if (res?.error) throw res.error;
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  };

  // --- Token-paste login (off) ---
  // const LOGIN_STEPS = buildLoginSteps(t);
  // const [token, setToken] = useState("");
  // const [busy, setBusy] = useState(false);
  // const [err, setErr] = useState<string | null>(null);
  // const [stepIndex, setStepIndex] = useState(0);
  // const currentStep = LOGIN_STEPS[stepIndex];

  // const goToStep = (direction: 1 | -1) => {
  //   setStepIndex(
  //     (current) =>
  //       (current + direction + LOGIN_STEPS.length) % LOGIN_STEPS.length,
  //   );
  // };

  // const submitToken = async () => {
  //   setBusy(true);
  //   setErr(null);
  //   try {
  //     await api.setToken(token.trim());
  //     onAuthed();
  //   } catch (e: any) {
  //     setErr(
  //       e.message === "UNAUTHENTICATED"
  //         ? t("login.tokenInvalid")
  //         : e.message,
  //     );
  //   } finally {
  //     setBusy(false);
  //   }
  // };

  // const handlePaste = async () => {
  //   try {
  //     const text = await navigator.clipboard.readText();
  //     if (text.trim()) {
  //       setToken(text.trim());
  //       setErr(null);
  //     }
  //   } catch {
  //     setErr(t("login.clipboardError"));
  //   }
  // };

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0c0e12]">
      <main className="grid min-h-[100dvh] grid-cols-1 lg:grid-cols-[1fr_1.04fr]">
        <section className="flex items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <form
            className="flex w-full max-w-[480px] flex-col items-start gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              signIn();
            }}
          >
            <BrandIcon size={64} />

            <div className="flex w-full flex-col gap-3">
              <h1 className="text-2xl font-bold leading-8 text-[#181d27] dark:text-[#f7f7f7]">
                {t("login.welcome")}
              </h1>
              <p className="text-base leading-6 text-[#535862] dark:text-[#94979c]">
                {t("login.welcomeDesc")}
              </p>

              {/* Token-paste login (off)
              <TextField fullWidth>
                <InputGroup variant="secondary">
                  <InputGroup.Input
                    placeholder={t("login.pasteTokenPlaceholder")}
                    type="password"
                    autoComplete="off"
                    data-1p-ignore
                    data-lpignore="true"
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                  />
                  <InputGroup.Suffix>
                    <button
                      type="button"
                      onClick={handlePaste}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-[#535862] transition-colors hover:bg-black/5 hover:text-[#181d27] dark:text-[#94979c] dark:hover:bg-white/5 dark:hover:text-[#f7f7f7]"
                    >
                      <Copy width={14} height={14} />
                      {t("login.paste")}
                    </button>
                  </InputGroup.Suffix>
                </InputGroup>
              </TextField>
              */}
            </div>

            <div className="flex w-full flex-col gap-3">
              {/* Token-paste login (off)
              <Button
                type="submit"
                size="lg"
                fullWidth
                isDisabled={!token.trim() || busy}
                isPending={busy}
              >
                {busy ? (
                  <span className="inline-flex items-center justify-center gap-2">
                    <Spinner size="sm" color="current" />
                    {t("login.checking")}
                  </span>
                ) : (
                  t("login.authenticate")
                )}
              </Button>
              */}

              {err && (
                <Chip color="danger" variant="soft" size="sm">
                  {err}
                </Chip>
              )}

              <Button
                type="submit"
                size="lg"
                fullWidth
                variant="secondary"
                isDisabled={busy || (!supabaseEnabled && !LOCAL_DATA)}
              >
                <span className="inline-flex items-center justify-center gap-2">
                  <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden>
                    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                  </svg>
                  {t("login.withMicrosoft")}
                </span>
              </Button>
            </div>
          </form>
        </section>

        <section className="relative min-h-[220px] overflow-hidden bg-default-100 text-white sm:min-h-[420px] lg:min-h-[520px] lg:rounded-l-[80px]">
          <LoginArtwork />

          {/* Token-paste login (off): step-by-step instructions
          <SlideBackground stepKey={currentStep.key} />

          <div className="absolute inset-x-5 bottom-5 flex items-end justify-center gap-3 sm:inset-x-10 sm:bottom-8 lg:inset-x-14 lg:bottom-14">
            <div
              key={currentStep.key}
              className="auth-caption-in flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:gap-3"
            >
              <span className="inline-flex items-center rounded-full border border-white/40 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm sm:px-3 sm:py-1 sm:text-xs">
                {t("login.stepOf", {
                  current: stepIndex + 1,
                  total: LOGIN_STEPS.length,
                })}
              </span>
              <h2 className="text-lg font-semibold leading-6 text-white sm:text-2xl sm:leading-8">
                {currentStep.title}
              </h2>
              <div className="text-xs font-medium leading-4 text-white sm:text-sm sm:leading-5">
                {currentStep.description}
              </div>
            </div>

            <div className="flex shrink-0 items-start gap-2 sm:gap-4">
              <CarouselArrow
                direction="left"
                label={t("login.prevInstruction")}
                onPress={() => goToStep(-1)}
              />
              <CarouselArrow
                direction="right"
                label={t("login.nextInstruction")}
                onPress={() => goToStep(1)}
              />
            </div>
          </div>
          */}
        </section>
      </main>
    </div>
  );
}

function ProfileInfoScreen({
  me,
  onSaved,
  onLogout,
}: {
  me: Me;
  onSaved: (me: Me) => void;
  onLogout: () => void;
}) {
  const t = useT();
  const [office, setOffice] = useState(me.profile?.office ?? "");
  const [floor, setFloor] = useState(me.profile?.floor ?? "");
  const [building, setBuilding] = useState(me.profile?.building ?? "");
  const [preferredRooms, setPreferredRooms] = useState<string[]>(
    me.profile?.preferred_rooms ?? [],
  );
  // Required on onboarding and deliberately not pre-filled: the user must pick.
  const [lunchBreakEnd, setLunchBreakEnd] = useState("");
  const [options, setOptions] = useState<UserProfileOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const email =
    [me.profile?.email, me.email, me.username].find((value) =>
      Boolean(value && value.includes("@")),
    ) ||
    me.profile?.email ||
    me.email ||
    "";
  const emailUsername =
    me.profile?.email_username ||
    (email.includes("@") ? email.split("@", 1)[0] : "");
  const isCampus = office === "campus";
  const floorOptions =
    options?.floor.filter((item) => item.parentValue === office) ?? [];
  const buildingOptions =
    options?.building.filter((item) => item.parentValue === office) ?? [];
  const preferredRoomOptions =
    options?.preferredRooms.filter((item) => item.parentValue === office) ?? [];
  const canSave = Boolean(office && lunchBreakEnd);
  const { contains } = useFilter({ sensitivity: "base" });

  useEffect(() => {
    const loadOptions = async () => {
      setOptionsLoading(true);
      setErr(null);
      try {
        setOptions(await api.userProfileOptions());
      } catch (e: any) {
        setErr(e.message);
      } finally {
        setOptionsLoading(false);
      }
    };
    loadOptions();
  }, []);

  useEffect(() => {
    if (!isCampus) {
      setFloor("");
      setBuilding("");
    }
  }, [isCampus]);

  const changeOffice = (key: Key | null) => {
    setOffice((key as string) ?? "");
    setPreferredRooms([]);
  };

  const updatePreferredRooms = (keys: readonly Key[]) => {
    setPreferredRooms(keys.map(String).slice(0, 3));
  };

  const removePreferredRoomTags = (keys: Set<Key>) => {
    setPreferredRooms((current) => current.filter((item) => !keys.has(item)));
  };

  const submitProfile = async () => {
    if (!canSave) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await api.updateUserProfile({
        office,
        floor: isCampus ? floor : "",
        building: isCampus ? building : "",
        preferred_rooms: preferredRooms,
        lunch_break_end: lunchBreakEnd,
      });
      onSaved({
        ...me,
        profile: res.profile,
        profileComplete: res.profileComplete,
      });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white dark:bg-[#0c0e12]">
      <main className="grid min-h-[100dvh] grid-cols-1 lg:grid-cols-[1fr_1.04fr]">
        <section className="flex items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <div className="flex w-full max-w-[480px] flex-col items-start gap-6">
            <BrandIcon size={64} />

            {/* Header */}
            <div className="flex w-full flex-col gap-3">
              <h1 className="text-2xl font-bold leading-8 text-[#181d27] dark:text-[#f7f7f7]">
                {t("onboarding.greeting", { name: emailUsername })}
              </h1>
              <p className="text-base leading-6 text-[#535862] dark:text-[#94979c]">
                {t("onboarding.subtitle")}
              </p>
            </div>

            {/* Form */}
            <div className="grid w-full gap-4">
              <Select
                variant="secondary"
                className="flex flex-col gap-2"
                placeholder={t("settings.chooseOffice")}
                selectedKey={office || null}
                onSelectionChange={changeOffice}
                isRequired
                isDisabled={optionsLoading}
              >
                <Label>{t("settings.office")}</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {(options?.office ?? []).map((item) => (
                      <ListBoxItem key={item.value} id={item.value}>
                        {item.label}
                      </ListBoxItem>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>

              <div className="grid grid-cols-[130px_1fr] gap-4">
                <Select
                  variant="secondary"
                  className="flex flex-col gap-2"
                  placeholder={t("settings.chooseFloor")}
                  selectedKey={floor || null}
                  onSelectionChange={(key) => setFloor((key as string) ?? "")}
                  isDisabled={!isCampus || optionsLoading}
                >
                  <Label>{t("settings.floor")}</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {floorOptions.map((item) => (
                        <ListBoxItem key={item.value} id={item.value}>
                          {item.label}
                        </ListBoxItem>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
                <Select
                  variant="secondary"
                  className="flex flex-col gap-2"
                  placeholder={t("settings.chooseBuilding")}
                  selectedKey={building || null}
                  onSelectionChange={(key) =>
                    setBuilding((key as string) ?? "")
                  }
                  isDisabled={!isCampus || optionsLoading}
                >
                  <Label>{t("settings.building")}</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {buildingOptions.map((item) => (
                        <ListBoxItem key={item.value} id={item.value}>
                          {item.label}
                        </ListBoxItem>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>

              <Select
                variant="secondary"
                fullWidth
                className="flex flex-col gap-2"
                placeholder={t("onboarding.chooseLunchBreak")}
                selectedKey={lunchBreakEnd || null}
                onSelectionChange={(key) => setLunchBreakEnd((key as string) ?? "")}
                isRequired
                isDisabled={optionsLoading}
              >
                <Label>{t("settings.lunchBreak")}</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {LUNCH_END_OPTIONS.map((end) => (
                      <ListBoxItem key={end} id={end} textValue={`12:00 - ${end}`}>
                        12:00 - {end}
                      </ListBoxItem>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>

              <Autocomplete<UserProfileOption, "multiple">
                variant="secondary"
                fullWidth
                className="flex flex-col gap-2 [&_.autocomplete__trigger]:w-full"
                placeholder={t("onboarding.preferredRoomsPlaceholder")}
                selectionMode="multiple"
                value={preferredRooms}
                onChange={updatePreferredRooms}
                isDisabled={!office || optionsLoading}
              >
                <Label>{t("settings.preferredRooms")}</Label>
                <Autocomplete.Trigger>
                  <Autocomplete.Value>
                    {({ defaultChildren, isPlaceholder, state }) => {
                      if (isPlaceholder || state.selectedItems.length === 0) {
                        return defaultChildren;
                      }

                      const selectedItemKeys = state.selectedItems.map(
                        (item) => item.key,
                      );

                      return (
                        <TagGroup
                          size="sm"
                          variant="surface"
                          onRemove={removePreferredRoomTags}
                        >
                          <TagGroup.List>
                            {selectedItemKeys.map((selectedItemKey) => {
                              const item = preferredRoomOptions.find(
                                (room) =>
                                  room.value === String(selectedItemKey),
                              );

                              if (!item) return null;

                              return (
                                <Tag key={item.value} id={item.value}>
                                  {item.label}
                                </Tag>
                              );
                            })}
                          </TagGroup.List>
                        </TagGroup>
                      );
                    }}
                  </Autocomplete.Value>
                  <Autocomplete.ClearButton />
                  <Autocomplete.Indicator />
                </Autocomplete.Trigger>
                <Autocomplete.Popover className="max-h-[248px] w-[var(--trigger-width)] overflow-y-auto">
                  <Autocomplete.Filter filter={contains}>
                    <div className="w-full px-2 py-2">
                      <SearchField
                        autoFocus
                        aria-label={t("settings.preferredRooms")}
                        name="search"
                        variant="secondary"
                        fullWidth
                      >
                        <SearchField.Group>
                          <SearchField.SearchIcon />
                          <SearchField.Input placeholder={t("onboarding.preferredRoomsPlaceholder")} />
                          <SearchField.ClearButton />
                        </SearchField.Group>
                      </SearchField>
                    </div>
                    <ListBox
                      className="max-h-[200px] overflow-y-auto"
                      renderEmptyState={() => (
                        <EmptyState>{t("settings.noResults")}</EmptyState>
                      )}
                    >
                      {preferredRoomOptions.map((item) => (
                        <ListBoxItem
                          key={item.value}
                          id={item.value}
                          textValue={item.label}
                          isDisabled={
                            preferredRooms.length >= 3 &&
                            !preferredRooms.includes(item.value)
                          }
                        >
                          {item.label}
                          <ListBoxItem.Indicator />
                        </ListBoxItem>
                      ))}
                    </ListBox>
                  </Autocomplete.Filter>
                </Autocomplete.Popover>
              </Autocomplete>

              {err && (
                <Chip
                  color="danger"
                  variant="soft"
                  size="sm"
                  className="self-start"
                >
                  {err}
                </Chip>
              )}
            </div>

            {/* Buttons */}
            <div className="flex w-full items-center justify-center gap-2">
              <Button
                variant="tertiary"
                className="flex-1 rounded-full"
                onPress={onLogout}
                isDisabled={busy}
              >
                {t("common.cancel")}
              </Button>
              <Button
                className="flex-1 rounded-full"
                isDisabled={!canSave || optionsLoading}
                isPending={busy}
                onPress={submitProfile}
              >
                {t("common.saveShort")}
              </Button>
            </div>
          </div>
        </section>

        <section className="relative min-h-[200px] overflow-hidden bg-default-100 sm:min-h-[360px] lg:min-h-[520px] lg:rounded-l-[80px]">
          <img
            src="/auth/vng-campus.webp"
            alt="VNG Corporation campus"
            className="absolute inset-0 h-full w-full object-cover object-center lg:rounded-l-[80px]"
          />
        </section>
      </main>
    </div>
  );
}

// Title shown in the mobile top bar for each view — on desktop the sidebar's
// highlighted row plays this role, so the bar only exists below `lg`.
const MOBILE_TITLE_KEY: Record<View, TranslationKey> = {
  browse: "sidebar.browseRooms",
  chat: "sidebar.chat",
  roomScout: "sidebar.roomScout",
  roomWiki: "sidebar.roomWiki",
  bookingHistory: "sidebar.bookingHistory",
  settings: "sidebar.settings",
  dashboard: "sidebar.dashboard",
};

export default function Home() {
  const t = useT();
  const { setTheme } = useTheme();
  const { setLanguage } = useLanguage();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false);
  // Seed the initial view + thread from the current URL so a deep link / hard
  // refresh lands on the right screen. usePathname() is stable across the
  // server and first client render, so this won't cause a hydration mismatch.
  const pathname = usePathname();
  const initialRoute = useRef(parseRoute(pathname)).current;
  const [view, setView] = useState<View>(initialRoute.view);
  const [recapOpen, setRecapOpen] = useState(() => isRecapPath(pathname));
  // Off-canvas sidebar state — only meaningful below `lg`, where the shell
  // collapses from two panes to one and the sidebar becomes a drawer.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState<ScheduleResponse | null>(null);
  // Warm the browser cache with every bookable room's photo once the grid has
  // loaded, so the booking modal banner appears without a visible load.
  useEffect(() => {
    if (data?.rooms) prefetchRoomThumbs(data.rooms.map((r) => r.thumbnail_link));
  }, [data?.rooms]);
  const [dayIndex, setDayIndex] = useState(0);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  // Drives the sidebar's Recents skeleton: true until the first thread fetch
  // settles, so we show placeholders instead of the "no chats" empty state.
  const [chatThreadsLoading, setChatThreadsLoading] = useState(true);
  const [scoutingActive, setScoutingActive] = useState(false);
  const [profileOptions, setProfileOptions] = useState<UserProfileOptions | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    initialRoute.threadId,
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Unsaved-changes guard for the Settings screen. `settingsDirty` is reported
  // by SettingsScreen; `pendingNav` holds the navigation to run if the user
  // confirms leaving; `settingsDiscardRef` reverts the form (and live theme).
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [pendingNav, setPendingNav] = useState<(() => void) | null>(null);
  const [leaveSaving, setLeaveSaving] = useState(false);
  const settingsDiscardRef = useRef<(() => void) | null>(null);
  const settingsSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  // When the last availability fetch was kicked off. Lets the browse tab decide
  // whether returning to it needs an immediate catch-up fetch or whether the
  // grid is still within one poll period of fresh.
  const lastScheduleLoadRef = useRef(0);
  // Frozen browse column order. Owned here so it survives a mid-refresh remount
  // of BrowseRooms (e.g. the grid briefly emptying during a background refresh)
  // yet is cleared whenever the user leaves the browse tab, so coming back
  // re-sorts. It only stays put while the user remains on browse.
  const browseOrderRef = useRef<Map<string, string[]>>(new Map());
  useEffect(() => {
    if (view !== "browse") browseOrderRef.current.clear();
  }, [view]);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  // Run a navigation, but if there are unsaved Settings changes, stash it and
  // surface the confirm modal instead.
  const guardNav = (action: () => void) => {
    if (view === "settings" && settingsDirty) {
      setPendingNav(() => action);
      return;
    }
    action();
  };
  const requestView = (next: View) => {
    if (next === view) return;
    guardNav(() => setView(next));
  };
  // Handle in-app markdown links from the chat bot (e.g. "/room-scout") by
  // switching the active view in place instead of opening a new browser tab.
  const handleChatNavigate = (href: string) => {
    const path = href.split(/[?#]/)[0];
    if (!path.startsWith("/")) return;
    if (isRecapPath(path)) {
      setRecapOpen(true);
      return;
    }
    const { view: nextView, threadId } = parseRoute(path);
    guardNav(() => {
      setActiveThreadId(threadId);
      setView(nextView);
    });
  };
  // "Save and leave": persist the Settings form, then run the stashed
  // navigation only if the save succeeded (otherwise keep the user on Settings
  // so they can fix the error).
  const saveAndLeave = async () => {
    setLeaveSaving(true);
    try {
      const ok = (await settingsSaveRef.current?.()) ?? false;
      if (!ok) return;
      setSettingsDirty(false);
      pendingNav?.();
      setPendingNav(null);
    } finally {
      setLeaveSaving(false);
    }
  };
  const cancelLeave = () => setPendingNav(null);
  const isAdmin = me?.profile?.role === "admin";
  // The recap is desktop only (Tailwind lg): smaller screens never load or open it.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  // Loaded up front: the recap is only offered to people who have met somewhere
  // this year. If it can't be loaded, it simply isn't offered.
  const [recap, setRecap] = useState<Recap | null>(null);
  const recapOwner = isDesktop ? me?.profile?.email : undefined;
  useEffect(() => {
    setRecap(null);
    if (!recapOwner) return;
    let active = true;
    api
      .recap2026()
      .then((r) => active && r.bookings > 0 && setRecap(r))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [recapOwner]);
  // Without it (say, the table is missing) the recap opens without the rating.
  const [recapRating, setRecapRating] = useState<RatingState | null>(null);
  const hasRecap = recap !== null;
  useEffect(() => {
    setRecapRating(null);
    if (!hasRecap) return;
    let active = true;
    api
      .rating("recap", "2026")
      .then((r) => active && setRecapRating(r))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hasRecap, recapOwner]);
  const recapRatingProps = useMemo(
    () =>
      recapRating && {
        ...recapRating,
        save: async (score: number) => {
          const next = await api.submitRating("recap", "2026", score);
          setRecapRating(next);
          return next;
        },
      },
    [recapRating],
  );
  const canEnterBooking = Boolean(
    me?.authenticated && me.profileComplete !== false,
  );
  // Room list (Campus rooms + campus map) is open to every signed-in user.
  const canSeeRoomWiki = canEnterBooking;

  // Mirror the active view/thread into the URL. We only sync once the user is
  // past auth/profile gating (those screens own the URL otherwise). The first
  // reconciliation uses replaceState (e.g. "/" -> "/browse") so it doesn't add
  // a spurious history entry; later changes pushState so Back works.
  const urlSyncedRef = useRef(false);
  useEffect(() => {
    if (!canEnterBooking) return;
    const target = routeForView(view, activeThreadId);
    // The dashboard keeps its own sub-tab in /dashboard/<tab>.
    const onTarget =
      window.location.pathname === target ||
      (view === "dashboard" && window.location.pathname.startsWith("/dashboard/"));
    if (onTarget) {
      urlSyncedRef.current = true;
      return;
    }
    const method = urlSyncedRef.current ? "pushState" : "replaceState";
    window.history[method](window.history.state, "", target);
    urlSyncedRef.current = true;
  }, [view, activeThreadId, canEnterBooking]);

  // Keep state in sync when the user navigates with the browser Back/Forward
  // buttons. (This bypasses the unsaved-Settings guard; acceptable for now.)
  useEffect(() => {
    const onPopState = () => {
      const next = parseRoute(window.location.pathname);
      setView(next.view);
      setActiveThreadId(next.threadId);
      setRecapOpen(isRecapPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const showSessionExpiredModal = useCallback(() => {
    setSessionExpiredOpen(true);
    setError(null);
  }, []);

  // Send any route (including a deep-linked one) back to the empty "/" login
  // route on sign-out, so the address bar never lingers on a now-inaccessible
  // in-app path. Resetting the sync guard makes the next login reconcile the
  // URL with replaceState instead of pushing a spurious history entry.
  const resetToLoginRoute = () => {
    setView("chat");
    setActiveThreadId(null);
    urlSyncedRef.current = false;
    if (window.location.pathname !== "/") {
      window.history.replaceState(window.history.state, "", "/");
    }
  };

  const handleSessionExpiredLogin = async () => {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    if (supabase) await api.signOut();
    clearBookingHistoryCache();
    clearRoomScoutCache();
    clearChatMessagesCache();
    setSessionExpiredOpen(false);
    setMe({ authenticated: false });
    setData(null);
    setChatThreads([]);
    resetToLoginRoute();
  };

  const refreshMe = useCallback(async () => {
    // /api/auth/me can 401 transiently on a cold load: the stored Supabase access
    // token has lapsed and its refresh round-trip hasn't landed yet, so the request
    // goes out with a stale (or no) bearer. Flipping straight to `authenticated:
    // false` there is what made the app bounce to the login screen and then snap
    // back to home a moment later, once TOKEN_REFRESHED arrived.
    //
    // So on failure, ask Supabase whether it still holds a session — getSession()
    // forces the pending refresh — and if it does, stay on the loading skeleton and
    // try again instead of rendering login. Bounded, so a genuinely dead session
    // still reaches the login screen quickly and can never hang here.
    for (let attempt = 0; ; attempt++) {
      try {
        setMe(await api.me());
        setLoading(false);
        return;
      } catch {
        const recoverable = supabase
          ? Boolean((await supabase.auth.getSession()).data.session)
          : false;
        if (!recoverable || attempt >= ME_RETRY_ATTEMPTS) {
          setMe({ authenticated: false });
          setLoading(false);
          return;
        }
        await new Promise((r) => setTimeout(r, ME_RETRY_DELAY_MS));
      }
    }
  }, []);

  // Initial auth check (covers the manual-token cookie session).
  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  // Theme is a per-user preference: while signed in, the profile's saved theme
  // is the source of truth. While signed out, ignore any lingering stored
  // choice and follow the OS so the pre-login screens match the system
  // appearance. (ThemeProvider keeps the value in localStorage + on <html>.)
  useEffect(() => {
    if (!me) return;
    if (me.authenticated) {
      if (me.profile?.theme) setTheme(me.profile.theme);
      if (me.profile?.language) setLanguage(me.profile.language);
    } else {
      setTheme("system");
    }
  }, [me, setTheme, setLanguage]);

  // Latest authenticated flag, read (not depended on) inside the auth-state
  // listener so it can tell a routine hourly refresh from one that should
  // un-stick the login screen — without re-subscribing on every `me` change.
  const authedRef = useRef(false);
  authedRef.current = Boolean(me?.authenticated);

  // POST /api/auth/link của lần OAuth vừa rồi còn đang chạy. Chỉ luồng "đăng nhập
  // hộ Mini App" dưới đây cần biết: tài khoản đã link từ trước thì graphLinked đã
  // là true ngay lần fetch /api/auth/me đầu, nếu đá về Mini App lúc đó thì
  // /api/auth/link (bước ghi lại user_profiles.phone) có thể chưa xong → Mini App
  // tra SĐT vẫn không thấy → rơi lại màn chặn.
  const [linkPending, setLinkPending] = useState(false);

  // Supabase OAuth flow (only when configured).
  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!session) return;
        // Supabase exposes the Microsoft refresh token only right after OAuth, and
        // keeps it on the stored session only until the first background refresh.
        // Storing it is what lets the backend mint Graph tokens by itself, so it
        // retries rather than being fire-and-forget (see lib/linkMicrosoft.ts).
        const refreshToken = session.provider_refresh_token;
        const providerToken = session.provider_token;
        if (refreshToken) {
          setLinkPending(true);
          // Deferred out of the callback on purpose: Supabase holds its auth lock
          // while running listeners, and api.link -> req() reaches back into the
          // auth client. Keeping the callback synchronous also stops a slow POST
          // from delaying the refreshMe() below.
          setTimeout(() => {
            void linkMicrosoft(refreshToken, providerToken).then((ok) => {
              setLinkPending(false);
              if (ok) refreshMe(); // pick up graphLinked / tokenExpiresAt
            });
          }, 0);
        }
        // Skip the full re-fetch on a routine background token refresh — UNLESS
        // the UI is currently on the login screen. That happens when the initial
        // mount ran with an expired JWT (bounced to login) and Supabase then
        // silently refreshed it: without this, the freshly-valid session would
        // never be picked up and the user would stay stuck on login after F5.
        if (event !== "TOKEN_REFRESHED" || !authedRef.current) refreshMe();
      },
    );
    return () => sub.subscription.unsubscribe();
  }, [refreshMe]);

  // Safety net for a link that never landed. `graphLinked === false` means the
  // backend has no Microsoft refresh token for this account, so it can't mint Graph
  // tokens — bookings 401 and the availability job starves. Supabase still holds
  // the token on the stored session for about an hour after OAuth, so re-send it
  // instead of making the user sign in again. Deps are primitives, so a failed
  // attempt doesn't loop: it only re-runs once graphLinked actually flips.
  useEffect(() => {
    if (!supabase || !me?.authenticated || me.graphLinked !== false) return;
    let cancelled = false;
    void relinkFromStoredSession().then((ok) => {
      if (ok && !cancelled) refreshMe();
    });
    return () => {
      cancelled = true;
    };
  }, [me?.authenticated, me?.graphLinked, refreshMe]);

  // Đăng nhập hộ Zalo Mini App: Mini App mở trang này trong webview kèm ?zma=1.
  // Chỉ hiện màn "đăng nhập thành công" khi đã liên kết xong — graphLinked=true
  // nghĩa là backend đã có Microsoft refresh token + SĐT cho tài khoản này, tức
  // Mini App tra SĐT sẽ ra. `linkPending` chặn trường hợp tài khoản link từ
  // trước: graphLinked đã true ngay lần fetch đầu trong khi POST /api/auth/link
  // (bước ghi lại phone) còn đang chạy.
  // Mở web bình thường (không có tham số) thì cờ = false → không đổi gì.
  const showZmaReturn = Boolean(
    isZaloMiniAppFlow() &&
      !linkPending &&
      me?.authenticated &&
      me.graphLinked === true,
  );

  const loadSchedule = useCallback(async (opts?: { force?: boolean }) => {
    // Stamped before the round-trip, not after, so a fetch already in flight
    // still counts as "just loaded" for the browse-tab catch-up check below.
    lastScheduleLoadRef.current = Date.now();
    setRefreshing(true);
    setError(null);
    try {
      // Read from the cached availability table (refreshed by a background job, and
      // of querying Graph live. Fall back to a live Graph query when the cache
      // isn't available (e.g. manual-token dev mode without Supabase → 503).
      // force=true bypasses the server's calendar-sync throttle. Passed by the
      // explicit refresh button and by the post-booking retries; background polls
      // leave it off so a tab left open doesn't re-read Graph every minute.
      try {
        setData(await api.availability(RANGE_DAYS, undefined, opts?.force));
      } catch (e: any) {
        if (e.message === "UNAUTHENTICATED") throw e;
        setData(await api.schedule(RANGE_DAYS));
      }
    } catch (e: any) {
      setError(
        e.message === "UNAUTHENTICATED"
          ? t("session.expiredToast")
          : e.message,
      );
      if (e.message === "UNAUTHENTICATED") {
        setMe({ authenticated: false });
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (canEnterBooking) loadSchedule();
  }, [canEnterBooking, loadSchedule]);

  useEffect(() => {
    if (!canEnterBooking || view !== "browse") return;

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") loadSchedule();
    };

    // Arriving on browse from another tab: the interval below only fires a full
    // period from now, so without this the grid would show data as stale as the
    // time spent away. Skipped right after the initial mount load (and on a
    // quick tab bounce), where the grid is already within one period of fresh.
    if (
      document.visibilityState === "visible" &&
      Date.now() - lastScheduleLoadRef.current >= BROWSE_REFRESH_INTERVAL_MS
    ) {
      loadSchedule();
    }

    const interval = window.setInterval(
      refreshWhenVisible,
      BROWSE_REFRESH_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [canEnterBooking, loadSchedule, view]);

  const loadChatThreads = useCallback(async () => {
    setChatThreadsLoading(true);
    try {
      const res = await api.chatThreads();
      setChatThreads(res.threads);
    } catch {
      setChatThreads([]);
    } finally {
      setChatThreadsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canEnterBooking) loadChatThreads();
  }, [canEnterBooking, loadChatThreads]);

  useEffect(() => {
    if (!canEnterBooking) return;
    api.userProfileOptions()
      .then(setProfileOptions)
      .catch(() => setProfileOptions(null));
  }, [canEnterBooking]);

  // Track whether the user currently has an active Room Scout so the sidebar can
  // show a blinking indicator next to the Room Scout tab. Exposed as a callback
  // so it can be re-run after the chat bot enables a scout (no reload needed).
  const refreshScoutStatus = useCallback(() => {
    if (!canEnterBooking) return;
    api.roomScouts()
      .then((res) => setScoutingActive(res.scouts.some((s) => s.status === "active")))
      .catch(() => setScoutingActive(false));
  }, [canEnterBooking]);
  useEffect(() => {
    refreshScoutStatus();
  }, [refreshScoutStatus]);
  // The bot enabled or cancelled a scout from chat: re-sync the sidebar dot now,
  // and drop the RoomScout cache so opening that tab reflects the change at once.
  const handleScoutChanged = useCallback(() => {
    clearRoomScoutCache();
    refreshScoutStatus();
  }, [refreshScoutStatus]);

  useEffect(() => {
    if (!canEnterBooking) return;
    if (sessionExpiredOpen) return;

    const touch = async () => {
      try {
        await api.touchUserActivity();
      } catch (e: any) {
        if (e?.message === "UNAUTHENTICATED") {
          showSessionExpiredModal();
        }
      }
    };
    const touchWhenVisible = () => {
      if (document.visibilityState === "visible") touch();
    };

    touch();
    const interval = window.setInterval(touchWhenVisible, 60_000);
    window.addEventListener("focus", touch);
    document.addEventListener("visibilitychange", touchWhenVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", touch);
      document.removeEventListener("visibilitychange", touchWhenVisible);
    };
  }, [canEnterBooking, sessionExpiredOpen, showSessionExpiredModal]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    if (supabase) await api.signOut();
    clearBookingHistoryCache();
    clearRoomScoutCache();
    clearChatMessagesCache();
    setSessionExpiredOpen(false);
    setMe({ authenticated: false });
    setData(null);
    setChatThreads([]);
    resetToLoginRoute();
  };

  const handleRenameThread = async (threadId: string, title: string) => {
    try {
      const res = await api.renameChatThread(threadId, title);
      setChatThreads((threads) =>
        threads.map((thread) => (thread.id === threadId ? res.thread : thread)),
      );
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await api.deleteChatThread(threadId);
      deleteCachedChatThread(threadId);
      setChatThreads((threads) =>
        threads.filter((thread) => thread.id !== threadId),
      );
      // After deleting, drop back to the default chat hero UI.
      guardNav(() => {
        setActiveThreadId(null);
        setView("chat");
      });
      toast.success(t("chat.deleted"), {
        description: t("chat.deletedDesc"),
      });
    } catch (e: any) {
      setError(e.message);
      toast.danger(t("chat.deleteFailed"), {
        description:
          e.message === "UNAUTHENTICATED"
            ? t("chat.deleteFailedAuth")
            : t("chat.deleteFailedGeneric"),
      });
      throw e;
    }
  };

  if (loading) {
    if (initialRoute.view === "browse") {
      return (
        <TokenExpiryProvider fallbackExpiresAt={null}>
          <div className="flex h-[100dvh] gap-0 overflow-hidden bg-[#f0f0f1] p-0 dark:bg-[#13161b] lg:gap-2 lg:p-2">
            <aside className="hidden w-[280px] shrink-0 flex-col rounded-2xl bg-white p-4 shadow-sm dark:bg-[#0c0e12] lg:flex">
              <div className="mb-8 flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-default" />
                <div className="h-5 w-28 animate-pulse rounded-full bg-default" />
              </div>
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-10 animate-pulse rounded-full bg-default"
                  />
                ))}
              </div>
              <div className="mt-auto h-12 animate-pulse rounded-full bg-default" />
            </aside>
            <main className="min-w-0 flex-1 overflow-hidden bg-white shadow-sm dark:bg-[#0c0e12] lg:rounded-2xl">
              <BrowseRooms
                data={buildBrowsePlaceholderData()}
                dayIndex={dayIndex}
                setDayIndex={(fn) => setDayIndex((n) => fn(n))}
                refreshing={false}
                onRefresh={() => {}}
                loadingRooms
                roomCountsByOffice={ROOM_LAYOUT_COUNTS_BY_OFFICE}
              />
            </main>
          </div>
        </TokenExpiryProvider>
      );
    }

    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-3">
        <Spinner />
        <span className="text-sm text-default-500">{t("common.loading")}</span>
      </div>
    );
  }

  const sessionExpiredModal = sessionExpiredOpen ? (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#0c0e12]">
        <h2 className="text-lg font-semibold text-default-900">
          {t("session.title")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-default-600">
          {t("session.body")}
        </p>
        <Button
          className="mt-6 w-full rounded-full"
          onPress={handleSessionExpiredLogin}
        >
          {t("session.loginAgain")}
        </Button>
      </div>
    </div>
  ) : null;

  const unsavedChangesModal = pendingNav ? (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && cancelLeave()}
    >
      <div className="w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#0c0e12]">
        <h2 className="text-lg font-semibold text-default-900">
          {t("unsaved.title")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-default-600">
          {t("unsaved.body")}
        </p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <Button
            variant="tertiary"
            className="rounded-full"
            onPress={cancelLeave}
            isDisabled={leaveSaving}
          >
            {t("unsaved.stay")}
          </Button>
          <Button
            className="rounded-full"
            onPress={saveAndLeave}
            isPending={leaveSaving}
          >
            {t("unsaved.saveAndLeave")}
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  // Xong việc của luồng Mini App: đã liên kết Microsoft + SĐT nên web không cần
  // hiện gì thêm (kể cả màn khai báo thông tin cá nhân — Mini App có màn riêng),
  // chỉ nhắc user đóng webview để quay lại.
  if (showZmaReturn) return <ZaloReturnScreen />;

  if (!me?.authenticated) {
    return (
      <>
        <LoginScreen onAuthed={refreshMe} />
        {sessionExpiredModal}
      </>
    );
  }

  if (me.profileComplete === false) {
    return (
      <>
        <ProfileInfoScreen me={me} onSaved={setMe} onLogout={handleLogout} />
        {sessionExpiredModal}
      </>
    );
  }

  return (
    <TokenExpiryProvider
      fallbackExpiresAt={me.tokenExpiresAt}
      autoRefresh={me.graphLinked === true}
      onExpired={showSessionExpiredModal}
    >
    <div className="flex h-[100dvh] gap-0 overflow-hidden bg-[#f0f0f1] p-0 dark:bg-[#13161b] lg:gap-2 lg:p-2">
      <Sidebar
        open={sidebarOpen}
        onClose={closeSidebar}
        view={view}
        onChange={requestView}
        username={me.username}
        onLogout={handleLogout}
        scoutingActive={scoutingActive}
        showRoomWiki={canSeeRoomWiki}
        showDashboard={isAdmin}
        showRecap={recap !== null}
        recapOpen={recap !== null && recapOpen}
        onOpenRecap={() => setRecapOpen(true)}
        chatThreads={chatThreads}
        chatThreadsLoading={chatThreadsLoading}
        activeThreadId={activeThreadId}
        onNewChat={() =>
          guardNav(() => {
            setView("chat");
            setActiveThreadId(null);
          })
        }
        onSelectThread={(threadId) =>
          guardNav(() => {
            setView("chat");
            setActiveThreadId(threadId);
          })
        }
        onPrefetchThread={prefetchChatThread}
        onRenameThread={handleRenameThread}
        onDeleteThread={handleDeleteThread}
      />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-white shadow-sm dark:bg-[#0c0e12] lg:rounded-2xl">
        {/* Mobile top bar — the only way back to the nav once the sidebar is
            off-canvas. Hidden from `lg` up, where the sidebar is always on. */}
        <div className="flex shrink-0 items-center gap-2 border-b border-[color:var(--separator)] px-3 py-2 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label={t("sidebar.openMenu")}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#18181b] transition-colors hover:bg-[#f5f5f5] dark:text-[#f7f7f7] dark:hover:bg-[#22262f]"
          >
            <Bars width={18} height={18} />
          </button>
          <span className="truncate text-base font-semibold text-[#18181b] dark:text-[#f7f7f7]">
            {t(MOBILE_TITLE_KEY[view])}
          </span>
          {view === "chat" && activeThreadId && (
            <button
              type="button"
              onClick={() =>
                guardNav(() => {
                  setView("chat");
                  setActiveThreadId(null);
                })
              }
              aria-label={t("sidebar.newChat")}
              className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-full text-[#18181b] transition-colors hover:bg-[#f5f5f5] dark:text-[#f7f7f7] dark:hover:bg-[#22262f]"
            >
              <PencilToSquare width={18} height={18} />
            </button>
          )}
        </div>

        {error && (
          <div className="border-b border-danger-200 bg-danger-50 px-6 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <div className="min-h-0 flex-1">
          {view === "bookingHistory" ? (
            <BookingHistory />
          ) : view === "dashboard" && isAdmin ? (
            <AdminDashboard />
          ) : view === "roomWiki" && canSeeRoomWiki ? (
            <RoomWiki buildingOptions={profileOptions?.building ?? []} />
          ) : view === "roomScout" ? (
            <RoomScout
              userName={
                me.profile?.email_username ||
                ([me.profile?.email, me.email, me.username]
                  .find((value) => value?.includes("@"))
                  ?.split("@", 1)[0] ??
                  me.username ??
                  "")
              }
              userOffice={me.profile?.office}
              userLunchEnd={me.profile?.lunch_break_end}
              officeOptions={profileOptions?.office ?? []}
              roomThumbnails={(data?.rooms ?? [])
                .map((r) => r.thumbnail_link)
                .filter((t): t is string => Boolean(t))}
              onActiveChange={setScoutingActive}
            />
          ) : view === "settings" ? (
            <SettingsScreen
              me={me}
              onSaved={setMe}
              onDirtyChange={setSettingsDirty}
              discardRef={settingsDiscardRef}
              saveRef={settingsSaveRef}
            />
          ) : view === "chat" ? (
            <ChatPanel
              threadId={activeThreadId}
              onThreadSelected={setActiveThreadId}
              onThreadsChanged={setChatThreads}
              onRefresh={loadSchedule}
              onNavigate={handleChatNavigate}
              onScoutChanged={handleScoutChanged}
              userRole={me.profile?.role}
              userDomain={
                me.profile?.email_username ||
                ([me.profile?.email, me.email, me.username]
                  .find((value) => value?.includes("@"))
                  ?.split("@", 1)[0] ??
                  "")
              }
            />
          ) : !data ? (
            <BrowseRooms
              data={buildBrowsePlaceholderData()}
              dayIndex={dayIndex}
              setDayIndex={(fn) => setDayIndex((n) => fn(n))}
              refreshing={refreshing}
              onRefresh={loadSchedule}
              userOffice={me.profile?.office}
              userBuilding={me.profile?.building}
              userFloor={me.profile?.floor}
              userDomain={
                me.profile?.email_username ||
                ([me.profile?.email, me.email, me.username]
                  .find((value) => value?.includes("@"))
                  ?.split("@", 1)[0] ??
                  "")
              }
              preferredRooms={me.profile?.preferred_rooms ?? []}
              loadingRooms
              roomCountsByOffice={ROOM_LAYOUT_COUNTS_BY_OFFICE}
              orderStore={browseOrderRef.current}
            />
          ) : !data?.rooms.length ? (
            <div className="flex h-full items-center justify-center text-default-500">
              {t("browse.noMeetingRooms")}
            </div>
          ) : (
            <BrowseRooms
              data={data}
              dayIndex={dayIndex}
              setDayIndex={(fn) => setDayIndex((n) => fn(n))}
              refreshing={refreshing}
              onRefresh={loadSchedule}
              userOffice={me.profile?.office}
              userBuilding={me.profile?.building}
              userFloor={me.profile?.floor}
              userDomain={
                me.profile?.email_username ||
                ([me.profile?.email, me.email, me.username]
                  .find((value) => value?.includes("@"))
                  ?.split("@", 1)[0] ??
                  "")
              }
              preferredRooms={me.profile?.preferred_rooms ?? []}
              orderStore={browseOrderRef.current}
            />
          )}
        </div>
      </main>
      {sessionExpiredModal}
      {unsavedChangesModal}
      {/* Unmounted with the recap itself, so a modal can never outlive it. */}
      {recap && (
        <RecapOverlay open={recapOpen} onClose={() => setRecapOpen(false)}>
          <Recap2026Deck
            data={recap}
            rating={recapRatingProps}
            name={
              me.profile?.email_username ||
              (me.profile?.email ?? me.email ?? me.username ?? "").split("@", 1)[0]
            }
          />
        </RecapOverlay>
      )}
    </div>
    </TokenExpiryProvider>
  );
}
