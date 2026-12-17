import {
  DEFAULT_SETTINGS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_TABLES,
} from '../data/demoData';
import type {
  CafeSettings,
  CafeTable,
  Category,
  Order,
  OrderStatus,
  Product,
  StaffUser,
} from '../types/cafe';
import {
  calculateCartTotals,
  canTransitionOrderStatus,
  computeServerOrderLine,
  generateOrderNumber,
} from './pricing';

export interface DemoState {
  categories: Category[];
  products: Product[];
  tables: CafeTable[];
  settings: CafeSettings;
  orders: Order[];
  staffList: StaffUser[];
}

export function createInitialDemoState(nowMs = Date.now()): DemoState {
  const sampleOrders: Order[] = [
    {
      id: 'nt_demo_order_pending_01',
      orderNumber: 'NM-1041',
      trackingToken: 'nt_demo_order_pending_01',
      tableId: 'TABLE_02',
      tableNumber: 2,
      customerName: 'أحمد محمود',
      customerNotes: 'بدون سكر إضافي في اللاتيه',
      customerUid: null,
      items: [
        {
          productId: 'prod-iced-latte',
          productName: 'آيس لاتيه',
          productNameEn: 'Iced Latte',
          quantity: 2,
          unitPrice: 105,
          selectedSize: 'كبير',
          extras: [],
          notes: 'ثلج قليل',
        },
        {
          productId: 'prod-butter-croissant',
          productName: 'كرواسون زبدة فرنسي',
          productNameEn: 'French Butter Croissant',
          quantity: 1,
          unitPrice: 60,
          extras: [],
          notes: '',
        },
      ],
      subtotal: 270,
      serviceFee: 0,
      total: 270,
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: nowMs - 3 * 60000,
      updatedAt: nowMs - 3 * 60000,
    },
    {
      id: 'nt_demo_order_prep_02',
      orderNumber: 'NM-1038',
      trackingToken: 'nt_demo_order_prep_02',
      tableId: 'TABLE_04',
      tableNumber: 4,
      customerName: 'سارة علي',
      customerNotes: '',
      customerUid: null,
      items: [
        {
          productId: 'prod-mocha',
          productName: 'موكا شوكولاتة',
          productNameEn: 'Mocha',
          quantity: 1,
          unitPrice: 115,
          selectedSize: 'وسط',
          extras: ['شوت إسبريسو إضافي'],
          notes: '',
        },
        {
          productId: 'prod-san-sebastian',
          productName: 'سان سيباستيان تشيز كيك',
          productNameEn: 'San Sebastian Cheesecake',
          quantity: 1,
          unitPrice: 145,
          extras: ['صوص شوكولاتة بلجيكية'],
          notes: '',
        },
      ],
      subtotal: 260,
      serviceFee: 0,
      total: 260,
      status: 'preparing',
      paymentStatus: 'unpaid',
      acceptedBy: 'كاشير تجريبي',
      createdAt: nowMs - 11 * 60000,
      updatedAt: nowMs - 7 * 60000,
    },
  ];

  return {
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    products: SEED_PRODUCTS.map((p) => ({
      ...p,
      sizes: [...p.sizes],
      extras: [...p.extras],
      archived: false,
    })),
    tables: SEED_TABLES.map((t) => ({ ...t })),
    settings: { ...DEFAULT_SETTINGS },
    orders: sampleOrders,
    staffList: [
      {
        email: 'cashier-demo@nicemart.local',
        displayName: 'كاشير تجريبي',
        role: 'staff',
        active: true,
      },
      {
        email: 'admin-demo@nicemart.local',
        displayName: 'مدير النظام التجريبي',
        role: 'admin',
        active: true,
      },
    ],
  };
}

export function createDemoOrder(
  state: DemoState,
  params: {
    tableId: string;
    customerName?: string;
    customerNotes?: string;
    items: Array<{
      productId: string;
      quantity: number;
      selectedSizeId?: string;
      selectedExtraIds?: string[];
      notes?: string;
    }>;
  },
  nowMs = Date.now()
): { order: Order; nextState: DemoState } {
  if (!state.settings.acceptingOrders) {
    throw new Error('الكافيه متوقف مؤقتاً عن استقبال الطلبات.');
  }
  const table = state.tables.find((t) => t.id === params.tableId);
  if (!table || !table.active) {
    throw new Error('عذراً، هذه الطاولة غير نشطة حالياً.');
  }
  if (!params.items.length) {
    throw new Error('يجب أن يحتوي الطلب على منتج واحد على الأقل.');
  }

  const orderItems = params.items.map((req) => {
    const product = state.products.find((p) => p.id === req.productId);
    if (!product) {
      throw new Error('أحد المنتجات المطلوبة لم يعد موجوداً.');
    }
    return computeServerOrderLine(product, req);
  });

  const cartLike = orderItems.map((oi) => {
    const product = state.products.find((p) => p.id === oi.productId)!;
    const matchedSize = oi.selectedSize
      ? product.sizes.find((s) => s.nameAr === oi.selectedSize)
      : undefined;
    const matchedExtras = oi.extras
      .map((name) => product.extras.find((e) => e.nameAr === name))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return {
      cartKey: oi.productId,
      product,
      quantity: oi.quantity,
      selectedSize: matchedSize,
      selectedExtras: matchedExtras,
      notes: oi.notes || '',
    };
  });

  const totals = calculateCartTotals(
    cartLike,
    state.settings.serviceFeePercent
  );

  const randHex = Math.random().toString(16).slice(2, 10);
  const trackingToken = `nt_demo_${nowMs.toString(36)}_${randHex}`;
  const orderNumber = generateOrderNumber(new Date(nowMs));

  const order: Order = {
    id: trackingToken,
    orderNumber,
    trackingToken,
    tableId: table.id,
    tableNumber: table.tableNumber,
    customerName: (params.customerName || '').trim().slice(0, 80),
    customerNotes: (params.customerNotes || '').trim().slice(0, 240),
    customerUid: null,
    items: orderItems,
    subtotal: totals.subtotal,
    serviceFee: totals.serviceFee,
    total: totals.total,
    status: 'pending',
    paymentStatus: 'unpaid',
    createdAt: nowMs,
    updatedAt: nowMs,
  };

  return {
    order,
    nextState: {
      ...state,
      orders: [order, ...state.orders],
    },
  };
}

export function transitionDemoOrderStatus(
  state: DemoState,
  orderId: string,
  nextStatus: OrderStatus,
  options?: { acceptedBy?: string; cancelReason?: string },
  nowMs = Date.now()
): DemoState {
  const existing = state.orders.find((o) => o.id === orderId);
  if (!existing) {
    throw new Error('الطلب غير موجود.');
  }
  if (!canTransitionOrderStatus(existing.status, nextStatus)) {
    throw new Error('لا يمكن الانتقال إلى هذه الحالة مباشرة.');
  }

  return {
    ...state,
    orders: state.orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status: nextStatus,
            acceptedBy: options?.acceptedBy || o.acceptedBy,
            cancelReason: options?.cancelReason || o.cancelReason,
            updatedAt: nowMs,
          }
        : o
    ),
  };
}

export function markDemoOrderPaid(
  state: DemoState,
  orderId: string,
  paidBy: string,
  nowMs = Date.now()
): DemoState {
  return {
    ...state,
    orders: state.orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            paymentStatus: 'paid',
            paidBy,
            paidAt: nowMs,
            updatedAt: nowMs,
          }
        : o
    ),
  };
}
