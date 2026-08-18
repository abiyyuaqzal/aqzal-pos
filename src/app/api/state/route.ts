import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError } from "@/lib/api";

function paymentLabel(method: string): "CASH" | "TRANSFER" | "QRIS" {
  if (method === "QRIS") return "QRIS";
  if (method === "CASH") return "CASH";
  return "TRANSFER";
}

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return apiError(auth.message, auth.status);

  const warehouse = await prisma.warehouse.findFirst({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
  if (!warehouse) return apiError("Belum ada gudang aktif. Jalankan seed database terlebih dahulu.", 500);

  const [settings, productsDb, salesDb, movementsDb] = await Promise.all([
    prisma.storeSetting.findUnique({ where: { id: 1 } }),
    prisma.product.findMany({
      where: { isActive: true, deletedAt: null },
      include: { category: true, unit: true, inventories: { where: { warehouseId: warehouse.id } } },
      orderBy: { name: "asc" },
    }),
    prisma.sale.findMany({
      where: { warehouseId: warehouse.id },
      include: { cashier: true, items: true, payments: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.stockMovement.findMany({
      where: { warehouseId: warehouse.id }, include: { product: true }, orderBy: { createdAt: "desc" }, take: 300,
    }),
  ]);

  const products = productsDb.map((p) => ({
    id: p.id, sku: p.sku, barcode: p.barcode ?? "", name: p.name, category: p.category.name,
    purchasePrice: Number(p.purchasePrice), sellingPrice: Number(p.sellingPrice), stock: p.inventories[0]?.quantity ?? 0,
    minimumStock: p.minimumStock, unit: p.unit.symbol,
  }));

  const sales = salesDb.map((s) => {
    const payment = s.payments[0];
    return {
      id: s.id, invoice: s.saleNumber, createdAt: s.createdAt.toISOString(), cashier: s.cashier.name,
      items: s.items.map((i) => ({ productId: i.productId, name: i.productNameSnapshot, sku: productsDb.find((p) => p.id === i.productId)?.sku ?? "", price: Number(i.unitPriceSnapshot), costPrice: Number(i.costPriceSnapshot), qty: i.quantity })),
      subtotal: Number(s.subtotal), discount: Number(s.discountTotal), total: Number(s.grandTotal),
      paymentMethod: paymentLabel(payment?.method ?? "OTHER"), cashReceived: Number(payment?.amountReceived ?? payment?.amount ?? s.grandTotal),
      change: Number(payment?.changeAmount ?? 0), status: s.status,
    };
  });

  const movements = movementsDb.map((m) => ({
    id: m.id, createdAt: m.createdAt.toISOString(), productId: m.productId, productName: m.product.name,
    type: m.type === "RETURN_SALE" ? "CANCELLED_SALE" : m.type === "PURCHASE" ? "OPENING" : m.type,
    quantityChange: m.quantityChange, stockAfter: m.stockAfter, note: m.note ?? m.referenceNumber,
  }));

  return NextResponse.json({
    ok: true,
    data: { products, sales, movements, storeName: settings?.storeName ?? "Aqzal POS", warehouseName: warehouse.name },
  });
}
