export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'paid';

export interface ProductSize {
  id: string;
  nameAr: string;
  nameEn: string;
  priceDelta: number;
}

export interface ProductExtra {
  id: string;
  nameAr: string;
  nameEn: string;
  price: number;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  sortOrder: number;
  active: boolean;
}

export interface Product {
  id: string;
  categoryId: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  price: number;
  imageUrl: string;
  available: boolean;
  featured: boolean;
  specialOfferLabel?: string;
  sizes: ProductSize[];
  extras: ProductExtra[];
  archived?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CafeTable {
  id: string;
  tableNumber: number;
  labelAr: string;
  seats: number;
  zoneAr: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  productNameEn?: string;
  quantity: number;
  unitPrice: number;
  selectedSize?: string;
  extras: string[];
  notes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  trackingToken: string;
  tableId: string;
  tableNumber: number;
  customerName?: string;
  customerNotes?: string;
  customerUid?: string | null;
  items: OrderItem[];
  subtotal: number;
  serviceFee: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  cancelReason?: string;
  acceptedBy?: string;
  paidBy?: string;
  paidAt?: number | unknown;
  createdAt: number | unknown;
  updatedAt: number | unknown;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  quantity: number;
  selectedSize?: ProductSize;
  selectedExtras: ProductExtra[];
  notes: string;
}

export interface CafeSettings {
  id: string;
  cafeNameAr: string;
  cafeNameEn: string;
  branchLocationAr: string;
  allowManualTableSelection: boolean;
  serviceFeePercent: number;
  acceptingOrders: boolean;
  appUrl?: string;
  updatedAt?: unknown;
}

export interface StaffUser {
  uid?: string;
  email: string;
  displayName: string;
  role: 'admin' | 'staff';
  active: boolean;
  createdAt?: unknown;
}

export interface SalesAnalytics {
  dailySales: number;
  monthlySales: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  averageOrderValue: number;
  topProducts: Array<{
    productId: string;
    productName: string;
    quantitySold: number;
    revenue: number;
  }>;
}
