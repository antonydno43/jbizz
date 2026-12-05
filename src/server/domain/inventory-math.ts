/** Weighted-average cost after a stock receipt. Costs are integer minor units per unit. */
export function weightedAverageCost(currentQty: number, currentAvgMinor: number, inQty: number, inUnitCostMinor: number): number {
  if (inQty <= 0) return currentAvgMinor;
  if (currentQty <= 0) return inUnitCostMinor;
  const totalValue = currentQty * currentAvgMinor + inQty * inUnitCostMinor;
  return Math.floor((totalValue + Math.floor((currentQty + inQty) / 2)) / (currentQty + inQty));
}

export function isLowStock(stockQty: number, reorderLevel: number): boolean {
  return reorderLevel > 0 && stockQty <= reorderLevel;
}
