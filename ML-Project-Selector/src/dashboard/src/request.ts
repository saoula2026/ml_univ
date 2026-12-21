import {AppError} from "./errors.ts";

const API_BASE = (import.meta.env?.VITE_API_URL || "").replace(/\/+$/, "");
export const apiPath = (path: string, base = API_BASE) => /^https?:\/\//.test(path) ? path : `${base}${path}`;

function classifyDetail(status: number, body: unknown, path: string): AppError {
  if (status === 404) return new AppError("notFound", undefined, {status, path, body});
  if (status === 422) {
    const detail = body && typeof body === "object" && "detail" in body ? body.detail : undefined;
    const text = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((x: any) => `${x?.loc?.join(".") ?? ""} ${x?.msg ?? ""}`).join(" ") : "";
    if (/utf-?8/i.test(text)) return new AppError("encoding", "file", {status, body});
    if (/target/i.test(text)) return new AppError("validation", "target", {status, body});
    if (/csv|file|upload|column|row|class|feature|task/i.test(text)) return new AppError("validation", "file", {status, body});
    return new AppError("validation", undefined, {status, body});
  }
  if (status >= 500) return new AppError("server", undefined, {status, path, body});
  return new AppError("unknown", undefined, {status, path, body});
}

export async function request<T>(path: string, init?: RequestInit & {timeoutMs?: number}): Promise<T> {
  const {timeoutMs = 15000, ...requestInit} = init ?? {};
  if(requestInit.signal?.aborted) throw new AppError("cancelled", undefined, requestInit.signal.reason);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort("timeout"), timeoutMs);
  const onAbort = () => controller.abort(requestInit.signal?.reason);
  requestInit.signal?.addEventListener("abort", onAbort, {once: true});
  let res: Response;
  try {
    res = await fetch(apiPath(path), {...requestInit, signal: controller.signal});
    const text = await res.text();
    let body: unknown;
    try { body = JSON.parse(text); } catch { body = undefined; }
    if (!res.ok) throw classifyDetail(res.status, body, path);
    if (!(res.headers.get("content-type") ?? "").includes("application/json") || body === undefined) {
      throw new AppError("response", undefined, {path, status: res.status, contentType: res.headers.get("content-type"), body: text});
    }
    return body as T;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (controller.signal.aborted) {
      const external = requestInit.signal?.aborted;
      throw new AppError(external ? "cancelled" : "timeout", undefined, error);
    }
    if (error instanceof TypeError) throw new AppError("network", undefined, error);
    console.error("Dashboard API request failure", {path,error});
    throw new AppError("unknown", undefined, error);
  } finally {
    clearTimeout(timeout);
    requestInit.signal?.removeEventListener("abort", onAbort);
  }
}
