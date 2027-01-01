const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001"
).replace(/\/+$/, "");

async function requestJson(path, init = {}) {
  const url = `${API_BASE}${path}`;
  let res;
  try {
    res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(init.headers || {}) },
      ...init,
    });
  } catch {
    throw {
      title: "BFF Unreachable",
      message: `Could not reach Python BFF at ${API_BASE}. Confirm ticket-bff is running.`,
    };
  }

  const rawText = await res.text();
  let parsed = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = rawText;
  }

  if (!res.ok) {
    const detail = parsed?.detail;
    const fields = Array.isArray(detail)
      ? detail.reduce((acc, item) => {
          const key = Array.isArray(item?.loc) ? item.loc.slice(-1)[0] : "body";
          if (key && item?.msg) {
            acc[key] = [...(acc[key] || []), String(item.msg)];
          }
          return acc;
        }, {})
      : detail?.fields || parsed?.errors;

    throw {
      statusCode: res.status,
      title:
        res.status === 409 || res.status === 422
          ? "Validation or Transition Rejected"
          : `BFF Request Failed (${res.status})`,
      message:
        detail?.message ||
        parsed?.message ||
        (typeof detail === "string" ? detail : null) ||
        "The BFF rejected the request.",
      fields,
    };
  }

  return parsed;
}

export const ticketsApi = {
  baseUrl: API_BASE,
  list(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.category) params.set("category", filters.category);
    const qs = params.toString();
    return requestJson(`/tickets${qs ? `?${qs}` : ""}`);
  },
  get(id) {
    return requestJson(`/tickets/${encodeURIComponent(id)}`);
  },
  history(ticketId) {
    return requestJson(`/tickets/${encodeURIComponent(ticketId)}/history`);
  },
  create(payload) {
    return requestJson("/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateStatus(ticketId, payload) {
    return requestJson(`/tickets/${encodeURIComponent(ticketId)}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};
