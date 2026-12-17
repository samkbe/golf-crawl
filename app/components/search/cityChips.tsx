"use client";
// "Near me", then one chip per preset city. Two layouts:
//   overlay: a row over the top of the map that swipes sideways (phones)
//   inline:  a "Near" group at the top of the search card that wraps onto more
//            lines, so nothing needs a sideways scroll (desktop)

import { LocateFixedIcon } from "lucide-react";
import type { Region } from "@/app/data/locations";
import { cn } from "@/lib/utils";

export function CityChips({
	regions,
	activeSlug,
	onPick,
	onLocate,
	layout,
	className,
}: {
	regions: Region[];
	activeSlug: string | null;
	onPick: (region: Region) => void;
	onLocate: () => void;
	layout: "overlay" | "inline";
	className?: string;
}) {
	const inline = layout === "inline";
	const chip = cn(
		"flex shrink-0 items-center justify-center rounded-xl border text-[15px] font-medium transition-colors",
		inline ? "h-10" : "h-11 shadow-sm"
	);
	const buttons = (
		<>
			<button
				type="button"
				onClick={onLocate}
				aria-label="Search near me"
				className={cn(chip, inline ? "w-10" : "w-11", "bg-white hover:bg-neutral-50")}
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
		</>
	);

	if (inline) {
		return (
			<div className={className}>
				<p className="mb-2.5 text-[15px] text-muted-foreground">Near</p>
				<div className="flex flex-wrap gap-2" role="group" aria-label="Near">
					{buttons}
				</div>
			</div>
		);
	}
	return (
		<div
			className={cn(
				"absolute inset-x-0 top-0 z-10 flex gap-2 overflow-x-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
				className
			)}
		>
			{buttons}
		</div>
	);
}
