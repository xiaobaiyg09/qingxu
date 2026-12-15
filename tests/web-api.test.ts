import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../web/src/api";

describe("前端 API 客户端", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("无请求体的 DELETE 不发送 JSON Content-Type", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.delete("/api/tags/1");

    expect(fetchMock).toHaveBeenCalledWith("/api/tags/1", {
      headers: undefined,
      method: "DELETE",
    });
  });

  it("有请求体的 POST 仍发送 JSON Content-Type", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1, name: "订单" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await api.post("/api/tags", { name: "订单" });

    expect(fetchMock).toHaveBeenCalledWith("/api/tags", {
      headers: { "Content-Type": "application/json" },
      method: "POST",
      body: JSON.stringify({ name: "订单" }),
    });
  });
});
