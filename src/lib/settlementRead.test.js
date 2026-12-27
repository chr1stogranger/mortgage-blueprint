import { describe, it, expect, vi, beforeEach } from "vitest";

// The reader's route with a made-up answer in place of the model's.
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = { create }; } }));

import handler, { config } from "../../api/settlement-read.js";
import { BUYER_SAMPLE } from "./settlement.sample.js";

let ip = 0;
const post = async () => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method: "POST", headers: { "x-forwarded-for": `10.0.0.${++ip}` }, socket: {}, body: { file: Buffer.from("%PDF-1.4 made up").toString("base64"), type: "application/pdf", address: "" } }, res);
  return res;
};
const answer = (stop_reason, text) => create.mockResolvedValueOnce({ stop_reason, content: [{ type: "text", text }], usage: {} });

describe("the statement reader", () => {
  beforeEach(() => { process.env.ANTHROPIC_API_KEY = "test"; create.mockReset(); vi.spyOn(console, "log").mockImplementation(() => {}); });
  it("an answer cut off at the limit says so, never that there were no fees", async () => {
    answer("max_tokens", JSON.stringify(BUYER_SAMPLE).slice(0, 400));
    expect((await post()).body).toEqual({ ok: false, reason: "cut_off" });
  });
  it("a page with no buyer fees still says that", async () => {
    answer("end_turn", JSON.stringify({ ...BUYER_SAMPLE, lines: [] }));
    expect((await post()).body).toEqual({ ok: false, reason: "unclear" });
  });
  it("reads a whole answer, with room and time for a long packet", async () => {
    answer("end_turn", JSON.stringify(BUYER_SAMPLE));
    expect((await post()).body).toMatchObject({ ok: true, statement: { dueOk: true } });
    const [body, opts] = create.mock.calls[0];
    expect(body.max_tokens).toBeGreaterThanOrEqual(16000);
    expect(opts.timeout).toBeLessThan(config.maxDuration * 1000);
    expect(body.system).toMatch(/same closing more than once/);
    expect(body.system).toMatch(/Wind and Hail Insurance Premium/);
    expect(body.system).toMatch(/never leave it out, even when it is the only row/);
    // Every field asked for is in the shape, and required.
    const { schema } = body.output_config.format; expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort());
    expect(body.system).toMatch(/Property tax the buyer pays at closing/);
  });
});
