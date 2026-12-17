"use client";
// The row over the top of the map: "near me", then one chip per preset city.

import { LocateFixedIcon } from "lucide-react";
import type { Region } from "@/app/data/locations";
import { cn } from "@/lib/utils";

export function CityChips({
	regions,
	activeSlug,
	onPick,
	onLocate,
}: {
	regions: Region[];
	activeSlug: string | null;
	onPick: (region: Region) => void;
	onLocate: () => void;
}) {
	const chip = "flex h-11 shrink-0 items-center justify-center rounded-xl border text-[15px] font-medium shadow-sm transition-colors";
	return (
		<div className="absolute inset-x-0 top-0 z-10 flex gap-2 overflow-x-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
			<button
				type="button"
				onClick={onLocate}
				aria-label="Search near me"
				className={cn(chip, "w-11 bg-white hover:bg-neutral-50")}
			>
				<LocateFixedIcon className="size-5" />
			</button>
			{regions.map((region) => {
				const active = region.slug === activeSlug;
				return (
					<button
						key={region.slug}
						type="button"
						onClick={() => onPick(region)}
						aria-pressed={active}
						className={cn(
							chip,
							"px-4",
							active
								? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover"
								: "bg-white hover:bg-neutral-50"
						)}
					>
						{region.label}
					</button>
				);
			})}
		</div>
	);
}
