import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { items, organizations, stockMovements } from "@/db/schema";
import { DomainError } from "./errors";
import { writeAudit, type Actor, type Tx } from "./audit";
import { weightedAverageCost } from "./inventory-math";

export type MovementInput = {
  orgId: string;
  userId: string;
  itemId: string;
  qtyDelta: number;
  unitCostMinor?: number | null;
  reason: "purchase" | "sale" | "adjustment" | "opening" | "transfer";
  refType?: string;
  refId?: string;
  note?: string;
};

/**
 * Appends a stock movement and refreshes the cached quantity inside the caller's transaction.
 * The item row is locked (SELECT … FOR UPDATE) so concurrent sales cannot drive stock negative
 * when negative inventory is disabled. Weighted-average cost is updated on receipts.
 */
export async function recordMovement(tx: Tx, p: MovementInput): Promise<{ newQty: number }> {
  if (!Number.isInteger(p.qtyDelta) || p.qtyDelta === 0) throw new DomainError("Quantity must be a non-zero whole number");
  const [item] = await tx
    .select()
    .from(items)
    .where(and(eq(items.id, p.itemId), eq(items.orgId, p.orgId)))
    .for("update");
  if (!item) throw new DomainError("Item not found");
  const [org] = await tx.select({ allowNeg: organizations.allowNegativeStock }).from(organizations).where(eq(organizations.id, p.orgId));
  const newQty = item.stockQty + p.qtyDelta;
  if (newQty < 0 && !org?.allowNeg) {
    throw new DomainError(`Not enough stock for ${item.name}: ${item.stockQty} available, ${-p.qtyDelta} requested.`, "insufficient_stock");
  }
  let cost = item.costMinor;
  if (p.qtyDelta > 0 && p.unitCostMinor != null) {
    cost = weightedAverageCost(item.stockQty, item.costMinor, p.qtyDelta, p.unitCostMinor);
  }
  await tx.insert(stockMovements).values({
    orgId: p.orgId,
    itemId: p.itemId,
    qtyDelta: p.qtyDelta,
    unitCostMinor: p.unitCostMinor ?? (p.qtyDelta < 0 ? item.costMinor : null),
    reason: p.reason,
    refType: p.refType ?? null,
    refId: p.refId ?? null,
    note: p.note ?? null,
    createdBy: p.userId,
  });
  await tx.update(items).set({ stockQty: newQty, costMinor: cost }).where(eq(items.id, item.id));
  return { newQty };
}

export async function createItem(
  actor: Actor,
  input: { sku: string; name: string; hsn?: string | null; unit: string; priceMinor: number; costMinor: number; gstRateBp: number; reorderLevel: number; openingQty: number },
): Promise<string> {
  return db.transaction(async (tx) => {
    const sku = input.sku.trim().toUpperCase();
    const [dup] = await tx.select({ id: items.id }).from(items).where(and(eq(items.orgId, actor.orgId), eq(items.sku, sku))).limit(1);
    if (dup) throw new DomainError(`SKU ${sku} already exists`);
    const [row] = await tx
      .insert(items)
      .values({ orgId: actor.orgId, sku, name: input.name.trim(), hsn: input.hsn || null, unit: input.unit, priceMinor: input.priceMinor, costMinor: input.costMinor, gstRateBp: input.gstRateBp, reorderLevel: input.reorderLevel })
      .returning({ id: items.id });
    if (input.openingQty > 0) {
      await recordMovement(tx, { orgId: actor.orgId, userId: actor.userId, itemId: row.id, qtyDelta: input.openingQty, unitCostMinor: input.costMinor, reason: "opening", note: "Opening stock" });
    }
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "item.created", entityType: "item", entityId: row.id, metadata: { sku } });
    return row.id;
  });
}

/** Manual stock changes (receipts/adjustments) — always audited. */
export async function adjustStock(
  actor: Actor,
  input: { itemId: string; qtyDelta: number; unitCostMinor?: number | null; reason: "purchase" | "adjustment"; note?: string },
): Promise<{ newQty: number }> {
  return db.transaction(async (tx) => {
    const res = await recordMovement(tx, { orgId: actor.orgId, userId: actor.userId, ...input });
    await writeAudit(tx, {
      orgId: actor.orgId,
      userId: actor.userId,
      action: input.reason === "purchase" ? "stock.received" : "stock.adjusted",
      entityType: "item",
      entityId: input.itemId,
      metadata: { qtyDelta: input.qtyDelta, newQty: res.newQty },
    });
    return res;
  });
}

export async function listMovements(orgId: string, itemId?: string, limit = 100) {
  const where = itemId ? and(eq(stockMovements.orgId, orgId), eq(stockMovements.itemId, itemId)) : eq(stockMovements.orgId, orgId);
  return db
    .select({ m: stockMovements, itemName: items.name, sku: items.sku })
    .from(stockMovements)
    .innerJoin(items, eq(items.id, stockMovements.itemId))
    .where(where)
    .orderBy(desc(stockMovements.createdAt))
    .limit(limit);
}
