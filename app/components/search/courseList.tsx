"use client";
// "18 of 19 courses": the courses inside the circle, closest first, each with a checkbox.
// Unticked courses are left out of the search (and turn grey on the map).

import { ChevronLeftIcon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

export type CourseInRange = { key: string; title: string; city: string; miles: number };

export function CourseList({
	courses,
	excludedKeys,
	onToggle,
	onSelectAll,
	onBack,
	onFind,
	radiusMiles,
	placeLabel,
}: {
	courses: CourseInRange[];
	excludedKeys: Set<string>;
	onToggle: (key: string, include: boolean) => void;
	onSelectAll: () => void;
	onBack: () => void;
	onFind: () => void;
	radiusMiles: number;
	placeLabel: string;
}) {
	const selected = courses.filter((c) => !excludedKeys.has(c.key)).length;
	const allSelected = selected === courses.length;

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex items-center gap-2 px-3 pb-3 md:px-0">
				<button
					type="button"
					onClick={onBack}
					aria-label="Back to search"
					className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-neutral-100"
				>
					<ChevronLeftIcon className="size-6" />
				</button>
				<div className="min-w-0 flex-1">
					<h2 className="text-lg font-bold leading-tight">
						{selected} of {courses.length} courses
					</h2>
					<p className="text-[13px] leading-snug text-muted-foreground">
						Within {radiusMiles} mi of {placeLabel} · closest first
					</p>
				</div>
				<button
					type="button"
					onClick={onSelectAll}
					disabled={allSelected}
					className="h-11 shrink-0 rounded-xl border bg-white px-3.5 text-[15px] font-medium hover:bg-neutral-50 disabled:opacity-50"
				>
					Select all
				</button>
			</div>

			<ul className="min-h-0 flex-1 overflow-y-auto px-5 md:max-h-[420px] md:px-0">
				{courses.map((c) => (
					<li key={c.key} className="border-b last:border-b-0">
						<label className="flex min-h-14 cursor-pointer items-center gap-4 py-2">
							<Checkbox
								checked={!excludedKeys.has(c.key)}
								onCheckedChange={(checked) => onToggle(c.key, checked === true)}
								className="size-6 rounded-md"
							/>
							<span className="flex-1 text-[17px]">{c.title}</span>
							<span className="text-[15px] text-muted-foreground">
								{c.city} · {Math.round(c.miles)} mi
							</span>
						</label>
					</li>
				))}
			</ul>

			<div className="px-5 pt-4 md:px-0">
				<button
					type="button"
					onClick={onFind}
					disabled={selected === 0}
					className="h-14 w-full rounded-xl bg-primary text-[17px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover disabled:bg-neutral-200 disabled:text-neutral-500 disabled:shadow-none"
				>
					{selected === 0 ? "Tick at least one course" : `Find tee times at ${selected} ${selected === 1 ? "course" : "courses"}`}
				</button>
			</div>
		</div>
	);
}
