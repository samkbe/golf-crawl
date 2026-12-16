// The home page. It reads the URL (e.g. ?near=austin&date=tomorrow) on the server,
// turns it into a starting search, and hands that to the interactive SearchApp.
// See app/lib/searchParams.ts for every supported URL param.
import { SearchApp } from "@/app/components/search/searchApp";
import { parseSearchParams } from "@/app/lib/searchParams";

export default async function Home({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const initial = parseSearchParams(await searchParams);
	return <SearchApp initial={initial} />;
}
