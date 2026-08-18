import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, errorMessage } from "@/lib/api";
import { generateDocumentNumber } from "@/lib/generate-document-number";

const schema = z.object({ productId: z.string().min(1), delta: z.number().int().refine((n) => n !== 0), note: z.string().trim().max(300).optional().default("") });

export async function POST(request: Request) {
  const auth = await requireUser(["ADMIN", "STAFF_GUDANG"]);
  if (!auth.ok) return apiError(auth.message, auth.status);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Data penyesuaian stok tidak valid.");
  const { productId, delta, note } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
      if (!warehouse) throw new Error("Gudang aktif tidak ditemukan.");
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new Error("Produk tidak ditemukan.");
      let inventory = await tx.inventory.findUnique({ where: { productId_warehouseId: { productId, warehouseId: warehouse.id } } });
      if (!inventory) inventory = await tx.inventory.create({ data: { productId, warehouseId: warehouse.id, quantity: 0 } });

      let stockAfter: number;
      if (delta < 0) {
        const changed = await tx.inventory.updateMany({ where: { id: inventory.id, quantity: { gte: Math.abs(delta) } }, data: { quantity: { decrement: Math.abs(delta) } } });
        if (changed.count !== 1) throw new Error("Stok tidak mencukupi untuk barang keluar.");
        stockAfter = (await tx.inventory.findUniqueOrThrow({ where: { id: inventory.id } })).quantity;
      } else {
        stockAfter = (await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: { increment: delta } } })).quantity;
      }
      const stockBefore = stockAfter - delta;
      const adjustmentNumber = await generateDocumentNumber(tx, "ADJ");
      const adj = await tx.stockAdjustment.create({ data: { adjustmentNumber, warehouseId: warehouse.id, direction: delta > 0 ? "IN" : "OUT", reason: "CORRECTION", note: note || "Penyesuaian stok manual", userId: auth.user.id, items: { create: { productId, quantity: Math.abs(delta) } } } });
      await tx.stockMovement.create({ data: { productId, warehouseId: warehouse.id, type: delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT", quantityChange: delta, stockBefore, stockAfter, referenceType: "STOCK_ADJUSTMENT", referenceId: adj.id, referenceNumber: adjustmentNumber, note: note || "Penyesuaian stok manual", userId: auth.user.id } });
      await tx.auditLog.create({ data: { userId: auth.user.id, action: "STOCK_ADJUSTMENT", entityType: "Product", entityId: productId, description: `${product.name}: ${delta > 0 ? "+" : ""}${delta} unit (${stockBefore} → ${stockAfter}).` } });
    });
    return NextResponse.json({ ok: true, message: "Stok berhasil diperbarui di database." });
  } catch (error) {
    return apiError(errorMessage(error), 400);
  }
}
