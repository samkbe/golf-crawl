"use client";
import { useEffect, useState } from "react";

/** Whether a CSS media query matches. False during server render and the first paint. */
export function useMediaQuery(query: string): boolean {
	const [matches, setMatches] = useState(false);
	useEffect(() => {
		const list = window.matchMedia(query);
		const update = () => setMatches(list.matches);
		update();
		list.addEventListener("change", update);
		return () => list.removeEventListener("change", update);
	}, [query]);
	return matches;
}

/** Tailwind's `md` breakpoint: the two-column desktop layout. */
export const useIsDesktop = () => useMediaQuery("(min-width: 768px)");
