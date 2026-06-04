import { createServer } from "node:http";
import { loadConfigFromEnv } from "../config.js";
import { TtsClient } from "../tts-client.js";
import { createGatewayHandler } from "./handler.js";

const config = loadConfigFromEnv();
const tts = new TtsClient(config.ttsBaseUrl);
const port = Number(process.env.LI_API_GATEWAY_PORT ?? 8080);
const server = createServer((req, res) => {
  void createGatewayHandler(config, tts)(req, res);
});
server.listen(port, () => {
  console.log(`[li-api-kit gateway] :${port} → TTS ${config.ttsBaseUrl}`);
});
