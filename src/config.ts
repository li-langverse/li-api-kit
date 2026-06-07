export type ServiceId =
  | "sec-agent"
  | "search-gateway"
  | "vault-api"
  | "li-mail"
  | "li-research";

export interface ServiceEntry {
  baseUrl: string;
  stub?: boolean;
}

export interface ApiKitConfig {
  ttsBaseUrl: string;
  services: Record<ServiceId, ServiceEntry>;
}

export function loadConfigFromEnv(): ApiKitConfig {
  const ttsBaseUrl =
    process.env.TTS_BASE_URL ?? "http://127.0.0.1:8090";

  const services: Record<ServiceId, ServiceEntry> = {
    "sec-agent": {
      baseUrl: process.env.SEC_AGENT_URL ?? "http://127.0.0.1:8081",
      stub: process.env.SEC_AGENT_STUB === "1",
    },
    "search-gateway": {
      baseUrl: process.env.SEARCH_GATEWAY_URL ?? "http://127.0.0.1:8082",
      stub: process.env.SEARCH_GATEWAY_STUB === "1",
    },
    "vault-api": {
      baseUrl: process.env.VAULT_API_URL ?? "http://127.0.0.1:8083",
      stub: process.env.VAULT_API_STUB === "1",
    },
    "li-mail": {
      baseUrl: process.env.LI_MAIL_URL ?? "http://127.0.0.1:8084",
      stub: true,
    },
    "li-research": {
      baseUrl:
        process.env.LI_RESEARCH_GATEWAY_URL ?? "http://127.0.0.1:8085",
      stub: process.env.LI_RESEARCH_GATEWAY_STUB === "1",
    },
  };

  return { ttsBaseUrl, services };
}
