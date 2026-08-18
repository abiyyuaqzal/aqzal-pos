import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, errorMessage } from "@/lib/api";
import { generateDocumentNumber } from "@/lib/generate-document-number";

const productSchema = z.object({
  sku: z.string().trim().min(1).max(60), barcode: z.string().trim().max(120).optional().default(""),
  name: z.string().trim().min(1).max(180), category: z.string().trim().min(1).max(80),
  purchasePrice: z.number().min(0), sellingPrice: z.number().min(0), stock: z.number().int().min(0),
  minimumStock: z.number().int().min(0), unit: z.string().trim().min(1).max(20),
});

export async function POST(request: Request) {
  const auth = await requireUser(["ADMIN", "STAFF_GUDANG"]);
  if (!auth.ok) return apiError(auth.message, auth.status);
  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Data produk tidak valid.");
  const input = parsed.data;

  try {
    const product = await prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
      if (!warehouse) throw new Error("Gudang aktif tidak ditemukan.");
      const category = await tx.category.upsert({ where: { name: input.category }, update: { isActive: true }, create: { name: input.category } });
      const unit = await tx.unit.upsert({ where: { symbol: input.unit.toUpperCase() }, update: {}, create: { name: input.unit.toUpperCase(), symbol: input.unit.toUpperCase() } });
      const created = await tx.product.create({ data: { sku: input.sku.toUpperCase(), barcode: input.barcode || null, name: input.name, categoryId: category.id, unitId: unit.id, purchasePrice: input.purchasePrice, sellingPrice: input.sellingPrice, minimumStock: input.minimumStock } });
      await tx.inventory.create({ data: { productId: created.id, warehouseId: warehouse.id, quantity: input.stock } });
      if (input.stock > 0) {
        const adjustmentNumber = await generateDocumentNumber(tx, "ADJ");
        const adj = await tx.stockAdjustment.create({ data: { adjustmentNumber, warehouseId: warehouse.id, direction: "IN", reason: "CORRECTION", note: "Saldo awal produk", userId: auth.user.id, items: { create: { productId: created.id, quantity: input.stock } } } });
        await tx.stockMovement.create({ data: { productId: created.id, warehouseId: warehouse.id, type: "ADJUSTMENT_IN", quantityChange: input.stock, stockBefore: 0, stockAfter: input.stock, referenceType: "STOCK_ADJUSTMENT", referenceId: adj.id, referenceNumber: adjustmentNumber, note: "Saldo awal produk", userId: auth.user.id } });
      }
      await tx.auditLog.create({ data: { userId: auth.user.id, action: "PRODUCT_CREATED", entityType: "Product", entityId: created.id, description: `Produk ${created.sku} - ${created.name} dibuat.` } });
      return created;
    });
    return NextResponse.json({ ok: true, id: product.id, message: "Produk berhasil ditambahkan ke PostgreSQL." });
  } catch (error) {
    const msg = errorMessage(error);
    if (msg.includes("Unique constraint")) return apiError("SKU atau barcode sudah digunakan.", 409);
    return apiError(msg, 500);
  }
}
