import type { Vendor } from "../types";
import type { VendorAdapter } from "./adapter";
import { foreup } from "./foreup";
import { golfback } from "./golfback";
import { teeitup } from "./teeitup";

export const adapters = { foreup, teeitup, golfback } satisfies Partial<Record<Vendor, { vendor: Vendor }>>;

export type SupportedVendor = keyof typeof adapters;

export function getAdapter(vendor: Vendor): VendorAdapter<unknown> | undefined {
	// Each adapter validates its own config at runtime (runScrape), so erasing C here is safe.
	return (adapters as unknown as Partial<Record<Vendor, VendorAdapter<unknown>>>)[vendor];
}

export { foreup, golfback, teeitup };
export type { ScrapeRequest, VendorAdapter } from "./adapter";
