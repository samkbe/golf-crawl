import type { Vendor } from "../types";
import type { VendorAdapter } from "./adapter";
import { chronogolf } from "./chronogolf";
import { ezlinks } from "./ezlinks";
import { foreup } from "./foreup";
import { golfatx } from "./golfatx";
import { golfback } from "./golfback";
import { teeitup } from "./teeitup";

export const adapters = { foreup, teeitup, golfback, ezlinks, chronogolf, golfatx } satisfies Partial<Record<Vendor, { vendor: Vendor }>>;

export type SupportedVendor = keyof typeof adapters;

export function getAdapter(vendor: Vendor): VendorAdapter<unknown> | undefined {
	// Each adapter validates its own config at runtime (runScrape), so erasing C here is safe.
	return (adapters as unknown as Partial<Record<Vendor, VendorAdapter<unknown>>>)[vendor];
}

export { chronogolf, ezlinks, foreup, golfatx, golfback, teeitup };
export type { ScrapeRequest, VendorAdapter } from "./adapter";
