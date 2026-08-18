"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { CartItem, Product, Sale, StockMovementDemo, UserSession } from "@/lib/types";

type NewProduct = Omit<Product, "id">;
type CheckoutInput = { items: CartItem[]; discount: number; paymentMethod: Sale["paymentMethod"]; cashReceived: number };
type ActionResult = { ok: boolean; message: string; sale?: Sale };

type AppContextValue = {
  ready: boolean;
  loading: boolean;
  error: string;
  user: UserSession | null;
  products: Product[];
  sales: Sale[];
  movements: StockMovementDemo[];
  storeName: string;
  warehouseName: string;
  login: (email: string, password: string) => Promise<ActionResult>;
  logout: () => Promise<void>;
  refreshData: () => Promise<boolean>;
  addProduct: (product: NewProduct) => Promise<ActionResult>;
  updateProduct: (id: string, product: NewProduct) => Promise<ActionResult>;
  adjustStock: (productId: string, delta: number, note: string) => Promise<ActionResult>;
  checkout: (input: CheckoutInput) => Promise<ActionResult>;
  cancelSale: (saleId: string, reason?: string) => Promise<ActionResult>;
};

const AppContext = createContext<AppContextValue | null>(null);

async function jsonRequest(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json" } });
  const body = await response.json().catch(() => ({ ok: false, message: `HTTP ${response.status}` }));
  return { response, body };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [user, setUser] = useState<UserSession | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<StockMovementDemo[]>([]);
  const [storeName, setStoreName] = useState("Aqzal POS");
  const [warehouseName, setWarehouseName] = useState("Gudang Utama");

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const { response, body } = await jsonRequest("/api/state");
      if (response.status === 401) {
        setUser(null);
        setProducts([]); setSales([]); setMovements([]);
        return false;
      }
      if (!response.ok || !body.ok) throw new Error(body.message ?? "Gagal mengambil data dari server.");
      setProducts(body.data.products ?? []);
      setSales(body.data.sales ?? []);
      setMovements(body.data.movements ?? []);
      setStoreName(body.data.storeName ?? "Aqzal POS");
      setWarehouseName(body.data.warehouseName ?? "Gudang Utama");
      setError("");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat terhubung ke backend.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { body } = await jsonRequest("/api/auth/session");
        if (!active) return;
        const session = body.user as UserSession | null;
        setUser(session);
        if (session) await refreshData();
      } catch {
        if (active) setError("Backend tidak dapat dihubungi. Periksa PostgreSQL dan API server.");
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => { active = false; };
  }, [refreshData]);

  const login = useCallback(async (email: string, password: string): Promise<ActionResult> => {
    try {
      const { response, body } = await jsonRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      if (!response.ok || !body.ok) return { ok: false, message: body.message ?? "Login gagal." };
      setUser(body.user as UserSession);
      await refreshData();
      return { ok: true, message: "Login berhasil." };
    } catch {
      return { ok: false, message: "Tidak dapat menghubungi server login." };
    }
  }, [refreshData]);

  const logout = useCallback(async () => {
    try { await jsonRequest("/api/auth/logout", { method: "POST" }); } catch { /* session akan tetap dibersihkan di UI */ }
    setUser(null); setProducts([]); setSales([]); setMovements([]);
  }, []);

  const mutate = useCallback(async (url: string, method: "POST" | "PATCH", payload: unknown): Promise<ActionResult> => {
    try {
      const { response, body } = await jsonRequest(url, { method, body: JSON.stringify(payload) });
      if (!response.ok || !body.ok) return { ok: false, message: body.message ?? "Operasi gagal." };
      await refreshData();
      return { ok: true, message: body.message ?? "Berhasil.", sale: body.sale as Sale | undefined };
    } catch {
      return { ok: false, message: "Tidak dapat menghubungi API server." };
    }
  }, [refreshData]);

  const addProduct = useCallback((product: NewProduct) => mutate("/api/products", "POST", product), [mutate]);
  const updateProduct = useCallback((id: string, product: NewProduct) => mutate(`/api/products/${id}`, "PATCH", product), [mutate]);
  const adjustStock = useCallback((productId: string, delta: number, note: string) => mutate("/api/inventory/adjust", "POST", { productId, delta, note }), [mutate]);
  const checkout = useCallback((input: CheckoutInput) => mutate("/api/sales", "POST", { items: input.items.map(({ productId, qty }) => ({ productId, qty })), discount: input.discount, paymentMethod: input.paymentMethod, cashReceived: input.cashReceived }), [mutate]);
  const cancelSale = useCallback((saleId: string, reason = "Pembatalan transaksi oleh admin") => mutate(`/api/sales/${saleId}/cancel`, "POST", { reason }), [mutate]);

  const value = useMemo<AppContextValue>(() => ({ ready, loading, error, user, products, sales, movements, storeName, warehouseName, login, logout, refreshData, addProduct, updateProduct, adjustStock, checkout, cancelSale }), [ready, loading, error, user, products, sales, movements, storeName, warehouseName, login, logout, refreshData, addProduct, updateProduct, adjustStock, checkout, cancelSale]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
