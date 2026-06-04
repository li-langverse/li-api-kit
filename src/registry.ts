import type { ApiKitConfig, ServiceId } from "./config.js";

export class ServiceRegistry {
  constructor(private config: ApiKitConfig) {}

  resolve(serviceId: ServiceId): { baseUrl: string; stub: boolean } {
    const entry = this.config.services[serviceId];
    if (!entry) {
      throw new Error(`unknown_service:${serviceId}`);
    }
    return { baseUrl: entry.baseUrl, stub: entry.stub ?? false };
  }

  targetUrl(serviceId: ServiceId, path: string): string {
    const { baseUrl } = this.resolve(serviceId);
    const base = baseUrl.replace(/\/$/, "");
    const p = path.startsWith("/") ? path : `/${path}`;
    return `${base}${p}`;
  }
}

export async function proxyToService(
  registry: ServiceRegistry,
  serviceId: ServiceId,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const { stub } = registry.resolve(serviceId);
  if (stub) {
    return new Response(
      JSON.stringify({
        stub: true,
        service: serviceId,
        path,
        message: "backend not wired — stub response",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }
  const url = registry.targetUrl(serviceId, path);
  return fetch(url, init);
}
