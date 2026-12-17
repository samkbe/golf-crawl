"use client";
// Results on desktop (md and up): one row per tee time, with "City · N mi" under the course
// and when the time was last checked ("as of 2:15 PM") under the time.
// Rows arrive already filtered and sorted (see app/lib/teeTimeFilters.ts).

import type { Ref } from "react";
import type { TeeTime } from "@/app/types";
import { asOfLabel, austinTime, openSpots } from "@/app/lib/teeTimeFilters";
import { BookLink } from "@/app/components/results/teeTimeCards";

export type CourseMeta = { city: string; miles: number };

const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" });

export function TeeTimeTable({
	teeTimes,
	courseMeta,
	ref,
}: {
	teeTimes: TeeTime[];
	courseMeta: Record<string, CourseMeta>;
	/** The scrolling box, so the caller can jump back to the top. */
	ref?: Ref<HTMLDivElement>;
}) {
	// The table fits the screen under the progress card and filters; the header row stays put.
	return (
		<div className="overflow-hidden rounded-2xl border bg-white">
			<div ref={ref} className="max-h-[max(360px,calc(100dvh-21rem))] overflow-y-auto overscroll-contain">
				<table className="w-full text-left text-[15px]">
					<thead className="sticky top-0 z-10 bg-neutral-100 text-muted-foreground">
						<tr>
							<th className="px-5 py-3 font-medium">Course</th>
							<th className="px-5 py-3 font-medium">Time</th>
							<th className="px-5 py-3 text-center font-medium">Open spots</th>
							<th className="px-5 py-3 text-right font-medium">Price</th>
							<th className="px-5 py-3 text-right font-medium">Booking</th>
						</tr>
					</thead>
					<tbody>
						{teeTimes.map((t, i) => {
							const date = new Date(t.date);
							const meta = t.courseKey ? courseMeta[t.courseKey] : undefined;
							return (
								<tr key={`${t.courseKey}-${date.getTime()}-${i}`} className="border-t">
									<td className="px-5 py-3">
										<p className="font-semibold">{t.courseName}</p>
										{meta && (
											<p className="text-[13px] text-muted-foreground">
												{meta.city} · {Math.round(meta.miles)} mi
											</p>
										)}
									</td>
									<td className="whitespace-nowrap px-5 py-3">
										<p className="tabular-nums">
											{weekday.format(date)} {austinTime(date)}
										</p>
										{t.asOf && <p className="text-[13px] text-muted-foreground">{asOfLabel(t.asOf)}</p>}
									</td>
									<td className="px-5 py-3 text-center tabular-nums">{openSpots(t.openSlots) || "—"}</td>
									<td className="px-5 py-3 text-right tabular-nums">
										{typeof t.price === "number" ? `$${t.price}` : "—"}
									</td>
									<td className="px-5 py-2 text-right">
										<BookLink href={t.bookingLink} />
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
		</div>
	);
}

export function TeeTimeTableSkeleton() {
	return (
		<div className="overflow-hidden rounded-2xl border bg-white" aria-hidden>
			<div className="h-11 bg-neutral-100" />
			{Array.from({ length: 6 }, (_, i) => (
				<div key={i} className="flex animate-pulse items-center gap-6 border-t px-5 py-4">
					<div className="h-4 w-40 rounded bg-neutral-200" />
					<div className="h-4 w-24 rounded bg-neutral-200" />
					<div className="h-4 w-8 rounded bg-neutral-100" />
					<div className="ml-auto h-11 w-16 rounded-xl bg-neutral-100" />
				</div>
			))}
		</div>
	);
}
