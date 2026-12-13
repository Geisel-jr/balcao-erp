export type PermissionKey =
  | 'products:read'
  | 'products:write'
  | 'stock:read'
  | 'stock:adjust'
  | 'purchases:read'
  | 'purchases:create'
  | 'sales:create'
  | 'sales:read'
  | 'sales:read_all'
  | 'sales:cancel'
  | 'reports:read'
  | 'audit:read'
  | 'users:manage';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface Paged<T> {
  data: T[];
  meta: PageMeta;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string; label: string };
  permissions: PermissionKey[];
}

export interface Ref {
  id: string;
  name: string;
}

export interface Category extends Ref {
  description: string | null;
  productCount: number;
}

export interface Supplier extends Ref {
  document: string | null;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  active: boolean;
  productCount?: number;
  purchaseCount?: number;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  unit: string;
  categoryId: string;
  supplierId: string | null;
  category: Ref;
  supplier: Ref | null;
  costCents: number;
  priceCents: number;
  minStock: number;
  stockQty: number;
  active: boolean;
  updatedAt: string;
}

export type MovementType =
  'PURCHASE' | 'SALE' | 'SALE_CANCEL' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'LOSS';

export interface Movement {
  id: string;
  type: MovementType;
  quantity: number;
  unitCostCents: number | null;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
  product: { id: string; sku: string; name: string; unit: string };
  user: Ref;
  sale: { id: string; number: number } | null;
  purchase: { id: string; number: number } | null;
}

export type PaymentMethod = 'PIX' | 'DEBIT' | 'CREDIT' | 'CASH';

export interface SaleSummary {
  id: string;
  number: number;
  customerName: string | null;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  status: 'COMPLETED' | 'CANCELED';
  createdAt: string;
  itemCount: number;
  user: Ref;
}

export interface SaleItem {
  id: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  totalCents: number;
  product: { id: string; sku: string; name: string; unit: string };
}

export interface SaleDetail extends Omit<SaleSummary, 'itemCount'> {
  items: SaleItem[];
  canceledAt: string | null;
  cancelReason: string | null;
  canceledBy: Ref | null;
}

export interface PurchaseSummary {
  id: string;
  number: number;
  invoiceNumber: string | null;
  note: string | null;
  totalCents: number;
  createdAt: string;
  itemCount: number;
  supplier: Ref;
  user: Ref;
}

export interface PurchaseDetail extends Omit<PurchaseSummary, 'itemCount'> {
  supplier: Ref & { document: string | null };
  items: {
    id: string;
    quantity: number;
    unitCostCents: number;
    totalCents: number;
    product: { id: string; sku: string; name: string; unit: string };
  }[];
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role: { id: string; name: string; label: string };
}

export interface Role {
  id: string;
  name: string;
  label: string;
  description: string | null;
  permissions: PermissionKey[];
  userCount: number;
}

export interface PermissionInfo {
  key: PermissionKey;
  label: string;
  group: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  data: unknown;
  ip: string | null;
  createdAt: string;
  user: Ref | null;
}
