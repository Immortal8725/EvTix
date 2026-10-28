"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, SESSION_EVENT } from "@/lib/api";

/** Loads one admin API path. The API enforces ADMIN / SUPER_ADMIN on every call; the UI only mirrors it. */
export function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [path]);
  useEffect(() => {
    load();
    // After a role switch the token changes; fetch again instead of keeping "Admins only".
    window.addEventListener(SESSION_EVENT, load);
    return () => window.removeEventListener(SESSION_EVENT, load);
  }, [load]);
  return { data, error, reload: load };
}

export async function adminAction(method: string, path: string, body: unknown, done: string) {
  try {
    await api(path, { method, body: JSON.stringify(body ?? {}) });
    toast.success(done);
    return true;
  } catch (e) {
    toast.error((e as Error).message);
    return false;
  }
}

export type Overview = {
  role: string;
  superAdmin: boolean;
  pendingOrganisers: number;
  openReports: number;
  liveEvents: number;
  activeEvents: number;
  todayOrders: number;
  todaySales: number;
  adminRefundLimit: number;
  pendingPayouts?: number;
};

export { ADMIN_TABS, tabsFor } from "./admin-tabs";
