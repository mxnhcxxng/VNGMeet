"use client";

import type { ReactNode } from "react";
import { Chip } from "@heroui/react";
import { Persons } from "@gravity-ui/icons";
import type { CapacitySize, Room } from "@/lib/api";
import { useT } from "@/app/providers";
import { NoTvIcon } from "./NoTvIcon";

// Descriptive labels for the building code shown on the booking modal's venue
// chip. Falls back to the raw building value for unmapped codes.
const VENUE_LABEL: Record<string, string> = {
  V1: "V1 (VNGGames, Zalo, GreenNode)",
  V2: "V2 (ZaloPay)",
};

function venueLabel(building?: string) {
  if (!building) return undefined;
  const key = building.trim();
  return VENUE_LABEL[key] ?? building;
}

// Cỡ sức chứa: ưu tiên `capacity_size` từ BE (nguồn sự thật), chỉ suy ra từ số
// `capacity` khi cột thiếu — cùng thứ tự với backend (_effective_capacity_size).
export function capacitySize(room: Room): CapacitySize | null {
  if (room.capacity_size) return room.capacity_size;
  if (typeof room.capacity === "number") {
    if (room.capacity <= 4) return "small";
    if (room.capacity <= 8) return "medium";
    return "large";
  }
  return null;
}

// Capacity chip shows a headcount range next to a people icon (e.g. "5-8"),
// mapped from the room's capacity_size band.
export const CAPACITY_RANGE: Record<CapacitySize, string> = {
  small: "≤4",
  medium: "5-8",
  large: "9+",
};

export interface RoomChipInfo {
  capacitySize?: CapacitySize; // small | medium | large → capacity chip
  noTv?: boolean; // room has no TV → "No TV" chip
  floor?: string; // floor label → "Floor {n}" chip
  location?: string; // building / zone group → location chip
}

export function roomChipInfo(room: Room): RoomChipInfo {
  return {
    capacitySize: capacitySize(room) ?? undefined,
    noTv: room.has_tv === false,
    floor: room.floor,
    location: venueLabel(room.building),
  };
}

type BannerChip = {
  label: string;
  variant: "primary" | "secondary";
  icon: ReactNode;
};

/**
 * Room chips over the photo in the booking modals (new + existing booking).
 * Row 1: capacity (primary) + TV; row 2: floor + venue. Missing data drops its chip.
 */
export function RoomBannerChips({ info }: { info: RoomChipInfo }) {
  const t = useT();
  const rows = [
    [
      info.capacitySize && {
        label: CAPACITY_RANGE[info.capacitySize],
        variant: "primary",
        icon: <Persons width={14} height={14} />,
      },
      info.noTv && {
        label: t("room.noTv"),
        variant: "secondary",
        icon: <NoTvIcon width={14} height={14} />,
      },
    ],
    [
      info.floor && {
        label: t("booking.floor", { floor: info.floor }),
        variant: "secondary",
        icon: null,
      },
      info.location && { label: info.location, variant: "secondary", icon: null },
    ],
  ]
    .map((row) => row.filter(Boolean) as BannerChip[])
    .filter((row) => row.length > 0);

  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-1">
      {rows.map((row, i) => (
        <div key={i} className="flex flex-wrap gap-1">
          {row.map((chip) => (
            <Chip
              key={chip.label}
              size="md"
              color="accent"
              variant={chip.variant}
              className="backdrop-blur-sm"
            >
              <span className="inline-flex items-center gap-1">
                {chip.icon}
                {chip.label}
              </span>
            </Chip>
          ))}
        </div>
      ))}
    </div>
  );
}
