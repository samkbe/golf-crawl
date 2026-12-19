// The home page. It reads the URL (e.g. ?near=austin&date=tomorrow) on the server,
// turns it into a starting search, loads the course list from the database, and hands
// both to the interactive SearchApp.
// See app/lib/searchParams.ts for every supported URL param.
import { SearchApp } from "@/app/components/search/searchApp";
import { getCourseCatalog } from "@/app/lib/catalog";
import { parseSearchParams } from "@/app/lib/searchParams";

export default async function Home({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const [initial, courses] = await Promise.all([searchParams.then(parseSearchParams), getCourseCatalog()]);
	return <SearchApp initial={initial} courses={courses} />;
}
