import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { DEFAULT_SETTINGS } from '../data/demoData';
import {
  createOrderViaApi,
  deleteProductInFirestore,
  deleteStaffAccessInFirestore,
  deleteTableInFirestore,
  fetchStaffAccessList,
  markOrderPaidInFirestore,
  resolveUserRole,
  saveCategoryInFirestore,
  saveProductInFirestore,
  saveSettingsInFirestore,
  saveStaffAccessInFirestore,
  saveTableInFirestore,
  seedCafeDataToFirestore,
  subscribeCategories,
  subscribeOrderByTrackingToken,
  subscribeProducts,
  subscribeSettings,
  subscribeStaffOrders,
  subscribeTables,
  updateOrderStatusInFirestore,
} from '../services/cafeFirestore';
import type {
  CafeSettings,
  CafeTable,
  CartItem,
  Category,
  Order,
  OrderStatus,
  Product,
  ProductExtra,
  ProductSize,
  StaffUser,
} from '../types/cafe';
import {
  buildCartKey,
  calculateCartTotals,
  formatTableIdFromNumber,
  parseTableIdentifierFromUrl,
} from '../utils/pricing';
import {
  createDemoOrder,
  createInitialDemoState,
  markDemoOrderPaid,
  transitionDemoOrderStatus,
  type DemoState,
} from '../utils/demoStore';

const CART_STORAGE_KEY = 'nice_mart_cart_v1';
const ACTIVE_TOKEN_KEY = 'nice_mart_tracking_token_v1';
const ACTIVE_TABLE_KEY = 'nice_mart_active_table_v1';
const DEMO_MODE_KEY = 'nice_mart_demo_mode_v1';
const DEMO_STATE_KEY = 'nice_mart_demo_state_v1';
const DEMO_CHANNEL_NAME = 'nice_mart_demo_sync_v1';

export type AppRoute = 'customer' | 'tracking' | 'staff' | 'admin';

interface CafeContextValue {
  route: AppRoute;
  navigate: (
    next: AppRoute,
    options?: { tableId?: string; trackingToken?: string }
  ) => void;
  qrBaseUrl: string;

  // Demo / Test Mode
  demoMode: boolean;
  enableDemoMode: (options?: { tableId?: string }) => void;
  disableDemoMode: () => void;
  resetDemoData: () => void;
  setDemoTable: (tableId: string) => void;

  // Auth & Role
  authReady: boolean;
  user: User | null;
  userRole: 'customer' | 'staff' | 'admin';
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  // Live Catalog & Settings
  loadingCatalog: boolean;
  loadingTables: boolean;
  categories: Category[];
  products: Product[];
  tables: CafeTable[];
  settings: CafeSettings;

  // Table Identification
  selectedTableId: string | null;
  activeTable: CafeTable | null;
  tablesNotInitialized: boolean;
  tableValidationError: string | null;
  selectTableManually: (tableId: string) => void;

  // Cart
  cart: CartItem[];
  cartCount: number;
  cartTotals: { subtotal: number; serviceFee: number; total: number };
  addToCart: (
    product: Product,
    quantity: number,
    size?: ProductSize,
    extras?: ProductExtra[],
    notes?: string
  ) => void;
  updateCartQuantity: (cartKey: string, delta: number) => void;
  removeFromCart: (cartKey: string) => void;
  clearCart: () => void;

  // Customer Order Checkout & Live Tracking
  activeTrackingToken: string | null;
  trackedOrder: Order | null;
  loadingTrackedOrder: boolean;
  submittingOrder: boolean;
  submitOrder: (customerName: string, customerNotes: string) => Promise<Order>;
  setActiveTrackingToken: (token: string | null) => void;

  // Staff / Cashier & Admin Operations
  staffOrders: Order[];
  staffList: StaffUser[];
  updateOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    options?: { acceptedBy?: string; cancelReason?: string }
  ) => Promise<void>;
  markOrderPaid: (orderId: string) => Promise<void>;
  saveProduct: (product: Product) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  saveCategory: (category: Category) => Promise<void>;
  saveTable: (table: CafeTable) => Promise<void>;
  deleteTable: (tableId: string) => Promise<void>;
  saveSettings: (settings: CafeSettings) => Promise<void>;
  saveStaffUser: (staff: StaffUser) => Promise<void>;
  removeStaffUser: (email: string) => Promise<void>;
  seedFirestoreCatalog: (force?: boolean) => Promise<{ seeded: boolean; message: string }>;
}

const CafeContext = createContext<CafeContextValue | null>(null);

function parseRouteFromLocation(): AppRoute {
  const path = window.location.pathname;
  if (path.startsWith('/staff')) return 'staff';
  if (path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/track')) return 'tracking';
  return 'customer';
}

function parseTableParamFromLocation(): string | null {
  const fromUrl = parseTableIdentifierFromUrl(
    window.location.pathname,
    window.location.search
  );
  if (fromUrl) {
    try {
      sessionStorage.setItem(ACTIVE_TABLE_KEY, fromUrl);
    } catch {
      // ignore
    }
    return fromUrl;
  }
  try {
    return sessionStorage.getItem(ACTIVE_TABLE_KEY);
  } catch {
    return null;
  }
}

function parseTrackingTokenFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (token && token.trim().length >= 24) {
    return token.trim();
  }
  try {
    return localStorage.getItem(ACTIVE_TOKEN_KEY);
  } catch {
    return null;
  }
}

function loadInitialDemoMode(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      localStorage.setItem(DEMO_MODE_KEY, '1');
      return true;
    }
    if (params.get('demo') === '0') {
      localStorage.removeItem(DEMO_MODE_KEY);
      return false;
    }
    return localStorage.getItem(DEMO_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadDemoStateFromStorage(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.tables)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt storage
  }
  const initial = createInitialDemoState();
  try {
    localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

export function CafeProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  // Demo Mode state (isolated from production Firestore)
  const [demoMode, setDemoMode] = useState<boolean>(() => loadInitialDemoMode());
  const [demoState, setDemoState] = useState<DemoState>(() =>
    loadDemoStateFromStorage()
  );
  const demoStateRef = useRef<DemoState>(demoState);
  demoStateRef.current = demoState;

  // Auth
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<'customer' | 'staff' | 'admin'>('customer');
  const [authError, setAuthError] = useState<string | null>(null);

  // Production Firestore state
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingTables, setLoadingTables] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [settings, setSettings] = useState<CafeSettings>(DEFAULT_SETTINGS);
  const [staffOrders, setStaffOrders] = useState<Order[]>([]);
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [loadingTrackedOrder, setLoadingTrackedOrder] = useState(false);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);

  // Table selection
  const [selectedTableId, setSelectedTableId] = useState<string | null>(() =>
    parseTableParamFromLocation()
  );

  // Cart (persisted in localStorage for refresh durability)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [activeTrackingToken, setActiveTrackingTokenState] = useState<string | null>(
    () => parseTrackingTokenFromLocation()
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const commitDemoState = (updater: (prev: DemoState) => DemoState) => {
    const next = updater(demoStateRef.current);
    demoStateRef.current = next;
    setDemoState(next);
    try {
      localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(next));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
        ch.postMessage({ type: 'state', payload: next });
        ch.close();
      }
    } catch {
      // ignore storage/channel errors
    }
  };

  // Sync Demo Mode across browser tabs (Customer <-> Cashier <-> Admin)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DEMO_MODE_KEY) {
        setDemoMode(e.newValue === '1');
      } else if (e.key === DEMO_STATE_KEY && e.newValue) {
        try {
          setDemoState(JSON.parse(e.newValue) as DemoState);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(DEMO_CHANNEL_NAME);
      channel.onmessage = (ev) => {
        if (ev.data?.type === 'state' && ev.data.payload) {
          setDemoState(ev.data.payload as DemoState);
        } else if (ev.data?.type === 'mode') {
          setDemoMode(Boolean(ev.data.payload));
        }
      };
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  const enableDemoMode = (options?: { tableId?: string }) => {
    const fresh = loadDemoStateFromStorage();
    setDemoState(fresh);
    setDemoMode(true);
    if (options?.tableId) {
      setSelectedTableId(options.tableId);
      try {
        sessionStorage.setItem(ACTIVE_TABLE_KEY, options.tableId);
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem(DEMO_MODE_KEY, '1');
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
        ch.postMessage({ type: 'mode', payload: true });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  const disableDemoMode = () => {
    setDemoMode(false);
    setCart([]);
    setActiveTrackingToken(null);
    try {
      localStorage.removeItem(DEMO_MODE_KEY);
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
        ch.postMessage({ type: 'mode', payload: false });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  const resetDemoData = () => {
    const fresh = createInitialDemoState();
    setDemoState(fresh);
    setCart([]);
    setActiveTrackingToken(null);
    try {
      localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(fresh));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
        ch.postMessage({ type: 'state', payload: fresh });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  const setDemoTable = (tableId: string) => {
    setSelectedTableId(tableId);
    try {
      sessionStorage.setItem(ACTIVE_TABLE_KEY, tableId);
    } catch {
      // ignore
    }
    if (route === 'customer') {
      const params = new URLSearchParams(window.location.search);
      params.set('table', tableId);
      window.history.replaceState({}, '', `/menu?${params.toString()}`);
    }
  };

  // Keep QR base URL synced to the live browser origin when served via HTTPS;
  // only fall back to server APP_URL when running locally on localhost.
  useEffect(() => {
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
    if (!isLocal) return;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          data?.appUrl &&
          typeof data.appUrl === 'string' &&
          data.appUrl.startsWith('http')
        ) {
          setQrBaseUrl(data.appUrl.replace(/\/+$/, ''));
        }
      })
      .catch(() => {
        // Fallback stays window.location.origin
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage failure
    }
  }, [cart]);

  const setActiveTrackingToken = (token: string | null) => {
    const clean = token ? token.trim() : null;
    setActiveTrackingTokenState(clean);
    try {
      if (clean) localStorage.setItem(ACTIVE_TOKEN_KEY, clean);
      else localStorage.removeItem(ACTIVE_TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  // Browser popstate navigation
  useEffect(() => {
    const onPop = () => {
      setRoute(parseRouteFromLocation());
      const tbl = parseTableParamFromLocation();
      if (tbl) setSelectedTableId(tbl);
      const urlTok = new URLSearchParams(window.location.search).get('token');
      if (urlTok) setActiveTrackingTokenState(urlTok.trim());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (
    next: AppRoute,
    options?: { tableId?: string; trackingToken?: string }
  ) => {
    setRoute(next);
    const params = new URLSearchParams();

    const effectiveTable = options?.tableId || selectedTableId;
    if (options?.tableId) {
      setSelectedTableId(options.tableId);
    }
    if (next === 'customer' && effectiveTable) {
      params.set('table', effectiveTable);
    }

    const effectiveToken = options?.trackingToken || activeTrackingToken;
    if (options?.trackingToken) {
      setActiveTrackingToken(options.trackingToken);
    }
    if (next === 'tracking' && effectiveToken) {
      params.set('token', effectiveToken);
    }

    const pathMap: Record<AppRoute, string> = {
      customer: effectiveTable ? '/menu' : '/',
      tracking: '/track',
      staff: '/staff',
      admin: '/admin',
    };
    const qs = params.toString();
    const nextUrl = `${pathMap[next]}${qs ? `?${qs}` : ''}`;
    window.history.pushState({}, '', nextUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u?.email) {
        const role = await resolveUserRole(u.email);
        setUserRole(role);
      } else {
        setUserRole('customer');
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Firestore real-time catalog & tables & settings
  useEffect(() => {
    setLoadingCatalog(true);
    setLoadingTables(true);

    const unsubCats = subscribeCategories((cats) => {
      setCategories(cats);
    });
    const unsubProds = subscribeProducts((prods) => {
      setProducts(prods);
      setLoadingCatalog(false);
    });
    const unsubTables = subscribeTables((tbls) => {
      setTables(tbls);
      setLoadingTables(false);
    });
    const unsubSettings = subscribeSettings((s) => {
      setSettings(s);
    });

    return () => {
      unsubCats();
      unsubProds();
      unsubTables();
      unsubSettings();
    };
  }, []);

  // Firestore real-time tracked order via secure trackingToken
  useEffect(() => {
    if (!activeTrackingToken) {
      setTrackedOrder(null);
      setLoadingTrackedOrder(false);
      return;
    }
    setLoadingTrackedOrder(true);
    return subscribeOrderByTrackingToken(
      activeTrackingToken,
      (order) => {
        setTrackedOrder(order);
        setLoadingTrackedOrder(false);
      },
      () => {
        setTrackedOrder(null);
        setLoadingTrackedOrder(false);
      }
    );
  }, [activeTrackingToken]);

  // Firestore real-time orders for authorized staff/admin cashier screen
  useEffect(() => {
    if (!authReady || (userRole !== 'staff' && userRole !== 'admin')) {
      setStaffOrders([]);
      return;
    }
    return subscribeStaffOrders((orders) => {
      setStaffOrders(orders);
    });
  }, [authReady, userRole]);

  // Admin staff list
  useEffect(() => {
    if (!authReady || userRole !== 'admin') {
      setStaffList([]);
      return;
    }
    fetchStaffAccessList()
      .then(setStaffList)
      .catch(() => setStaffList([]));
  }, [authReady, userRole]);

  const effectiveCategories = demoMode ? demoState.categories : categories;
  const effectiveProducts = demoMode ? demoState.products : products;
  const effectiveTables = demoMode ? demoState.tables : tables;
  const effectiveSettings = demoMode ? demoState.settings : settings;
  const effectiveStaffOrders = demoMode ? demoState.orders : staffOrders;
  const effectiveStaffList = demoMode ? demoState.staffList : staffList;
  const effectiveLoadingCatalog = demoMode ? false : loadingCatalog;
  const effectiveLoadingTables = demoMode ? false : loadingTables;
  const effectiveUserRole: 'customer' | 'staff' | 'admin' = demoMode
    ? 'admin'
    : userRole;
  const effectiveAuthReady = demoMode ? true : authReady;

  const effectiveTrackedOrder = useMemo(() => {
    if (!demoMode) return trackedOrder;
    if (!activeTrackingToken) return null;
    return (
      demoState.orders.find(
        (o) => o.id === activeTrackingToken || o.trackingToken === activeTrackingToken
      ) || null
    );
  }, [demoMode, demoState.orders, activeTrackingToken, trackedOrder]);

  // Strict server/Firestore (or Demo) table validation
  const { activeTable, tablesNotInitialized, tableValidationError } = useMemo(() => {
    const noTablesYet = !effectiveLoadingTables && effectiveTables.length === 0;
    if (!selectedTableId) {
      return {
        activeTable: null,
        tablesNotInitialized: noTablesYet,
        tableValidationError: null,
      };
    }
    if (effectiveLoadingTables) {
      return {
        activeTable: null,
        tablesNotInitialized: false,
        tableValidationError: null,
      };
    }
    if (noTablesYet) {
      return {
        activeTable: null,
        tablesNotInitialized: true,
        tableValidationError: `تم مسح رمز الطاولة (${selectedTableId}) — يرجى تفعيل الطاولات والقائمة من لوحة الإدارة أولاً.`,
      };
    }
    const normalizedSelected = selectedTableId.toUpperCase();
    const found = effectiveTables.find(
      (t) =>
        t.id === selectedTableId ||
        t.id.toUpperCase() === normalizedSelected ||
        formatTableIdFromNumber(t.tableNumber) === normalizedSelected
    );
    if (!found) {
      return {
        activeTable: null,
        tablesNotInitialized: false,
        tableValidationError: `عذراً، رمز الطاولة (${selectedTableId}) غير مسجل في النظام أو تم إيقافه.`,
      };
    }
    if (!found.active) {
      return {
        activeTable: null,
        tablesNotInitialized: false,
        tableValidationError: `الطاولة رقم ${found.tableNumber} غير متاحة للطلب حالياً.`,
      };
    }
    return {
      activeTable: found,
      tablesNotInitialized: false,
      tableValidationError: null,
    };
  }, [selectedTableId, effectiveTables, effectiveLoadingTables]);

  const selectTableManually = (tableId: string) => {
    if (!effectiveSettings.allowManualTableSelection) return;
    setSelectedTableId(tableId);
    try {
      sessionStorage.setItem(ACTIVE_TABLE_KEY, tableId);
    } catch {
      // ignore
    }
    const params = new URLSearchParams(window.location.search);
    params.set('table', tableId);
    window.history.replaceState({}, '', `/menu?${params.toString()}`);
  };

  // Cart operations
  const addToCart = (
    product: Product,
    quantity: number,
    selectedSize?: ProductSize,
    selectedExtras: ProductExtra[] = [],
    notes = ''
  ) => {
    const cartKey = buildCartKey(
      product.id,
      selectedSize?.id,
      selectedExtras.map((e) => e.id),
      notes
    );
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.cartKey === cartKey);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: Math.min(50, updated[idx].quantity + quantity),
        };
        return updated;
      }
      return [
        ...prev,
        {
          cartKey,
          product,
          quantity: Math.max(1, quantity),
          selectedSize,
          selectedExtras,
          notes: notes.trim(),
        },
      ];
    });
  };

  const updateCartQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const clearCart = () => setCart([]);

  const cartCount = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity, 0),
    [cart]
  );

  const cartTotals = useMemo(
    () => calculateCartTotals(cart, effectiveSettings.serviceFeePercent),
    [cart, effectiveSettings.serviceFeePercent]
  );

  const submitOrder = async (
    customerName: string,
    customerNotes: string
  ): Promise<Order> => {
    if (submittingOrder) {
      throw new Error('جاري إرسال الطلب بالفعل...');
    }
    if (!activeTable) {
      throw new Error('يرجى مسح رمز QR صالح للطاولة أولاً.');
    }
    if (cart.length === 0) {
      throw new Error('سلة الطلبات فارغة.');
    }

    setSubmittingOrder(true);
    try {
      if (demoMode) {
        const { order: createdOrder, nextState } = createDemoOrder(
          demoStateRef.current,
          {
            tableId: activeTable.id,
            customerName,
            customerNotes,
            items: cart.map((item) => ({
              productId: item.product.id,
              quantity: item.quantity,
              selectedSizeId: item.selectedSize?.id,
              selectedExtraIds: item.selectedExtras.map((e) => e.id),
              notes: item.notes,
            })),
          }
        );
        commitDemoState(() => nextState);
        setActiveTrackingToken(createdOrder.trackingToken || createdOrder.id);
        clearCart();
        return createdOrder;
      }

      const created = await createOrderViaApi({
        tableId: activeTable.id,
        customerName,
        customerNotes,
        customerUid: user?.uid || null,
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          selectedSizeId: item.selectedSize?.id,
          selectedExtraIds: item.selectedExtras.map((e) => e.id),
          notes: item.notes,
        })),
      });
      setActiveTrackingToken(created.trackingToken || created.id);
      clearCart();
      return created;
    } finally {
      setSubmittingOrder(false);
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    options?: { acceptedBy?: string; cancelReason?: string }
  ) => {
    if (demoMode) {
      commitDemoState((prev) =>
        transitionDemoOrderStatus(prev, orderId, nextStatus, options)
      );
      return;
    }
    await updateOrderStatusInFirestore(orderId, nextStatus, options);
  };

  const markOrderPaid = async (orderId: string) => {
    if (demoMode) {
      commitDemoState((prev) =>
        markDemoOrderPaid(prev, orderId, 'كاشير تجريبي')
      );
      return;
    }
    const actor = user?.displayName || user?.email || 'كاشير نايس مارت';
    await markOrderPaidInFirestore(orderId, actor);
  };

  const saveProduct = async (product: Product) => {
    if (demoMode) {
      commitDemoState((prev) => {
        const exists = prev.products.some((p) => p.id === product.id);
        return {
          ...prev,
          products: exists
            ? prev.products.map((p) => (p.id === product.id ? product : p))
            : [product, ...prev.products],
        };
      });
      return;
    }
    await saveProductInFirestore(product);
  };

  const deleteProduct = async (productId: string) => {
    if (demoMode) {
      commitDemoState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      return;
    }
    await deleteProductInFirestore(productId);
  };

  const saveCategory = async (category: Category) => {
    if (demoMode) {
      commitDemoState((prev) => {
        const exists = prev.categories.some((c) => c.id === category.id);
        return {
          ...prev,
          categories: exists
            ? prev.categories.map((c) => (c.id === category.id ? category : c))
            : [...prev.categories, category],
        };
      });
      return;
    }
    await saveCategoryInFirestore(category);
  };

  const saveTable = async (table: CafeTable) => {
    if (demoMode) {
      commitDemoState((prev) => {
        const exists = prev.tables.some((t) => t.id === table.id);
        return {
          ...prev,
          tables: exists
            ? prev.tables.map((t) => (t.id === table.id ? table : t))
            : [...prev.tables, table],
        };
      });
      return;
    }
    await saveTableInFirestore(table);
  };

  const deleteTable = async (tableId: string) => {
    if (demoMode) {
      commitDemoState((prev) => ({
        ...prev,
        tables: prev.tables.filter((t) => t.id !== tableId),
      }));
      return;
    }
    await deleteTableInFirestore(tableId);
  };

  const saveSettings = async (next: CafeSettings) => {
    if (demoMode) {
      commitDemoState((prev) => ({ ...prev, settings: next }));
      return;
    }
    await saveSettingsInFirestore(next);
  };

  const saveStaffUser = async (staff: StaffUser) => {
    if (demoMode) {
      commitDemoState((prev) => {
        const emailKey = staff.email.trim().toLowerCase();
        const normalized = { ...staff, email: emailKey };
        const exists = prev.staffList.some((s) => s.email === emailKey);
        return {
          ...prev,
          staffList: exists
            ? prev.staffList.map((s) => (s.email === emailKey ? normalized : s))
            : [...prev.staffList, normalized],
        };
      });
      return;
    }
    await saveStaffAccessInFirestore(staff);
    const updated = await fetchStaffAccessList();
    setStaffList(updated);
  };

  const removeStaffUser = async (email: string) => {
    if (demoMode) {
      const emailKey = email.trim().toLowerCase();
      commitDemoState((prev) => ({
        ...prev,
        staffList: prev.staffList.filter((s) => s.email !== emailKey),
      }));
      return;
    }
    await deleteStaffAccessInFirestore(email);
    const updated = await fetchStaffAccessList();
    setStaffList(updated);
  };

  const seedFirestoreCatalog = async (force = false) => {
    if (demoMode) {
      resetDemoData();
      return {
        seeded: true,
        message: 'تمت إعادة ضبط البيانات التجريبية بنجاح.',
      };
    }
    return seedCafeDataToFirestore(force);
  };

  const clearAuthError = () => setAuthError(null);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code || '')
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthError(
          'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يرجى المحاولة مرة أخرى.'
        );
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'قام المتصفح بحظر نافذة تسجيل الدخول المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مرة أخرى.'
        );
        return;
      }
      setAuthError('تعذر تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.');
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  return (
    <CafeContext.Provider
      value={{
        route,
        navigate,
        qrBaseUrl,
        demoMode,
        enableDemoMode,
        disableDemoMode,
        resetDemoData,
        setDemoTable,
        authReady: effectiveAuthReady,
        user,
        userRole: effectiveUserRole,
        authError,
        clearAuthError,
        signInWithGoogle,
        signOutUser,
        loadingCatalog: effectiveLoadingCatalog,
        loadingTables: effectiveLoadingTables,
        categories: effectiveCategories,
        products: effectiveProducts,
        tables: effectiveTables,
        settings: effectiveSettings,
        selectedTableId,
        activeTable,
        tablesNotInitialized,
        tableValidationError,
        selectTableManually,
        cart,
        cartCount,
        cartTotals,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        activeTrackingToken,
        trackedOrder: effectiveTrackedOrder,
        loadingTrackedOrder: demoMode ? false : loadingTrackedOrder,
        submittingOrder,
        submitOrder,
        setActiveTrackingToken,
        staffOrders: effectiveStaffOrders,
        staffList: effectiveStaffList,
        updateOrderStatus,
        markOrderPaid,
        saveProduct,
        deleteProduct,
        saveCategory,
        saveTable,
        deleteTable,
        saveSettings,
        saveStaffUser,
        removeStaffUser,
        seedFirestoreCatalog,
      }}
    >
      {children}
    </CafeContext.Provider>
  );
}

export function useCafe() {
  const ctx = useContext(CafeContext);
  if (!ctx) throw new Error('useCafe must be used inside CafeProvider');
  return ctx;
}
