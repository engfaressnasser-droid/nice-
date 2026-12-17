import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateUnitPrice,
  calculateCartTotals,
  computeServerOrderLine,
  canTransitionOrderStatus,
  computeSalesAnalytics,
  formatTableIdFromNumber,
  normalizeTableIdentifier,
  parseTableIdentifierFromUrl,
  buildTableQrUrl,
  sortOrdersForCashier,
  getOrderElapsedMinutes,
  isOrderDelayed,
  formatElapsedArabic,
} from './pricing';
import type { Order, Product } from '../types/cafe';

const sampleProduct: Product = {
  id: 'latte-1',
  categoryId: 'hot-coffee',
  nameAr: 'سبانيش لاتيه',
  nameEn: 'Spanish Latte',
  descriptionAr: 'إسبريسو مع حليب مكثف محلى',
  price: 85,
  imageUrl: '/src/assets/images/product_hot_espresso_latte_1797541299628.jpg',
  available: true,
  featured: true,
  sizes: [
    { id: 's', nameAr: 'صغير', nameEn: 'Small', priceDelta: 0 },
    { id: 'l', nameAr: 'كبير', nameEn: 'Large', priceDelta: 20 },
  ],
  extras: [
    { id: 'shot', nameAr: 'شوت إسبريسو إضافي', nameEn: 'Extra Shot', price: 25 },
    { id: 'oat', nameAr: 'حليب شوفان', nameEn: 'Oat Milk', price: 30 },
  ],
};

test('calculateUnitPrice sums base price, size delta, and extras', () => {
  const unit = calculateUnitPrice(
    sampleProduct,
    sampleProduct.sizes[1],
    [sampleProduct.extras[0], sampleProduct.extras[1]]
  );
  assert.equal(unit, 85 + 20 + 25 + 30);
});

test('calculateCartTotals computes subtotal, service fee, and total cleanly', () => {
  const totals = calculateCartTotals(
    [
      {
        cartKey: 'k1',
        product: sampleProduct,
        quantity: 2,
        selectedSize: sampleProduct.sizes[1],
        selectedExtras: [sampleProduct.extras[0]],
        notes: '',
      },
    ],
    10
  );
  assert.equal(totals.subtotal, 260);
  assert.equal(totals.serviceFee, 26);
  assert.equal(totals.total, 286);
});

test('computeServerOrderLine rejects unavailable products and invalid extras', () => {
  const unavailable: Product = { ...sampleProduct, available: false };
  assert.throws(() => computeServerOrderLine(unavailable, { quantity: 1 }));
  assert.throws(() =>
    computeServerOrderLine(sampleProduct, {
      quantity: 1,
      selectedExtraIds: ['nonexistent-extra'],
    })
  );

  const line = computeServerOrderLine(sampleProduct, {
    quantity: 3,
    selectedSizeId: 'l',
    selectedExtraIds: ['shot'],
    notes: 'سكر خفيف',
  });
  assert.equal(line.unitPrice, 130);
  assert.equal(line.selectedSize, 'كبير');
  assert.deepEqual(line.extras, ['شوت إسبريسو إضافي']);
});

test('canTransitionOrderStatus enforces valid kitchen workflow steps', () => {
  assert.equal(canTransitionOrderStatus('pending', 'accepted'), true);
  assert.equal(canTransitionOrderStatus('pending', 'ready'), false);
  assert.equal(canTransitionOrderStatus('accepted', 'preparing'), true);
  assert.equal(canTransitionOrderStatus('preparing', 'ready'), true);
  assert.equal(canTransitionOrderStatus('ready', 'delivered'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'accepted'), false);
});

test('computeSalesAnalytics aggregates daily, monthly, and top products excluding cancelled', () => {
  const now = new Date(2026, 11, 17, 14, 0, 0);
  const orders: Order[] = [
    {
      id: 'o1',
      orderNumber: 'NM-1001',
      trackingToken: 'tok_1',
      tableId: 'TABLE_01',
      tableNumber: 1,
      items: [
        {
          productId: 'latte-1',
          productName: 'سبانيش لاتيه',
          quantity: 2,
          unitPrice: 100,
          extras: [],
        },
      ],
      subtotal: 200,
      serviceFee: 0,
      total: 200,
      status: 'delivered',
      paymentStatus: 'paid',
      createdAt: now.getTime(),
      updatedAt: now.getTime(),
    },
    {
      id: 'o2',
      orderNumber: 'NM-1002',
      trackingToken: 'tok_2',
      tableId: 'TABLE_02',
      tableNumber: 2,
      items: [
        {
          productId: 'latte-1',
          productName: 'سبانيش لاتيه',
          quantity: 5,
          unitPrice: 100,
          extras: [],
        },
      ],
      subtotal: 500,
      serviceFee: 0,
      total: 500,
      status: 'cancelled',
      paymentStatus: 'unpaid',
      createdAt: now.getTime(),
      updatedAt: now.getTime(),
    },
  ];
  const analytics = computeSalesAnalytics(orders, now);
  assert.equal(analytics.dailySales, 200);
  assert.equal(analytics.monthlySales, 200);
  assert.equal(analytics.completedOrders, 1);
  assert.equal(analytics.cancelledOrders, 1);
  assert.equal(analytics.averageOrderValue, 200);
  assert.equal(analytics.topProducts[0].quantitySold, 2);
});

test('table ID formatting and QR URL generation follow TABLE_05 /menu convention', () => {
  const id = formatTableIdFromNumber(5);
  assert.equal(id, 'TABLE_05');
  assert.equal(
    buildTableQrUrl('https://nicemart.example.com/', id),
    'https://nicemart.example.com/menu?tableId=TABLE_05'
  );
});

test('sortOrdersForCashier puts oldest pending orders first', () => {
  const base = 1700000000000;
  const orders: Order[] = [
    {
      id: 'newer-pending',
      orderNumber: 'NM-2',
      trackingToken: 't2',
      tableId: 'TABLE_02',
      tableNumber: 2,
      items: [],
      subtotal: 85,
      serviceFee: 0,
      total: 85,
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: base + 5000,
      updatedAt: base + 5000,
    },
    {
      id: 'older-pending',
      orderNumber: 'NM-1',
      trackingToken: 't1',
      tableId: 'TABLE_05',
      tableNumber: 5,
      items: [],
      subtotal: 260,
      serviceFee: 0,
      total: 260,
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: base + 1000,
      updatedAt: base + 1000,
    },
    {
      id: 'ready-1',
      orderNumber: 'NM-0',
      trackingToken: 't0',
      tableId: 'TABLE_01',
      tableNumber: 1,
      items: [],
      subtotal: 90,
      serviceFee: 0,
      total: 90,
      status: 'ready',
      paymentStatus: 'unpaid',
      createdAt: base,
      updatedAt: base,
    },
  ];
  const sorted = sortOrdersForCashier(orders);
  assert.equal(sorted[0].id, 'older-pending');
  assert.equal(sorted[1].id, 'newer-pending');
  assert.equal(sorted[2].id, 'ready-1');
});

test('delayed order detection and Arabic elapsed formatting', () => {
  const now = 1700001000000;
  const twelveMinsAgo = now - 12 * 60000;
  const threeMinsAgo = now - 3 * 60000;

  assert.equal(getOrderElapsedMinutes(twelveMinsAgo, now), 12);
  assert.equal(formatElapsedArabic(threeMinsAgo, now), 'منذ 3 دقائق');
  assert.equal(formatElapsedArabic(twelveMinsAgo, now), 'منذ 12 دقيقة');

  assert.equal(
    isOrderDelayed({ status: 'preparing', createdAt: twelveMinsAgo }, now, 10),
    true
  );
  assert.equal(
    isOrderDelayed({ status: 'pending', createdAt: threeMinsAgo }, now, 10),
    false
  );
  assert.equal(
    isOrderDelayed({ status: 'delivered', createdAt: twelveMinsAgo }, now, 10),
    false
  );
});

test('QR URL parsing and table identifier normalization handle all formats', () => {
  assert.equal(normalizeTableIdentifier('5'), 'TABLE_05');
  assert.equal(normalizeTableIdentifier('table-5'), 'TABLE_05');
  assert.equal(normalizeTableIdentifier('table_12'), 'TABLE_12');
  assert.equal(normalizeTableIdentifier('TABLE_03'), 'TABLE_03');

  assert.equal(
    parseTableIdentifierFromUrl('/menu', '?table=TABLE_05'),
    'TABLE_05'
  );
  assert.equal(
    parseTableIdentifierFromUrl('/', '?t=5'),
    'TABLE_05'
  );
  assert.equal(
    parseTableIdentifierFromUrl('/table/table_07', ''),
    'TABLE_07'
  );
  assert.equal(parseTableIdentifierFromUrl('/menu', ''), null);
});


