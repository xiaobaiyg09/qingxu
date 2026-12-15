// 前端 API 客户端：封装 fetch，统一 JSON 处理。

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = options?.body ? { "Content-Type": "application/json" } : undefined;
  const res = await fetch(url, {
    headers,
    ...options,
  });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => ({}));
    const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : `请求失败: ${res.status}`;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PATCH", body: JSON.stringify(body) }),
  put: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PUT", body: JSON.stringify(body) }),
  delete: <T>(url: string) => request<T>(url, { method: "DELETE" }),
};
