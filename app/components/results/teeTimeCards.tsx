"use client";
// Results on phones: one card per tee time instead of a sideways-scrolling table.

import type { TeeTime } from "@/app/types";
import { asOfLabel, austinTime, openSpots } from "@/app/lib/teeTimeFilters";
import type { CourseMeta } from "@/app/components/results/teeTimeTable";

export function TeeTimeCards({ teeTimes, courseMeta }: { teeTimes: TeeTime[]; courseMeta: Record<string, CourseMeta> }) {
	return (
		<ul className="flex flex-col gap-3">
			{teeTimes.map((t, i) => {
				const meta = t.courseKey ? courseMeta[t.courseKey] : undefined;
				const spots = openSpots(t.openSlots);
				return (
					<li
						key={`${t.courseKey}-${new Date(t.date).getTime()}-${i}`}
						className="flex items-center gap-3 rounded-2xl border bg-white px-4 py-4"
					>
						<div className="w-[4.75rem] shrink-0">
							<p className="text-[17px] font-bold tabular-nums">{austinTime(new Date(t.date))}</p>
							{t.asOf && <p className="text-[11px] leading-tight text-muted-foreground">{asOfLabel(t.asOf)}</p>}
						</div>
						<div className="min-w-0 flex-1">
							<p className="truncate text-[17px] font-medium">{t.courseName}</p>
							<p className="text-[13px] leading-snug text-muted-foreground">
								{[meta?.city, meta && `${Math.round(meta.miles)} mi`, spots > 0 && `${spots} ${spots === 1 ? "spot" : "spots"}`]
									.filter(Boolean)
									.join(" · ")}
							</p>
						</div>
						<div className="flex shrink-0 flex-col items-end gap-1.5">
							<p className="text-[17px] font-bold tabular-nums">{typeof t.price === "number" ? `$${t.price}` : "—"}</p>
							<BookLink href={t.bookingLink} />
						</div>
					</li>
				);
			})}
		</ul>
	);
}

export function BookLink({ href }: { href: string | undefined }) {
	if (!href) return <span className="text-[13px] text-muted-foreground">No link</span>;
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="inline-flex h-11 items-center rounded-xl border-[1.5px] border-primary px-4 text-[15px] font-semibold text-primary transition-colors hover:bg-primary-tint"
		>
			Book
		</a>
	);
}

export function TeeTimeCardsSkeleton() {
	return (
		<ul className="flex flex-col gap-3" aria-hidden>
			{Array.from({ length: 5 }, (_, i) => (
				<li key={i} className="flex animate-pulse items-center gap-4 rounded-2xl border bg-white px-4 py-5">
					<div className="h-5 w-16 rounded bg-neutral-200" />
					<div className="flex-1 space-y-2">
						<div className="h-4 w-32 rounded bg-neutral-200" />
						<div className="h-3 w-40 rounded bg-neutral-100" />
					</div>
					<div className="h-11 w-16 rounded-xl bg-neutral-100" />
				</li>
			))}
		</ul>
	);
}
