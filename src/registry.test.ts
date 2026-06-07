import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ServiceRegistry, proxyToService } from "./registry.js";
import type { ApiKitConfig } from "./config.js";

const cfg: ApiKitConfig = {
  ttsBaseUrl: "http://localhost:8090",
  services: {
    "sec-agent": { baseUrl: "http://sec:8081" },
    "search-gateway": { baseUrl: "http://search:8082" },
    "vault-api": { baseUrl: "http://vault:8083" },
    "li-mail": { baseUrl: "http://mail:8084", stub: true },
    "li-research": { baseUrl: "http://li-research-gateway:8085", stub: false },
  },
};

describe("ServiceRegistry", () => {
  it("resolves target URL", () => {
    const reg = new ServiceRegistry(cfg);
    assert.equal(reg.targetUrl("search-gateway", "/query"), "http://search:8082/query");
  });

  it("li-mail returns stub response", async () => {
    const reg = new ServiceRegistry(cfg);
    const res = await proxyToService(reg, "li-mail", "/v1/inbox");
    const json = await res.json();
    assert.equal(json.stub, true);
    assert.equal(json.service, "li-mail");
  });

  it("li-research proxies when stub is false", async () => {
    const reg = new ServiceRegistry(cfg);
    assert.equal(reg.resolve("li-research").stub, false);
    assert.equal(
      reg.targetUrl("li-research", "/papers/search"),
      "http://li-research-gateway:8085/papers/search"
    );
  });
});
