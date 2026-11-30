"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Panel, PanelHeader } from "@/components/ui";
import { EmptyState, LoadingState } from "@/components/states";
import {
  deleteNotification,
  getNotificationPreferences,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from "@/lib/data";
import { formatDate } from "@/lib/format";

export default function NotificationsPage() {
  const [items, setItems] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prefs, setPrefs] = useState({ inApp: true, email: true, push: false, expiryWarningDays: 30 });

  const fetchNotifsPayload = useCallback(async () => {
    const [notifRes, prefRes] = await Promise.all([
      listNotifications({ ...(unreadOnly ? { unreadOnly: "true" } : {}), limit: 100 }),
      getNotificationPreferences().catch(() => null),
    ]);
    return { notifRes, prefRes };
  }, [unreadOnly]);

  const applyNotifsPayload = useCallback(({ notifRes, prefRes }) => {
    setItems(notifRes.notifications || []);
    if (prefRes?.preferences) {
      setPrefs({
        inApp: Boolean(prefRes.preferences.channels?.inApp ?? true),
        email: Boolean(prefRes.preferences.channels?.email ?? true),
        push: Boolean(prefRes.preferences.channels?.push ?? false),
        expiryWarningDays: Number(prefRes.preferences.expiryWarningDays ?? 30),
      });
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyNotifsPayload(await fetchNotifsPayload());
    } catch (err) {
      setError(err?.message || "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [fetchNotifsPayload, applyNotifsPayload]);

  useEffect(() => {
    let active = true;
    fetchNotifsPayload()
      .then((payload) => { if (active) applyNotifsPayload(payload); })
      .catch((err) => { if (active) setError(err?.message || "Could not load notifications."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchNotifsPayload, applyNotifsPayload]);

  async function handleRead(id) {
    setBusy(true);
    try {
      await markNotificationRead(id);
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to mark read.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReadAll() {
    setBusy(true);
    setNotice("");
    try {
      await markAllNotificationsRead();
      setNotice("All notifications marked as read.");
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to mark all read.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id) {
    setBusy(true);
    try {
      await deleteNotification(id);
      await loadData();
    } catch (err) {
      setError(err?.message || "Failed to delete notification.");
    } finally {
      setBusy(false);
    }
  }

  async function savePreferences(e) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await updateNotificationPreferences({
        channels: { inApp: prefs.inApp, email: prefs.email, push: prefs.push },
        expiryWarningDays: Number(prefs.expiryWarningDays),
      });
      setNotice("Notification preferences updated.");
    } catch (err) {
      setError(err?.message || "Could not save preferences.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PanelHeader
        title="Notifications & alerts"
        description="Review carrier document expiry alerts, tender activity, and notification delivery preferences."
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setUnreadOnly((v) => !v)}>
              {unreadOnly ? "Show all" : "Unread only"}
            </Button>
            <Button size="sm" disabled={busy} onClick={handleReadAll}>Mark all read</Button>
          </div>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelHeader title="Inbox" description={`${items.length} notification${items.length === 1 ? "" : "s"}`} />
          {loading ? (
            <LoadingState label="Loading notifications…" />
          ) : items.length === 0 ? (
            <EmptyState title="Inbox clear" description="No notifications match your current filter." />
          ) : (
            <ul className="divide-y divide-ink-800">
              {items.map((n) => (
                <li key={n._id} className="flex items-start justify-between gap-4 px-5 py-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!n.isRead ? <span className="h-2 w-2 rounded-full bg-brand-400" aria-label="Unread" /> : null}
                      <p className="text-sm font-medium text-mist-100">{n.title || n.type}</p>
                      <span className="text-[10px] uppercase text-mist-500">{n.severity || "info"}</span>
                    </div>
                    <p className="text-xs text-mist-300">{n.message}</p>
                    <p className="text-[11px] text-mist-500">{formatDate(n.createdAt, { withTime: true })}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {!n.isRead ? (
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => handleRead(n._id)}>Mark read</Button>
                    ) : null}
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => handleDelete(n._id)}>Dismiss</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Delivery preferences" description="Configure active channels for company alerts." />
          <form onSubmit={savePreferences} className="space-y-4 p-5 text-xs text-mist-200">
            <label className="flex items-center justify-between">
              <span>In-app notifications</span>
              <input type="checkbox" checked={prefs.inApp} onChange={(e) => setPrefs((p) => ({ ...p, inApp: e.target.checked }))} />
            </label>
            <label className="flex items-center justify-between">
              <span>Email notifications</span>
              <input type="checkbox" checked={prefs.email} onChange={(e) => setPrefs((p) => ({ ...p, email: e.target.checked }))} />
            </label>
            <label className="flex items-center justify-between">
              <span>Mobile push alerts</span>
              <input type="checkbox" checked={prefs.push} onChange={(e) => setPrefs((p) => ({ ...p, push: e.target.checked }))} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] uppercase text-mist-500">Document expiry warning days</span>
              <input
                type="number"
                min="1"
                max="180"
                value={prefs.expiryWarningDays}
                onChange={(e) => setPrefs((p) => ({ ...p, expiryWarningDays: e.target.value }))}
                className="w-full rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-xs text-mist-100"
              />
            </label>
            <Button type="submit" size="sm" disabled={busy}>Save preferences</Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
