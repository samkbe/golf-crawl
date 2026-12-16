"use client";
// Logo on the left, the state switcher pill on the right.

import Image from "next/image";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { STATES, type StateCode } from "@/app/data/locations";
import logo from "@/app/logo.png";

export function SearchHeader({ state }: { state: StateCode }) {
	return (
		<header className="flex h-14 items-center justify-between px-4 md:h-auto md:px-0 md:py-5">
			<Image src={logo} alt="ATX Tee Times" className="h-10 w-auto object-contain md:h-16" priority />
			<Popover>
				<PopoverTrigger className="flex h-11 items-center gap-1.5 rounded-full border bg-white px-4 text-[15px] font-medium shadow-sm hover:bg-neutral-50">
					{STATES[state].name}
					<ChevronDownIcon className="size-4" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-56 p-2">
					{Object.values(STATES).map((s) => (
						<div key={s.code} className="flex items-center justify-between rounded-md px-2 py-2 text-[15px]">
							{s.name}
							{s.code === state && <CheckIcon className="size-4 text-primary" />}
						</div>
					))}
					<p className="px-2 pb-1 pt-2 text-[13px] text-muted-foreground">More states are on the way.</p>
				</PopoverContent>
			</Popover>
		</header>
	);
}
