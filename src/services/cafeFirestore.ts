import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

export const BOOTSTRAP_ADMIN_EMAIL = 'eng.faressnasser@gmail.com';

export function subscribeCategories(
  onData: (items: Category[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Category));
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeProducts(
  onData: (items: Product[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'products';
  const q = query(collection(db, path), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Product));
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeTables(
  onData: (items: CafeTable[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'tables';
  const q = query(collection(db, path), orderBy('tableNumber', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CafeTable));
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeSettings(
  onData: (settings: CafeSettings) => void
): Unsubscribe {
  const path = 'settings/default';
  return onSnapshot(
    doc(db, 'settings', 'default'),
    (snap) => {
      if (snap.exists()) {
        onData({ id: snap.id, ...snap.data() } as CafeSettings);
      } else {
        onData(DEFAULT_SETTINGS);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeOrderByTrackingToken(
  trackingToken: string,
  onData: (order: Order | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `orders/${trackingToken}`;
  return onSnapshot(
    doc(db, 'orders', trackingToken),
    (snap) => {
      if (snap.exists()) {
        onData({ id: snap.id, ...snap.data() } as Order);
      } else {
        onData(null);
      }
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeStaffOrders(
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Order));
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function resolveUserRole(
  email: string | null | undefined
): Promise<'admin' | 'staff' | 'customer'> {
  if (!email) return 'customer';
  const normalized = email.trim().toLowerCase();
  if (normalized === BOOTSTRAP_ADMIN_EMAIL) return 'admin';
  const path = `staff_access/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'staff_access', normalized));
    if (!snap.exists()) return 'customer';
    const data = snap.data() as StaffUser;
    if (!data.active) return 'customer';
    return data.role === 'admin' ? 'admin' : 'staff';
  } catch {
    return 'customer';
  }
}

export async function createOrderViaApi(params: {
  tableId: string;
  customerName?: string;
  customerNotes?: string;
  customerUid?: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    selectedSizeId?: string;
    selectedExtraIds?: string[];
    notes?: string;
  }>;
}): Promise<Order> {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableId: params.tableId,
      customerName: (params.customerName || '').trim().slice(0, 80),
      customerNotes: (params.customerNotes || '').trim().slice(0, 240),
      customerUid: params.customerUid || null,
      items: params.items,
    }),
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.error || 'تعذر إرسال الطلب إلى الخادم.');
  }

  return body.order as Order;
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  nextStatus: OrderStatus,
  options?: { acceptedBy?: string; cancelReason?: string }
): Promise<void> {
  const path = `orders/${orderId}`;
  const updates: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (options?.acceptedBy) {
    updates.acceptedBy = options.acceptedBy.trim().slice(0, 100);
  }
  if (options?.cancelReason) {
    updates.cancelReason = options.cancelReason.trim().slice(0, 200);
  }
  try {
    await updateDoc(doc(db, 'orders', orderId), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markOrderPaidInFirestore(
  orderId: string,
  paidBy: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: 'paid',
      paidBy: paidBy.trim().slice(0, 100),
      paidAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveProductInFirestore(product: Product): Promise<void> {
  const path = `products/${product.id}`;
  const payload = {
    id: product.id,
    categoryId: product.categoryId,
    nameAr: product.nameAr.trim().slice(0, 120),
    nameEn: (product.nameEn || '').trim().slice(0, 120),
    descriptionAr: (product.descriptionAr || '').trim().slice(0, 400),
    price: Math.max(0, Number(product.price) || 0),
    imageUrl: (product.imageUrl || '').trim().slice(0, 500),
    available: Boolean(product.available),
    featured: Boolean(product.featured),
    specialOfferLabel: (product.specialOfferLabel || '').trim().slice(0, 40),
    sizes: (product.sizes || []).slice(0, 10),
    extras: (product.extras || []).slice(0, 20),
    archived: Boolean(product.archived),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'products', product.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProductInFirestore(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCategoryInFirestore(category: Category): Promise<void> {
  const path = `categories/${category.id}`;
  try {
    await setDoc(
      doc(db, 'categories', category.id),
      {
        id: category.id,
        nameAr: category.nameAr.trim().slice(0, 80),
        nameEn: category.nameEn.trim().slice(0, 80),
        slug: category.slug.trim().slice(0, 64),
        sortOrder: Number(category.sortOrder) || 0,
        active: Boolean(category.active),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveTableInFirestore(table: CafeTable): Promise<void> {
  const path = `tables/${table.id}`;
  try {
    await setDoc(
      doc(db, 'tables', table.id),
      {
        id: table.id,
        tableNumber: Math.max(1, Math.floor(Number(table.tableNumber) || 1)),
        labelAr: table.labelAr.trim().slice(0, 100),
        seats: Math.max(1, Math.floor(Number(table.seats) || 2)),
        zoneAr: (table.zoneAr || '').trim().slice(0, 60),
        active: Boolean(table.active),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteTableInFirestore(tableId: string): Promise<void> {
  const path = `tables/${tableId}`;
  try {
    await deleteDoc(doc(db, 'tables', tableId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveSettingsInFirestore(
  settings: CafeSettings
): Promise<void> {
  const path = 'settings/default';
  try {
    await setDoc(
      doc(db, 'settings', 'default'),
      {
        id: 'default',
        cafeNameAr: settings.cafeNameAr.trim().slice(0, 100),
        cafeNameEn: settings.cafeNameEn.trim().slice(0, 100),
        branchLocationAr: (settings.branchLocationAr || '').trim().slice(0, 160),
        allowManualTableSelection: Boolean(settings.allowManualTableSelection),
        serviceFeePercent: Math.max(0, Math.min(30, Number(settings.serviceFeePercent) || 0)),
        acceptingOrders: Boolean(settings.acceptingOrders),
        appUrl: (settings.appUrl || '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchStaffAccessList(): Promise<StaffUser[]> {
  const path = 'staff_access';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as StaffUser);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveStaffAccessInFirestore(
  staff: StaffUser
): Promise<void> {
  const emailKey = staff.email.trim().toLowerCase();
  const path = `staff_access/${emailKey}`;
  try {
    await setDoc(doc(db, 'staff_access', emailKey), {
      email: emailKey,
      displayName: staff.displayName.trim().slice(0, 100),
      role: staff.role,
      active: Boolean(staff.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStaffAccessInFirestore(email: string): Promise<void> {
  const emailKey = email.trim().toLowerCase();
  const path = `staff_access/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'staff_access', emailKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function checkSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'seed_status'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch {
    return false;
  }
}

export async function seedCafeDataToFirestore(force = false): Promise<{
  seeded: boolean;
  message: string;
}> {
  if (!force) {
    const already = await checkSeedStatus();
    if (already) {
      return { seeded: false, message: 'تمت تهيئة بيانات الكافيه مسبقاً.' };
    }
  }

  try {
    // Batch 1: 8 categories + settings/default + settings/seed_status (<= 10 docs)
    const batch1 = writeBatch(db);
    for (const cat of SEED_CATEGORIES) {
      batch1.set(doc(db, 'categories', cat.id), {
        ...cat,
        updatedAt: serverTimestamp(),
      });
    }
    batch1.set(doc(db, 'settings', 'default'), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'settings', 'seed_status'), {
      seeded: true,
      seededAt: serverTimestamp(),
    });
    await batch1.commit();

    // Batch 2: 5 tables TABLE_01..TABLE_05 (<= 10 docs)
    const batchTables = writeBatch(db);
    for (const table of SEED_TABLES) {
      batchTables.set(doc(db, 'tables', table.id), {
        ...table,
        updatedAt: serverTimestamp(),
      });
    }
    await batchTables.commit();

    // Batches 3+: products in chunks of <= 7 docs
    for (let i = 0; i < SEED_PRODUCTS.length; i += 7) {
      const chunk = SEED_PRODUCTS.slice(i, i + 7);
      const batch = writeBatch(db);
      for (const p of chunk) {
        batch.set(doc(db, 'products', p.id), {
          ...p,
          archived: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      seeded: true,
      message: 'تمت تهيئة الأقسام والمنتجات والطاولات (TABLE_01..TABLE_05) في Firestore بنجاح.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/seed_status');
  }
}
