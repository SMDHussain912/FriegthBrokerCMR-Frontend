"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Subscribes to tenant-isolated Server-Sent Events at /api/realtime/events.
 * Calls `onEvent` whenever an operational event (load.created, load.updated, etc.) arrives.
 */
export function useRealtimeEvents(onEvent, enabled = true) {
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") {
      return undefined;
    }

    const source = new EventSource("/api/realtime/events", { withCredentials: true });

    const handleConnected = () => {
      setConnected(true);
    };

    const handleOperationalEvent = (event) => {
      setLastEventAt(new Date().toISOString());
      try {
        const parsed = JSON.parse(event.data);
        if (onEventRef.current) onEventRef.current(parsed);
      } catch {
        if (onEventRef.current) onEventRef.current({ type: event.type });
      }
    };

    source.addEventListener("connected", handleConnected);
    source.addEventListener("load.created", handleOperationalEvent);
    source.addEventListener("load.updated", handleOperationalEvent);
    source.addEventListener("dispatch.updated", handleOperationalEvent);
    source.addEventListener("tender.updated", handleOperationalEvent);

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      setConnected(false);
      source.close();
    };
  }, [enabled]);

  return { connected, lastEventAt };
}
