import type { ZenithModel } from "../../../config/models.config.js";
import { defaultRequestPaths } from "../services/modelSchema.js";
import { BaseProvider, malformed, type ChatMessage, type ChatParams, type ProviderOptions } from "./base.js";
import { getField, setField } from "./fieldPaths.js";
import { ndjsonFrames, parseJson, responseJson, sseFrames } from "./http.js";

const endOfStream = Symbol("endOfStream");

async function* jsonEvents(response: Response): AsyncGenerator<unknown> {
  for await (const { data, event } of sseFrames(response)) {
    if (event === "error") throw malformed();
    if (data.trim() === "[DONE]") {
      yield endOfStream;
      return;
    }
    yield parseJson(data);
  }
}

export class CustomHttpProvider extends BaseProvider {
  constructor(model: ZenithModel, options?: ProviderOptions) {
    super(model, options);
  }

  protected async *generate(messages: readonly ChatMessage[], params: ChatParams, signal: AbortSignal) {
    const mapping = this.model.providerConfig.customHttp;
    const format = this.model.capabilities.streaming ? mapping?.format ?? "json" : "json";
    const paths = { ...defaultRequestPaths, ...mapping?.requestPaths };
    const values = { model: this.model.providerConfig.upstreamModel, messages, stream: format !== "json", ...params };
    const body: Record<string, unknown> = {};
    for (const key of Object.keys(defaultRequestPaths) as (keyof typeof defaultRequestPaths)[]) {
      const path = paths[key];
      if (path != null && values[key] !== undefined) setField(body, path, values[key]);
    }
    const response = await this.request(new URL(this.model.providerConfig.baseUrl), signal, body);
    const textPath = mapping?.textPath ?? "text";
    const extractText = (value: unknown) => {
      if (mapping?.errorPath && getField(value, mapping.errorPath)) throw malformed();
      const text = getField(value, textPath);
      if (text !== null && text !== undefined && typeof text !== "string") throw malformed();
      return text;
    };

    if (format === "json") {
      const text = extractText(await responseJson(response));
      if (text) yield text;
      return;
    }

    const frames = format === "sse" ? jsonEvents(response) : ndjsonFrames(response);
    for await (const frame of frames) {
      if (frame === endOfStream) return;
      const text = extractText(frame);
      if (text) yield text;
      if (mapping?.donePath && getField(frame, mapping.donePath) === true) return;
    }
    if (mapping?.donePath) throw malformed();
  }

  protected probe(signal: AbortSignal) {
    const url = new URL(this.model.providerConfig.customHttp?.healthPath ?? "/health", this.model.providerConfig.baseUrl);
    return this.probeUrl(url, signal);
  }
}
