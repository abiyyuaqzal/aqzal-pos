import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, errorMessage } from "@/lib/api";

const schema = z.object({ reason: z.string().trim().min(3).max(300).default("Pembatalan transaksi oleh admin") });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(["ADMIN"]);
  if (!auth.ok) return apiError(auth.message, auth.status);
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return apiError("Alasan pembatalan tidak valid.");

  try {
    await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id }, include: { items: true } });
      if (!sale) throw new Error("Transaksi tidak ditemukan.");
      if (sale.status === "CANCELLED") throw new Error("Transaksi sudah dibatalkan sebelumnya.");
      // Claim cancellation atomically. A concurrent second request will get count=0
      // after the first transaction commits, preventing stock from being returned twice.
      const claimed = await tx.sale.updateMany({
        where: { id, status: "COMPLETED" },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: auth.user.id, cancelReason: parsed.data.reason },
      });
      if (claimed.count !== 1) throw new Error("Transaksi sedang/sudah dibatalkan oleh proses lain.");
      for (const item of sale.items) {
        let inventory = await tx.inventory.findUnique({ where: { productId_warehouseId: { productId: item.productId, warehouseId: sale.warehouseId } } });
        if (!inventory) inventory = await tx.inventory.create({ data: { productId: item.productId, warehouseId: sale.warehouseId, quantity: 0 } });
        const updated = await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: { increment: item.quantity } } });
        await tx.stockMovement.create({ data: { productId: item.productId, warehouseId: sale.warehouseId, type: "RETURN_SALE", quantityChange: item.quantity, stockBefore: updated.quantity - item.quantity, stockAfter: updated.quantity, referenceType: "SALE", referenceId: sale.id, referenceNumber: sale.saleNumber, note: `Pembatalan ${sale.saleNumber}: ${parsed.data.reason}`, userId: auth.user.id } });
      }
      await tx.auditLog.create({ data: { userId: auth.user.id, action: "SALE_CANCELLED", entityType: "Sale", entityId: sale.id, description: `${sale.saleNumber} dibatalkan. ${parsed.data.reason}` } });
    });
    return NextResponse.json({ ok: true, message: "Transaksi dibatalkan dan stok dikembalikan." });
  } catch (error) {
    return apiError(errorMessage(error), 400);
  }
}
