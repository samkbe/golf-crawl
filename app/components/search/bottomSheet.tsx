"use client";
// A sheet that slides up from the bottom of the screen on phones (course list, calendar).
// Built on Radix Dialog for focus trapping, Escape to close and screen reader labels.
// Not draggable in v1: the grabber bar is decorative.

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function BottomSheet({
	open,
	onOpenChange,
	title,
	description,
	children,
	className,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Read by screen readers; the sheet's content shows its own heading. */
	title: string;
	description?: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
				<Dialog.Content
					className={cn(
						"fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-[20px] bg-white shadow-xl outline-none",
						"pb-[max(16px,env(safe-area-inset-bottom))]",
						"data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
						className
					)}
				>
					<Dialog.Title className="sr-only">{title}</Dialog.Title>
					<Dialog.Description className="sr-only">{description ?? title}</Dialog.Description>
					<div aria-hidden className="mx-auto mb-2 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-neutral-300" />
					{children}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
