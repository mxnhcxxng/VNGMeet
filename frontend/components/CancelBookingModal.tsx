"use client";

import { useEffect } from "react";
import { Button } from "@heroui/react";
import { Calendar, Clock } from "@gravity-ui/icons";
import type { Booking, Room } from "@/lib/api";
import { roomFlag } from "@/lib/roomFlags";
import { useT } from "@/app/providers";
import { RoomBannerChips, roomChipInfo } from "./RoomBannerChips";
import { RoomThumb } from "./RoomThumb";

// Confirmation before canceling a booking. Same look as EditBookingModal: room
// photo banner with the details below, a bottom sheet on phones.
export function CancelBookingModal({
  booking,
  room,
  dateLabel,
  loading,
  error,
  onClose,
  onConfirm,
}: {
  booking: Booking;
  room?: Room | null; // photo + chips on the banner (when known)
  dateLabel: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const roomName = booking.room_name || booking.room_email;
  const flag = roomFlag(booking.room_name);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cancel-booking-title"
        aria-describedby="cancel-booking-desc"
        className="flex max-h-[92dvh] w-full flex-col gap-5 overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl dark:bg-[#0c0e12] sm:max-w-[460px] sm:rounded-2xl"
      >
        <div className="relative h-[180px] w-full shrink-0 overflow-hidden rounded-lg bg-default-100">
          <RoomThumb src={room?.thumbnail_link} alt={roomName} />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent from-20% to-black/90" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4">
            <p className="text-xl font-bold leading-7 text-white">
              {flag && <span className="mr-2">{flag}</span>}
              {roomName}
            </p>
            {room && <RoomBannerChips info={roomChipInfo(room)} />}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h2
            id="cancel-booking-title"
            className="text-xl font-bold leading-7 text-[#181d27] dark:text-[#f7f7f7]"
          >
            {t("bh.cancelTitle")}
          </h2>
          <p
            id="cancel-booking-desc"
            className="text-sm text-[#71717a] dark:text-[#94979c]"
          >
            {booking.booking_type === "scheduled"
              ? t("bh.cancelScheduledDesc")
              : t("bh.cancelInstantDesc")}
          </p>
        </div>

        <div className="flex flex-col gap-2 rounded-xl bg-[var(--default)] px-4 py-3 text-sm text-[#181d27] dark:text-[#f7f7f7]">
          {booking.subject && (
            <p className="break-words font-semibold">{booking.subject}</p>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums">
            <span className="flex items-center gap-2">
              <Calendar
                width={16}
                height={16}
                className="shrink-0 text-[var(--accent)]"
              />
              {dateLabel}
            </span>
            <span className="flex items-center gap-2">
              <Clock
                width={16}
                height={16}
                className="shrink-0 text-[var(--accent)]"
              />
              {booking.start_time} – {booking.end_time}
            </span>
          </div>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex items-center gap-2">
          <Button
            autoFocus
            variant="tertiary"
            className="flex-1 rounded-full"
            onPress={onClose}
            isDisabled={loading}
          >
            {t("bh.keepBooking")}
          </Button>
          <Button
            variant="danger"
            className="flex-1 rounded-full"
            onPress={onConfirm}
            isPending={loading}
          >
            {t("bh.cancelBooking")}
          </Button>
        </div>
      </div>
    </div>
  );
}
