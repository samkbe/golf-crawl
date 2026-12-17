"use client";
// The month calendar with a confirm button: "Use Saturday, Dec 19".
// Past days are disabled, today is outlined, the chosen day is filled green.

import { useEffect, useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { longDate } from "@/app/lib/dates";
import { cn } from "@/lib/utils";

export function DatePicker({
	value,
	today,
	onConfirm,
	className,
}: {
	value: Date | undefined;
	today: Date;
	onConfirm: (date: Date) => void;
	className?: string;
}) {
	const [draft, setDraft] = useState<Date | undefined>(value);
	useEffect(() => setDraft(value), [value]);

	return (
		<div className={cn("flex flex-col gap-4", className)}>
			<Calendar
				mode="single"
				selected={draft}
				onSelect={setDraft}
				defaultMonth={value ?? today}
				startMonth={today}
				disabled={{ before: today }}
				showOutsideDays={false}
				className="w-full bg-transparent p-0 [--cell-size:2.75rem]"
				classNames={{
					root: "w-full",
					month_caption: "flex h-11 items-center",
					caption_label: "text-xl font-bold",
					nav: "absolute right-0 top-0 flex gap-2",
					button_previous:
						"flex size-11 items-center justify-center rounded-xl border bg-white hover:bg-neutral-50 aria-disabled:opacity-40",
					button_next:
						"flex size-11 items-center justify-center rounded-xl border bg-white hover:bg-neutral-50 aria-disabled:opacity-40",
					weekday: "flex-1 text-[15px] font-medium text-muted-foreground",
					day: "group/day relative flex-1 p-0.5 text-center [&>button]:rounded-xl [&>button]:text-[17px]",
					today: "[&>button]:border-primary [&>button]:border-[1.5px]",
					disabled: "text-neutral-300",
				}}
				formatters={{ formatWeekdayName: (d) => d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2) }}
			/>
			<button
				type="button"
				disabled={!draft}
				onClick={() => draft && onConfirm(draft)}
				className="h-14 w-full rounded-xl bg-primary text-[17px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover disabled:bg-neutral-200 disabled:text-neutral-500"
			>
				{draft ? `Use ${longDate(draft)}` : "Pick a date"}
			</button>
		</div>
	);
}
