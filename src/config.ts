export type ServiceId =
  | "sec-agent"
  | "search-gateway"
  | "vault-api"
  | "li-secrets-api"
  | "li-mail"
  | "li-books-gateway";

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
      baseUrl: process.env.VAULT_API_URL ?? process.env.LI_SECRETS_API_URL ?? "http://127.0.0.1:8083",
      stub: process.env.VAULT_API_STUB === "1",
    },
    "li-secrets-api": {
      baseUrl: process.env.LI_SECRETS_API_URL ?? process.env.VAULT_API_URL ?? "http://127.0.0.1:8083",
      stub: process.env.LI_SECRETS_API_STUB === "1",
    },
    "li-mail": {
      baseUrl: process.env.LI_MAIL_URL ?? "http://127.0.0.1:8084",
      stub: true,
    },
    "li-books-gateway": {
      baseUrl: process.env.LI_BOOKS_GATEWAY_URL ?? "http://127.0.0.1:8092",
      stub: process.env.LI_BOOKS_GATEWAY_STUB !== "0",
    },
  };

  return { ttsBaseUrl, services };
}
