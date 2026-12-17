"use client";
// Logo on the left (back to search), menu on the right with the site's other pages.

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import logo from "@/app/logo.png";

const PAGES = [
	{ href: "/", label: "Find tee times" },
	{ href: "/about", label: "About" },
];

export function SiteHeader() {
	const [open, setOpen] = useState(false);
	const pathname = usePathname();

	return (
		<header className="flex h-14 shrink-0 items-center justify-between px-4 md:h-auto md:px-0 md:py-5">
			<Link href="/" aria-label="ATX Tee Times home">
				<Image src={logo} alt="ATX Tee Times" className="h-10 w-auto object-contain md:h-16" priority />
			</Link>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					aria-label="Menu"
					className="flex size-11 items-center justify-center rounded-full border bg-white shadow-sm hover:bg-neutral-50"
				>
					<MenuIcon className="size-5" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-52 p-1.5">
					<nav className="flex flex-col">
						{PAGES.map((page) => (
							<Link
								key={page.href}
								href={page.href}
								onClick={() => setOpen(false)}
								aria-current={pathname === page.href ? "page" : undefined}
								className={cn(
									"flex h-11 items-center rounded-lg px-3 text-[15px] hover:bg-neutral-100",
									pathname === page.href && "font-semibold text-primary"
								)}
							>
								{page.label}
							</Link>
						))}
					</nav>
				</PopoverContent>
			</Popover>
		</header>
	);
}
