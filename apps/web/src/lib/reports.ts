import type { PaymentMethod } from './types';

export interface DashboardData {
  range: { from: string; to: string };
  revenueCents: number;
  salesCount: number;
  averageTicketCents: number;
  grossMarginCents: number;
  marginPct: number;
  lowStockCount: number;
  stockValueCents: number;
  previous: {
    revenueCents: number;
    salesCount: number;
    averageTicketCents: number;
    grossMarginCents: number;
  };
  dailySales: { date: string; revenueCents: number; salesCount: number }[];
  stockValueDaily: { date: string; valueCents: number }[];
  topProducts: {
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    revenueCents: number;
  }[];
  byPaymentMethod: { method: PaymentMethod; revenueCents: number; salesCount: number }[];
  byCategory: { categoryId: string; name: string; revenueCents: number }[];
}

export interface SalesReport {
  data: {
    period: string;
    salesCount: number;
    canceledCount: number;
    revenueCents: number;
    discountCents: number;
    costCents: number;
    marginCents: number;
    averageTicketCents: number;
  }[];
  totals: {
    salesCount: number;
    canceledCount: number;
    revenueCents: number;
    discountCents: number;
    costCents: number;
    marginCents: number;
  };
}

export interface AbcReport {
  data: {
    productId: string;
    sku: string;
    name: string;
    category: string;
    quantity: number;
    revenueCents: number;
    share: number;
    cumulativeShare: number;
    class: 'A' | 'B' | 'C';
  }[];
  summary: Record<'A' | 'B' | 'C', { products: number; revenueCents: number; share: number }>;
}

export interface ReorderReport {
  data: {
    productId: string;
    sku: string;
    name: string;
    unit: string;
    category: string;
    supplier: string | null;
    stockQty: number;
    minStock: number;
    sold30d: number;
    daysOfCover: number | null;
    suggestedQty: number;
    estimatedCostCents: number;
  }[];
  totals: { products: number; estimatedCostCents: number };
}

export interface ValuationReport {
  data: {
    categoryId: string;
    name: string;
    products: number;
    units: number;
    costValueCents: number;
    saleValueCents: number;
    potentialMarginCents: number;
  }[];
  totals: {
    products: number;
    units: number;
    costValueCents: number;
    saleValueCents: number;
    potentialMarginCents: number;
  };
}
