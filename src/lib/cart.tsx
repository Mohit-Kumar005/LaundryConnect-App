import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface CartLine {
  priceId: string;
  clothingItemId: string;
  serviceId: string;
  itemName: string;
  serviceName: string;
  unitPrice: number;
  quantity: number;
}

export interface CartState {
  vendorId: string | null;
  vendorSlug: string | null;
  vendorName: string | null;
  lines: CartLine[];
}

const EMPTY: CartState = { vendorId: null, vendorSlug: null, vendorName: null, lines: [] };
const STORAGE_KEY = "laundryconnect.cart.v1";

interface CartApi extends CartState {
  count: number;
  subtotal: number;
  setVendor: (v: { id: string; slug: string; name: string }) => void;
  setQuantity: (line: Omit<CartLine, "quantity">, quantity: number) => void;
  quantityOf: (priceId: string) => number;
  clear: () => void;
}

const CartContext = createContext<CartApi | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CartState>(EMPTY);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setState({ ...EMPTY, ...(JSON.parse(raw) as CartState) });
    } catch {
      /* ignore corrupted cart */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable */
    }
  }, [state]);

  const api = useMemo<CartApi>(() => {
    const count = state.lines.reduce((n, l) => n + l.quantity, 0);
    const subtotal = state.lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);
    return {
      ...state,
      count,
      subtotal,
      quantityOf: (priceId) => state.lines.find((l) => l.priceId === priceId)?.quantity ?? 0,
      setVendor: (v) =>
        setState((prev) =>
          prev.vendorId === v.id
            ? { ...prev, vendorSlug: v.slug, vendorName: v.name }
            : { vendorId: v.id, vendorSlug: v.slug, vendorName: v.name, lines: [] },
        ),
      setQuantity: (line, quantity) =>
        setState((prev) => {
          const others = prev.lines.filter((l) => l.priceId !== line.priceId);
          return { ...prev, lines: quantity > 0 ? [...others, { ...line, quantity }] : others };
        }),
      clear: () => setState(EMPTY),
    };
  }, [state]);

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
