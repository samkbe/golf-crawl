import { describe, expect, it } from "vitest";
import { VENDOR_QUEUES } from "./queues";
import { proxyUrlFromEnv } from "./proxy";

describe("proxy", () => {
	const env = {
		DECODO_PROXY_HOST: "gate.example.com",
		DECODO_PROXY_PORT: "10001",
		DECODO_PROXY_USERNAME: "user",
		DECODO_PROXY_PASSWORD: "p@ss:word",
	};

	it("builds the proxy URL from env, encoding credentials", () => {
		expect(proxyUrlFromEnv(env)).toBe("http://user:p%40ss%3Aword@gate.example.com:10001");
	});

	it("is off when any variable is missing", () => {
		expect(proxyUrlFromEnv({ ...env, DECODO_PROXY_PASSWORD: " " })).toBeUndefined();
		expect(proxyUrlFromEnv({})).toBeUndefined();
	});

	it("routes only TeeItUp through the proxy", () => {
		const proxied = Object.entries(VENDOR_QUEUES).filter(([, q]) => q.proxy).map(([v]) => v);
		expect(proxied).toEqual(["teeitup"]);
	});
});
