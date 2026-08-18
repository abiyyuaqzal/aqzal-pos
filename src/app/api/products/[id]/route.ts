import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, errorMessage } from "@/lib/api";
import { generateDocumentNumber } from "@/lib/generate-document-number";

const schema = z.object({ sku: z.string().trim().min(1), barcode: z.string().trim().optional().default(""), name: z.string().trim().min(1), category: z.string().trim().min(1), purchasePrice: z.number().min(0), sellingPrice: z.number().min(0), stock: z.number().int().min(0), minimumStock: z.number().int().min(0), unit: z.string().trim().min(1) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(["ADMIN", "STAFF_GUDANG"]);
  if (!auth.ok) return apiError(auth.message, auth.status);
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Data produk tidak valid.");
  const input = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
      if (!warehouse) throw new Error("Gudang aktif tidak ditemukan.");
      const current = await tx.product.findUnique({ where: { id }, include: { inventories: { where: { warehouseId: warehouse.id } } } });
      if (!current) throw new Error("Produk tidak ditemukan.");
      const category = await tx.category.upsert({ where: { name: input.category }, update: { isActive: true }, create: { name: input.category } });
      const unit = await tx.unit.upsert({ where: { symbol: input.unit.toUpperCase() }, update: {}, create: { name: input.unit.toUpperCase(), symbol: input.unit.toUpperCase() } });
      await tx.product.update({ where: { id }, data: { sku: input.sku.toUpperCase(), barcode: input.barcode || null, name: input.name, categoryId: category.id, unitId: unit.id, purchasePrice: input.purchasePrice, sellingPrice: input.sellingPrice, minimumStock: input.minimumStock } });

      const inventory = current.inventories[0] ?? await tx.inventory.create({ data: { productId: id, warehouseId: warehouse.id, quantity: 0 } });
      const delta = input.stock - inventory.quantity;
      if (delta !== 0) {
        await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: input.stock } });
        const adjustmentNumber = await generateDocumentNumber(tx, "ADJ");
        const direction = delta > 0 ? "IN" : "OUT";
        const adj = await tx.stockAdjustment.create({ data: { adjustmentNumber, warehouseId: warehouse.id, direction, reason: "CORRECTION", note: "Penyesuaian dari edit produk", userId: auth.user.id, items: { create: { productId: id, quantity: Math.abs(delta) } } } });
        await tx.stockMovement.create({ data: { productId: id, warehouseId: warehouse.id, type: delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT", quantityChange: delta, stockBefore: inventory.quantity, stockAfter: input.stock, referenceType: "STOCK_ADJUSTMENT", referenceId: adj.id, referenceNumber: adjustmentNumber, note: "Penyesuaian dari edit produk", userId: auth.user.id } });
      }
      await tx.auditLog.create({ data: { userId: auth.user.id, action: "PRODUCT_UPDATED", entityType: "Product", entityId: id, description: `Produk ${current.sku} diperbarui.` } });
    });
    return NextResponse.json({ ok: true, message: "Produk berhasil diperbarui." });
  } catch (error) {
    const msg = errorMessage(error);
    if (msg.includes("Unique constraint")) return apiError("SKU atau barcode sudah digunakan.", 409);
    return apiError(msg, 500);
  }
}
