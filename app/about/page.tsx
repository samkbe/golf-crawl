// A short page about the site, with the support email and the tip jar.
// Reached from the menu in the header.

import type { Metadata } from "next";
import Link from "next/link";
import { MailIcon } from "lucide-react";
import { SiteHeader } from "@/app/components/siteHeader";
import { getCourseCatalog } from "@/app/lib/catalog";

export const metadata: Metadata = {
	title: "About · ATX Tee Times",
	description: "What ATX Tee Times is, and how to get in touch.",
};

const SUPPORT_EMAIL = "atxteetimessupport@gmail.com";

// The course count comes from the database, so render on request (cached in catalog.ts).
export const dynamic = "force-dynamic";

export default async function AboutPage() {
	const courses = await getCourseCatalog();
	return (
		// Phones: fills the screen; the content scrolls inside if it ever needs to.
		<div className="flex h-dvh flex-col overflow-hidden md:mx-auto md:block md:h-auto md:min-h-dvh md:max-w-[1400px] md:overflow-visible md:px-6">
			<SiteHeader />
			<main className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(20px,env(safe-area-inset-bottom))] md:overflow-visible md:px-0">
				<div className="mx-auto max-w-xl space-y-4 pt-2 md:pt-6">
					<section className="rounded-2xl border bg-white p-6">
						<h1 className="text-2xl font-bold">About ATX Tee Times</h1>
						<p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
							ATX Tee Times checks the booking sites of {courses.length} Austin-area golf courses and puts
							every open tee time in one place, so you don&apos;t have to visit each course&apos;s site.
						</p>
						<p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
							Each tee time shows when it was last checked. Booking happens on the course&apos;s own site.
						</p>
						<Link
							href="/"
							className="mt-5 flex h-12 items-center justify-center rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground hover:bg-primary-hover"
						>
							Find tee times
						</Link>
					</section>

					<section className="rounded-2xl border bg-white p-6">
						<h2 className="text-lg font-bold">Get in touch</h2>
						<p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
							A course you&apos;d like added, something broken, or a question? Send an email.
						</p>
						<a
							href={`mailto:${SUPPORT_EMAIL}`}
							className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-primary text-[15px] font-semibold text-primary hover:bg-primary-tint"
						>
							<MailIcon className="size-4" />
							{SUPPORT_EMAIL}
						</a>
					</section>

					<section className="rounded-2xl border bg-white p-6">
						<h2 className="text-lg font-bold">Support the site</h2>
						<p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
							Built by Sam B. If it saves you some time, you can buy me a coffee.
						</p>
						<a
							href="https://buymeacoffee.com/samkbe"
							target="_blank"
							rel="noopener noreferrer"
							className="mt-4 flex h-12 items-center justify-center rounded-xl border-[1.5px] border-primary text-[15px] font-semibold text-primary hover:bg-primary-tint"
						>
							☕ Buy Me a Coffee
						</a>
					</section>
				</div>
			</main>
		</div>
	);
}
