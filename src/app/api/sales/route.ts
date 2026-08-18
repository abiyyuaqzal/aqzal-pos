import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, errorMessage } from "@/lib/api";
import { generateDocumentNumber } from "@/lib/generate-document-number";

const schema = z.object({
  items: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().positive() })).min(1),
  discount: z.number().min(0).default(0), paymentMethod: z.enum(["CASH", "QRIS", "TRANSFER"]), cashReceived: z.number().min(0).default(0),
});

export async function POST(request: Request) {
  const auth = await requireUser(["ADMIN", "KASIR"]);
  if (!auth.ok) return apiError(auth.message, auth.status);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Data transaksi tidak valid.");
  const input = parsed.data;

  const aggregated = new Map<string, number>();
  for (const item of input.items) aggregated.set(item.productId, (aggregated.get(item.productId) ?? 0) + item.qty);

  try {
    const sale = await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
      if (!warehouse) throw new Error("Gudang aktif tidak ditemukan.");
      const products = await tx.product.findMany({ where: { id: { in: [...aggregated.keys()] }, isActive: true, deletedAt: null } });
      if (products.length !== aggregated.size) throw new Error("Ada produk yang tidak ditemukan atau sudah nonaktif.");

      const lines = products.map((p) => ({ product: p, qty: aggregated.get(p.id) ?? 0 }));
      const subtotal = lines.reduce((sum, line) => sum + Number(line.product.sellingPrice) * line.qty, 0);
      const discount = Math.min(input.discount, subtotal);
      const grandTotal = subtotal - discount;
      if (input.paymentMethod === "CASH" && input.cashReceived < grandTotal) throw new Error("Uang tunai kurang dari total transaksi.");

      const stockChanges: Array<{ productId: string; qty: number; before: number; after: number }> = [];
      for (const line of lines) {
        const inventory = await tx.inventory.findUnique({ where: { productId_warehouseId: { productId: line.product.id, warehouseId: warehouse.id } } });
        if (!inventory) throw new Error(`Stok ${line.product.name} belum tersedia di ${warehouse.name}.`);
        const changed = await tx.inventory.updateMany({ where: { id: inventory.id, quantity: { gte: line.qty } }, data: { quantity: { decrement: line.qty } } });
        if (changed.count !== 1) throw new Error(`Stok ${line.product.name} tidak mencukupi.`);
        const after = (await tx.inventory.findUniqueOrThrow({ where: { id: inventory.id } })).quantity;
        stockChanges.push({ productId: line.product.id, qty: line.qty, before: after + line.qty, after });
      }

      const invoice = await generateDocumentNumber(tx, "INV");
      const paymentMethod = input.paymentMethod === "TRANSFER" ? "BANK_TRANSFER" : input.paymentMethod;
      const created = await tx.sale.create({
        data: {
          saleNumber: invoice, warehouseId: warehouse.id, cashierId: auth.user.id, subtotal, discountTotal: discount, grandTotal,
          items: { create: lines.map((line) => ({ productId: line.product.id, productNameSnapshot: line.product.name, quantity: line.qty, unitPriceSnapshot: line.product.sellingPrice, costPriceSnapshot: line.product.purchasePrice, lineTotal: Number(line.product.sellingPrice) * line.qty })) },
          payments: { create: { method: paymentMethod, amount: grandTotal, amountReceived: input.paymentMethod === "CASH" ? input.cashReceived : grandTotal, changeAmount: input.paymentMethod === "CASH" ? input.cashReceived - grandTotal : 0 } },
        }, include: { items: true, payments: true, cashier: true },
      });

      for (const change of stockChanges) {
        await tx.stockMovement.create({ data: { productId: change.productId, warehouseId: warehouse.id, type: "SALE", quantityChange: -change.qty, stockBefore: change.before, stockAfter: change.after, referenceType: "SALE", referenceId: created.id, referenceNumber: invoice, note: `Penjualan ${invoice}`, userId: auth.user.id } });
      }
      await tx.auditLog.create({ data: { userId: auth.user.id, action: "SALE_COMPLETED", entityType: "Sale", entityId: created.id, description: `${invoice} selesai, total Rp ${grandTotal.toLocaleString("id-ID")}.` } });
      return created;
    });

    const payment = sale.payments[0];
    return NextResponse.json({ ok: true, message: "Transaksi berhasil disimpan ke PostgreSQL.", sale: {
      id: sale.id, invoice: sale.saleNumber, createdAt: sale.createdAt.toISOString(), cashier: sale.cashier.name,
      items: sale.items.map((i) => ({ productId: i.productId, name: i.productNameSnapshot, sku: "", price: Number(i.unitPriceSnapshot), costPrice: Number(i.costPriceSnapshot), qty: i.quantity })),
      subtotal: Number(sale.subtotal), discount: Number(sale.discountTotal), total: Number(sale.grandTotal), paymentMethod: input.paymentMethod,
      cashReceived: Number(payment?.amountReceived ?? sale.grandTotal), change: Number(payment?.changeAmount ?? 0), status: sale.status,
    } });
  } catch (error) {
    return apiError(errorMessage(error), 400);
  }
}
