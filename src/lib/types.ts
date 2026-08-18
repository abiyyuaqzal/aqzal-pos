export type Product = {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  minimumStock: number;
  unit: string;
};

export type CartItem = {
  productId: string;
  name: string;
  sku: string;
  price: number;
  costPrice?: number;
  qty: number;
};

export type Sale = {
  id: string;
  invoice: string;
  createdAt: string;
  cashier: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: "CASH" | "TRANSFER" | "QRIS";
  cashReceived: number;
  change: number;
  status: "COMPLETED" | "CANCELLED";
};

export type StockMovementDemo = {
  id: string;
  createdAt: string;
  productId: string;
  productName: string;
  type: "OPENING" | "SALE" | "ADJUSTMENT_IN" | "ADJUSTMENT_OUT" | "CANCELLED_SALE" | "TRANSFER_IN" | "TRANSFER_OUT" | "STOCK_OPNAME" | "RETURN_PURCHASE";
  quantityChange: number;
  stockAfter: number;
  note: string;
};

export type UserSession = {
  name: string;
  email: string;
  role: "ADMIN" | "KASIR" | "STAFF_GUDANG";
};
