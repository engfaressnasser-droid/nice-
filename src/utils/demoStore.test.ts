import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDemoOrder,
  createInitialDemoState,
  markDemoOrderPaid,
  transitionDemoOrderStatus,
} from './demoStore';

test('initial demo state seeds categories, products, tables, and sample orders', () => {
  const state = createInitialDemoState(1700001000000);
  assert.equal(state.categories.length, 8);
  assert.ok(state.products.length >= 10);
  assert.equal(state.tables.length, 5);
  assert.equal(state.orders.length, 2);
  assert.equal(state.orders[0].status, 'pending');
  assert.equal(state.orders[1].status, 'preparing');
});

test('createDemoOrder computes server-equivalent totals and validates active table', () => {
  const state = createInitialDemoState(1700001000000);
  const { order, nextState } = createDemoOrder(
    state,
    {
      tableId: 'TABLE_05',
      customerName: 'كريم',
      items: [
        {
          productId: 'prod-iced-latte',
          quantity: 2,
          selectedSizeId: 'large',
          selectedExtraIds: ['extra-shot'],
          notes: 'سكر خفيف',
        },
      ],
    },
    1700001005000
  );

  assert.equal(order.tableId, 'TABLE_05');
  assert.equal(order.tableNumber, 5);
  assert.equal(order.status, 'pending');
  assert.equal(order.paymentStatus, 'unpaid');
  assert.equal(order.items[0].unitPrice, 85 + 20 + 25);
  assert.equal(order.total, 260);
  assert.equal(nextState.orders.length, 3);
  assert.equal(nextState.orders[0].id, order.id);

  assert.throws(() =>
    createDemoOrder(state, {
      tableId: 'TABLE_99',
      items: [{ productId: 'prod-iced-latte', quantity: 1 }],
    })
  );
});

test('demo cashier transitions enforce workflow and mark paid correctly', () => {
  let state = createInitialDemoState(1700001000000);
  const pendingId = state.orders[0].id;

  assert.throws(() =>
    transitionDemoOrderStatus(state, pendingId, 'delivered')
  );

  state = transitionDemoOrderStatus(state, pendingId, 'accepted', {
    acceptedBy: 'كاشير تجريبي',
  });
  assert.equal(state.orders[0].status, 'accepted');

  state = transitionDemoOrderStatus(state, pendingId, 'preparing');
  state = transitionDemoOrderStatus(state, pendingId, 'ready');
  state = markDemoOrderPaid(state, pendingId, 'كاشير تجريبي');
  state = transitionDemoOrderStatus(state, pendingId, 'delivered');

  assert.equal(state.orders[0].status, 'delivered');
  assert.equal(state.orders[0].paymentStatus, 'paid');
});
