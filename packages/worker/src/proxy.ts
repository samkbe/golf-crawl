import { fetch as undiciFetch, ProxyAgent } from "undici";

type Env = Record<string, string | undefined>;

/** The Decodo proxy URL from DECODO_PROXY_HOST/PORT/USERNAME/PASSWORD, or undefined if any is missing. */
export function proxyUrlFromEnv(env: Env = process.env): string | undefined {
	const [host, port, username, password] = ["HOST", "PORT", "USERNAME", "PASSWORD"].map((key) =>
		env[`DECODO_PROXY_${key}`]?.trim()
	);
	if (!host || !port || !username || !password) return undefined;
	return `http://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}`;
}

/**
 * A fetch that goes through the proxy. Uses undici's own fetch so the dispatcher and the
 * fetch come from the same undici version (Node's built-in fetch bundles its own copy).
 */
export function createProxyFetch(proxyUrl: string): typeof globalThis.fetch {
	const dispatcher = new ProxyAgent(proxyUrl);
	return ((input, init) =>
		undiciFetch(input as Parameters<typeof undiciFetch>[0], {
			...(init as Parameters<typeof undiciFetch>[1]),
			dispatcher,
		})) as typeof globalThis.fetch;
}
