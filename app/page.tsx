// The home page. It reads the search from the URL (see app/lib/searchUrl.ts for
// the supported params) and hands it to the interactive search screen.
import { SearchApp } from "@/app/components/searchApp";
import { parseSearchParams } from "@/app/lib/searchUrl";

export default async function Home({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const initial = parseSearchParams(await searchParams);
	return <SearchApp initial={initial} />;
}
