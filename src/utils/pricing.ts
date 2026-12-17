import type {
  CartItem,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductExtra,
  ProductSize,
  SalesAnalytics,
} from '../types/cafe';

export function formatEGP(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function buildCartKey(
  productId: string,
  sizeId?: string,
  extraIds: string[] = [],
  notes = ''
): string {
  const sortedExtras = [...extraIds].sort().join(',');
  return `${productId}__${sizeId || 'std'}__${sortedExtras}__${notes.trim()}`;
}

export function calculateUnitPrice(
  product: Pick<Product, 'price'>,
  selectedSize?: Pick<ProductSize, 'priceDelta'>,
  selectedExtras: Array<Pick<ProductExtra, 'price'>> = []
): number {
  const base = Math.max(0, Number(product.price) || 0);
  const sizeDelta = selectedSize ? Number(selectedSize.priceDelta) || 0 : 0;
  const extrasSum = selectedExtras.reduce(
    (sum, ex) => sum + Math.max(0, Number(ex.price) || 0),
    0
  );
  return Math.round((base + sizeDelta + extrasSum) * 100) / 100;
}

export function calculateCartTotals(
  items: CartItem[],
  serviceFeePercent = 0
): { subtotal: number; serviceFee: number; total: number } {
  const subtotal = items.reduce((sum, item) => {
    const unit = calculateUnitPrice(
      item.product,
      item.selectedSize,
      item.selectedExtras
    );
    const qty = Math.max(1, Math.floor(item.quantity));
    return sum + unit * qty;
  }, 0);
  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const feeRate = Math.max(0, Math.min(30, Number(serviceFeePercent) || 0));
  const serviceFee = Math.round(roundedSubtotal * (feeRate / 100) * 100) / 100;
  const total = Math.round((roundedSubtotal + serviceFee) * 100) / 100;
  return { subtotal: roundedSubtotal, serviceFee, total };
}

export function computeServerOrderLine(
  product: Product,
  requested: {
    quantity: number;
    selectedSizeId?: string;
    selectedExtraIds?: string[];
    notes?: string;
  }
): OrderItem {
  if (!product.available || product.archived) {
    throw new Error(`المنتج "${product.nameAr}" غير متاح حالياً`);
  }
  const quantity = Math.floor(Number(requested.quantity));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 50) {
    throw new Error(`الكمية غير صالحة للمنتج "${product.nameAr}"`);
  }

  let matchedSize: ProductSize | undefined;
  if (requested.selectedSizeId) {
    matchedSize = product.sizes.find(
      (s) => s.id === requested.selectedSizeId || s.nameAr === requested.selectedSizeId
    );
    if (!matchedSize) {
      throw new Error(`الحجم المختار غير صالح للمنتج "${product.nameAr}"`);
    }
  } else if (product.sizes.length > 0) {
    matchedSize = product.sizes[0];
  }

  const extraIds = Array.isArray(requested.selectedExtraIds)
    ? requested.selectedExtraIds
    : [];
  const matchedExtras: ProductExtra[] = extraIds.map((exId) => {
    const found = product.extras.find(
      (e) => e.id === exId || e.nameAr === exId
    );
    if (!found) {
      throw new Error(`الإضافة "${exId}" غير متاحة للمنتج "${product.nameAr}"`);
    }
    return found;
  });

  const unitPrice = calculateUnitPrice(product, matchedSize, matchedExtras);

  return {
    productId: product.id,
    productName: product.nameAr,
    productNameEn: product.nameEn,
    quantity,
    unitPrice,
    selectedSize: matchedSize ? matchedSize.nameAr : undefined,
    extras: matchedExtras.map((e) => e.nameAr),
    notes: (requested.notes || '').trim().slice(0, 200),
  };
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function generateOrderNumber(now = new Date()): string {
  const hrs = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `NM-${hrs}${mins}-${rand}`;
}

export function toMillis(ts: unknown): number {
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return Date.now();
}

export function computeSalesAnalytics(
  orders: Order[],
  referenceDate = new Date()
): SalesAnalytics {
  const startOfDay = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();
  const startOfMonth = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1
  ).getTime();

  let dailySales = 0;
  let monthlySales = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let totalValidRevenue = 0;
  let validOrderCount = 0;

  const productStats = new Map<
    string,
    { productId: string; productName: string; quantitySold: number; revenue: number }
  >();

  for (const order of orders) {
    if (order.status === 'cancelled') {
      cancelledOrders += 1;
      continue;
    }
    validOrderCount += 1;
    if (order.status === 'delivered') {
      completedOrders += 1;
    }
    const orderTotal = Number(order.total) || 0;
    totalValidRevenue += orderTotal;

    const createdMs = toMillis(order.createdAt);
    if (createdMs >= startOfDay) {
      dailySales += orderTotal;
    }
    if (createdMs >= startOfMonth) {
      monthlySales += orderTotal;
    }

    for (const item of order.items) {
      const existing = productStats.get(item.productId) || {
        productId: item.productId,
        productName: item.productName,
        quantitySold: 0,
        revenue: 0,
      };
      existing.quantitySold += item.quantity;
      existing.revenue += item.unitPrice * item.quantity;
      productStats.set(item.productId, existing);
    }
  }

  const topProducts = Array.from(productStats.values())
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .map((p) => ({
      ...p,
      revenue: Math.round(p.revenue * 100) / 100,
    }));

  return {
    dailySales: Math.round(dailySales * 100) / 100,
    monthlySales: Math.round(monthlySales * 100) / 100,
    totalOrders: orders.length,
    completedOrders,
    cancelledOrders,
    averageOrderValue:
      validOrderCount > 0
        ? Math.round((totalValidRevenue / validOrderCount) * 100) / 100
        : 0,
    topProducts,
  };
}

export function formatTableIdFromNumber(num: number): string {
  const safe = Math.max(1, Math.floor(num));
  return `TABLE_${String(safe).padStart(2, '0')}`;
}

export function normalizeTableIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return formatTableIdFromNumber(Number(trimmed));
  }
  const match = trimmed.match(/^table[\s_-]?(\d+)$/i);
  if (match) {
    return formatTableIdFromNumber(Number(match[1]));
  }
  return trimmed;
}

export function parseTableIdentifierFromUrl(
  pathname: string,
  search: string
): string | null {
  const params = new URLSearchParams(search);
  const direct =
    params.get('table') || params.get('t') || params.get('tableId');
  if (direct && direct.trim()) {
    return normalizeTableIdentifier(direct);
  }
  const match = pathname.match(/\/table\/([a-zA-Z0-9_-]+)/i);
  if (match && match[1]) {
    return normalizeTableIdentifier(match[1]);
  }
  return null;
}

export function buildTableQrUrl(baseOrigin: string, tableId: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  return `${cleanOrigin}/menu?tableId=${encodeURIComponent(tableId)}`;
}

export function sortOrdersForCashier(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => {
    if (a.status === 'pending' && b.status === 'pending') {
      return toMillis(a.createdAt) - toMillis(b.createdAt);
    }
    if (a.status === 'pending') return -1;
    if (b.status === 'pending') return 1;
    return toMillis(b.createdAt) - toMillis(a.createdAt);
  });
}

export function getOrderElapsedMinutes(
  createdAt: unknown,
  nowMs = Date.now()
): number {
  const createdMs = toMillis(createdAt);
  const diffMs = Math.max(0, nowMs - createdMs);
  return Math.floor(diffMs / 60000);
}

export function isOrderDelayed(
  order: Pick<Order, 'status' | 'createdAt'>,
  nowMs = Date.now(),
  thresholdMinutes = 10
): boolean {
  if (order.status === 'delivered' || order.status === 'cancelled') {
    return false;
  }
  return getOrderElapsedMinutes(order.createdAt, nowMs) >= thresholdMinutes;
}

export function formatElapsedArabic(
  createdAt: unknown,
  nowMs = Date.now()
): string {
  const mins = getOrderElapsedMinutes(createdAt, nowMs);
  if (mins < 1) return 'الآن';
  if (mins === 1) return 'منذ دقيقة';
  if (mins === 2) return 'منذ دقيقتين';
  if (mins <= 10) return `منذ ${mins} دقائق`;
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 1 && remMins === 0) return 'منذ ساعة';
  if (remMins === 0) return `منذ ${hrs} ساعات`;
  return `منذ ${hrs} س ${remMins} د`;
}
