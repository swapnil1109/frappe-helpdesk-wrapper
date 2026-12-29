import { useEffect, useMemo, useState } from "react";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001").replace(/\/+$/, "");

const CATEGORIES = ["bug", "billing", "feature", "access", "general"];
const STATUSES = ["Open", "In Progress", "Resolved"];

async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const detail =
      data && typeof data === "object" && data.detail
        ? typeof data.detail === "string"
          ? data.detail
          : JSON.stringify(data.detail)
        : text || res.statusText;
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }

  return data;
}

export default function App() {
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [history, setHistory] = useState([]);

  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("bug");
  const [requesterEmail, setRequesterEmail] = useState("");

  const [resolutionNote, setResolutionNote] = useState("");

  const [loadingTickets, setLoadingTickets] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  const [errorBanner, setErrorBanner] = useState(null);
  const [infoBanner, setInfoBanner] = useState(null);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) || null,
    [tickets, selectedId]
  );

  async function loadTickets(nextStatus = statusFilter, nextCategory = categoryFilter) {
    setLoadingTickets(true);
    setErrorBanner(null);
    try {
      const params = new URLSearchParams();
      if (nextStatus) params.set("status", nextStatus);
      if (nextCategory) params.set("category", nextCategory);
      const query = params.toString() ? `?${params.toString()}` : "";
      const rows = await apiRequest(`/tickets${query}`);
      const sorted = [...rows].sort((a, b) =>
        String(b.created_at || "").localeCompare(String(a.created_at || ""))
      );
      setTickets(sorted);
      if (sorted.length === 0) {
        setSelectedId(null);
        setHistory([]);
      } else if (!sorted.some((t) => t.id === selectedId)) {
        setSelectedId(sorted[0].id);
      }
    } catch (err) {
      setErrorBanner({
        status: err.status || "ERR",
        message: err.message || "Failed to load tickets.",
      });
    } finally {
      setLoadingTickets(false);
    }
  }

  async function loadHistory(ticketId) {
    if (!ticketId) {
      setHistory([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const rows = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}/history`);
      setHistory(rows);
    } catch (err) {
      setHistory([]);
      setErrorBanner({
        status: err.status || "ERR",
        message: `History load failed: ${err.message}`,
      });
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadTickets(statusFilter, categoryFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    if (selectedId) {
      loadHistory(selectedId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function handleCreateTicket(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrorBanner(null);
    setInfoBanner(null);
    try {
      const created = await apiRequest("/tickets", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          category,
          requester_email: requesterEmail,
        }),
      });
      setTitle("");
      setDescription("");
      setRequesterEmail("");
      setInfoBanner(`Created ticket ${created.id}.`);
      await loadTickets(statusFilter, categoryFilter);
      setSelectedId(created.id);
    } catch (err) {
      setErrorBanner({
        status: err.status || "ERR",
        message: err.message || "Failed to create ticket.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(nextStatus) {
    if (!selectedTicket) return;
    setTransitioning(true);
    setErrorBanner(null);
    setInfoBanner(null);

    const body =
      nextStatus === "Resolved"
        ? { status: nextStatus, resolution_note: resolutionNote }
        : { status: nextStatus };

    try {
      const result = await apiRequest(
        `/tickets/${encodeURIComponent(selectedTicket.id)}/status`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      );
      setResolutionNote("");
      setInfoBanner(
        `Ticket ${result.ticket.id} -> ${result.ticket.status} (history: ${result.history_id}).`
      );
      await loadTickets(statusFilter, categoryFilter);
      await loadHistory(result.ticket.id);
    } catch (err) {
      setErrorBanner({
        status: err.status || "ERR",
        message: err.message || "Status update failed.",
      });
      await loadTickets(statusFilter, categoryFilter);
      await loadHistory(selectedTicket.id);
    } finally {
      setTransitioning(false);
    }
  }

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Helpdesk Console</h1>
          <small style={{ color: "#555" }}>BFF: {API_BASE_URL}</small>
        </div>
        <button type="button" onClick={() => loadTickets()} disabled={loadingTickets}>
          {loadingTickets ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {errorBanner && (
        <div
          role="alert"
          style={{
            padding: 12,
            marginBottom: 14,
            border: "1px solid #c92a2a",
            background: "#fff5f5",
            color: "#a61e1e",
            borderRadius: 6,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <strong>Error ({errorBanner.status}):</strong> {errorBanner.message}
          </div>
          <button type="button" onClick={() => setErrorBanner(null)}>
            Dismiss
          </button>
        </div>
      )}

      {infoBanner && (
        <div
          style={{
            padding: 12,
            marginBottom: 14,
            border: "1px solid #2b8a3e",
            background: "#ebfbee",
            color: "#1f6f31",
            borderRadius: 6,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>{infoBanner}</div>
          <button type="button" onClick={() => setInfoBanner(null)}>
            Dismiss
          </button>
        </div>
      )}

      <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, marginBottom: 20 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Create Ticket</h2>
        <form onSubmit={handleCreateTicket} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            type="email"
            placeholder="Requester email"
            value={requesterEmail}
            onChange={(e) => setRequesterEmail(e.target.value)}
            required
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="submit" disabled={submitting}>
            {submitting ? "Creating..." : "Create Ticket"}
          </button>
          <textarea
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            style={{ gridColumn: "1 / -1" }}
            required
          />
        </form>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 20 }}>
        <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {tickets.length === 0 ? (
            <p style={{ color: "#666" }}>No tickets match the current filter.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {tickets.map((t) => {
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    style={{
                      textAlign: "left",
                      padding: 12,
                      borderRadius: 6,
                      border: active ? "2px solid #1c7ed6" : "1px solid #e0e0e0",
                      background: active ? "#f0f7ff" : "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                      <span>
                        {t.id} — {t.title}
                      </span>
                      <span>{t.status}</span>
                    </div>
                    <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>
                      {t.category} • {t.requester_email} • {t.created_at || ""}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>Ticket Detail & History</h2>
          {!selectedTicket ? (
            <p style={{ color: "#666" }}>Select a ticket to view details.</p>
          ) : (
            <>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {selectedTicket.id}: {selectedTicket.title}
                </div>
                <div style={{ fontSize: 13, color: "#555", margin: "4px 0" }}>
                  Status: <strong>{selectedTicket.status}</strong> | Category: {selectedTicket.category} | Requester:{" "}
                  {selectedTicket.requester_email}
                </div>
                <p style={{ whiteSpace: "pre-wrap", margin: "8px 0" }}>{selectedTicket.description}</p>
                {selectedTicket.resolution_note && (
                  <div style={{ padding: 8, background: "#f8f9fa", borderRadius: 4, fontSize: 13 }}>
                    <strong>Resolution Note:</strong> {selectedTicket.resolution_note}
                  </div>
                )}
              </div>

              <div style={{ borderTop: "1px solid #eee", paddingTop: 12, marginBottom: 16 }}>
                <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Transitions</h3>
                <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  <button
                    type="button"
                    disabled={transitioning || selectedTicket.status !== "Open"}
                    onClick={() => handleTransition("In Progress")}
                  >
                    Move to In Progress
                  </button>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    placeholder="Resolution note (required for Resolved)"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    disabled={transitioning || selectedTicket.status !== "In Progress"}
                    onClick={() => handleTransition("Resolved")}
                  >
                    Resolve
                  </button>
                </div>
              </div>

              <div style={{ borderTop: "1px solid #eee", paddingTop: 12 }}>
                <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>History Timeline</h3>
                {loadingHistory ? (
                  <p style={{ color: "#666" }}>Loading history...</p>
                ) : history.length === 0 ? (
                  <p style={{ color: "#666" }}>No history entries recorded yet.</p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {history.map((h) => (
                      <li key={h.id} style={{ marginBottom: 8 }}>
                        <div>
                          <strong>{h.from_status || "—"}</strong> → <strong>{h.to_status}</strong>{" "}
                          <span style={{ color: "#666", fontSize: 12 }}>({h.changed_at})</span>
                        </div>
                        {h.resolution_note && <div style={{ fontSize: 13 }}>Note: {h.resolution_note}</div>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
