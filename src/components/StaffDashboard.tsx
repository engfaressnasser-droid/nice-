import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  FlaskConical,
  LayoutGrid,
  LogIn,
  LogOut,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Truck,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import type { Order, OrderStatus } from '../types/cafe';
import {
  formatEGP,
  formatElapsedArabic,
  isOrderDelayed,
  sortOrdersForCashier,
  toMillis,
} from '../utils/pricing';

type SidebarFilter =
  | 'all'
  | 'pending'
  | 'prep'
  | 'ready'
  | 'unpaid'
  | 'delayed';

const COLUMNS: Array<{
  id: 'new' | 'accepted' | 'preparing' | 'ready' | 'completed';
  titleAr: string;
  statuses: OrderStatus[];
  colClass: string;
  badgeClass: string;
}> = [
  {
    id: 'new',
    titleAr: 'طلبات جديدة',
    statuses: ['pending'],
    colClass: 'bg-[#FFF6EB] border-[#E5B87B]',
    badgeClass: 'bg-[#B87333] text-white',
  },
  {
    id: 'accepted',
    titleAr: 'مقبولة',
    statuses: ['accepted'],
    colClass: 'bg-[#F3ECE1] border-[#D9CBB9]',
    badgeClass: 'bg-[#2B1B12] text-[#FAF6F0]',
  },
  {
    id: 'preparing',
    titleAr: 'جاري التحضير',
    statuses: ['preparing'],
    colClass: 'bg-[#F5EFE6] border-[#C99B6D]',
    badgeClass: 'bg-[#8C5A32] text-white',
  },
  {
    id: 'ready',
    titleAr: 'جاهز للتقديم',
    statuses: ['ready'],
    colClass: 'bg-emerald-50/80 border-emerald-200',
    badgeClass: 'bg-emerald-700 text-white',
  },
  {
    id: 'completed',
    titleAr: 'مكتمل / ملغي',
    statuses: ['delivered', 'cancelled'],
    colClass: 'bg-white border-[#E5DACB]',
    badgeClass: 'bg-[#6A5243] text-white',
  },
];

const STATUS_BADGE_MAP: Record<
  OrderStatus,
  { labelAr: string; className: string }
> = {
  pending: {
    labelAr: 'جديد',
    className: 'bg-[#B87333] text-white',
  },
  accepted: {
    labelAr: 'مقبول',
    className: 'bg-[#F3ECE1] text-[#2B1B12] border border-[#D9CBB9]',
  },
  preparing: {
    labelAr: 'قيد التحضير',
    className: 'bg-amber-50 text-amber-900 border border-amber-200',
  },
  ready: {
    labelAr: 'جاهز',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  delivered: {
    labelAr: 'تم التسليم',
    className: 'bg-stone-100 text-stone-800 border border-stone-200',
  },
  cancelled: {
    labelAr: 'ملغي',
    className: 'bg-red-50 text-red-800 border border-red-200',
  },
};

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.48);
  } catch {
    // ignore audio block
  }
}

function LiveDesktopClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const dateStr = now.toLocaleDateString('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="flex items-center gap-3 text-xs text-[#5C4538]">
      <span>{dateStr}</span>
      <span aria-hidden="true">·</span>
      <span className="font-mono font-bold tabular-nums text-sm text-[#2B1B12]">
        {timeStr}
      </span>
    </div>
  );
}

export function StaffDashboard() {
  const {
    authReady,
    user,
    userRole,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
    staffOrders,
    tables,
    updateOrderStatus,
    markOrderPaid,
    navigate,
    demoMode,
    enableDemoMode,
    disableDemoMode,
    resetDemoData,
  } = useCafe();

  const [signingIn, setSigningIn] = useState(false);

  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');
  const [tableFilter, setTableFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newOrderNotice, setNewOrderNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const seenPendingIds = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  // Refresh elapsed timer every 15s for accurate "time since order" and delayed alerts
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  // Keyboard shortcuts: "/" focuses search, "Escape" closes cancel modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && cancelTarget) {
        setCancelTarget(null);
        setCancelReason('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelTarget]);

  // Incoming pending order chime & visual alert
  useEffect(() => {
    const pendingOrders = staffOrders.filter((o) => o.status === 'pending');
    if (!initializedRef.current) {
      pendingOrders.forEach((o) => seenPendingIds.current.add(o.id));
      initializedRef.current = true;
      return;
    }
    const fresh = pendingOrders.find((o) => !seenPendingIds.current.has(o.id));
    pendingOrders.forEach((o) => seenPendingIds.current.add(o.id));
    if (fresh) {
      if (soundEnabled) playNotificationChime();
      setNewOrderNotice(
        `طلب جديد #${fresh.orderNumber} — طاولة رقم ${fresh.tableNumber}`
      );
      const timer = setTimeout(() => setNewOrderNotice(null), 8000);
      return () => clearTimeout(timer);
    }
  }, [staffOrders, soundEnabled]);

  const stats = useMemo(() => {
    const todayStr = new Date(nowMs).toISOString().slice(0, 10);
    let pendingCount = 0;
    let prepCount = 0;
    let readyCount = 0;
    let unpaidCount = 0;
    let delayedCount = 0;
    let todayRevenue = 0;

    for (const o of staffOrders) {
      if (o.status === 'pending') pendingCount += 1;
      if (o.status === 'accepted' || o.status === 'preparing') prepCount += 1;
      if (o.status === 'ready') readyCount += 1;
      if (o.paymentStatus !== 'paid' && o.status !== 'cancelled') {
        unpaidCount += 1;
      }
      if (isOrderDelayed(o, nowMs, 10)) {
        delayedCount += 1;
      }
      const orderDay = new Date(toMillis(o.createdAt))
        .toISOString()
        .slice(0, 10);
      if (orderDay === todayStr && o.status !== 'cancelled') {
        todayRevenue += Number(o.total) || 0;
      }
    }

    return {
      total: staffOrders.length,
      pendingCount,
      prepCount,
      readyCount,
      unpaidCount,
      delayedCount,
      todayRevenue: Math.round(todayRevenue * 100) / 100,
    };
  }, [staffOrders, nowMs]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = sortOrdersForCashier(staffOrders);
    return sorted.filter((order) => {
      if (tableFilter !== 'all' && order.tableId !== tableFilter) return false;
      if (sidebarFilter === 'pending' && order.status !== 'pending') {
        return false;
      }
      if (
        sidebarFilter === 'prep' &&
        order.status !== 'accepted' &&
        order.status !== 'preparing'
      ) {
        return false;
      }
      if (sidebarFilter === 'ready' && order.status !== 'ready') return false;
      if (
        sidebarFilter === 'unpaid' &&
        (order.paymentStatus === 'paid' || order.status === 'cancelled')
      ) {
        return false;
      }
      if (sidebarFilter === 'delayed' && !isOrderDelayed(order, nowMs, 10)) {
        return false;
      }

      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        String(order.tableNumber).includes(q) ||
        (order.customerName || '').toLowerCase().includes(q) ||
        order.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [staffOrders, tableFilter, sidebarFilter, searchQuery, nowMs]);

  const canAccessStaff =
    authReady && (userRole === 'staff' || userRole === 'admin');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-6 text-sm text-[#6A5243]">
        جاري التحقق من صلاحيات الكاشير والموظفين...
      </div>
    );
  }

  if (!canAccessStaff) {
    const handleGoogleSignIn = async () => {
      clearAuthError();
      setSigningIn(true);
      try {
        await signInWithGoogle();
      } finally {
        setSigningIn(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#FAF6F0] flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-[#E5DACB] rounded-2xl max-w-md w-full p-7 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F3ECE1] flex items-center justify-center text-[#2B1B12]">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#8C5A32]">NICE MART</p>
            <h1 className="text-xl font-extrabold text-[#2B1B12]">
              شاشة الكاشير المركزية — تسجيل الدخول مطلوب
            </h1>
          </div>

          {!user ? (
            <>
              <p className="text-sm text-[#5C4538] leading-relaxed">
                هذه الشاشة مخصصة لطاقم الكاشير والباريستا في نايس مارت لاستقبال
                طلبات جميع الطاولات وتحصيل المدفوعات.
              </p>
              {authError && (
                <div
                  role="alert"
                  className="text-xs font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl p-3 space-y-2"
                >
                  <p>{authError}</p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block underline font-bold text-[#2B1B12]"
                  >
                    فتح شاشة الكاشير في نافذة جديدة لتسجيل الدخول
                  </a>
                </div>
              )}
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-bold hover:bg-[#4A2E1B] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {signingIn
                    ? 'جاري فتح نافذة تسجيل الدخول...'
                    : 'تسجيل الدخول بحساب Google'}
                </span>
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
                الحساب ({user.email}) غير مضاف ضمن قائمة الموظفين المصرح لهم.
                اطلب من المدير تفعيل صلاحيتك من لوحة الإدارة.
              </p>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2B1B12] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </>
          )}

          <div className="pt-2 border-t border-[#F3ECE1] space-y-2.5">
            <button
              type="button"
              onClick={() => enableDemoMode()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#B87333] text-white text-xs sm:text-sm font-bold hover:bg-[#9E6026] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4" />
              <span>تشغيل الوضع التجريبي (دخول كاشير للاختبار)</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('customer')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#6A5243] hover:text-[#2B1B12] cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة إلى موقع العميل</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleAction = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      await updateOrderStatus(orderId, nextStatus, {
        acceptedBy: demoMode
          ? 'كاشير تجريبي'
          : user?.displayName || user?.email || 'كاشير نايس مارت',
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleMarkPaid = async (orderId: string) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      await markOrderPaid(orderId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذر تحديث حالة الدفع.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyOrderId(cancelTarget.id);
    setActionError(null);
    try {
      await updateOrderStatus(cancelTarget.id, 'cancelled', {
        cancelReason: cancelReason.trim() || 'تم الإلغاء من قِبل الكاشير',
      });
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذر إلغاء الطلب.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const navFilters: Array<{
    id: SidebarFilter;
    label: string;
    count: number;
  }> = [
    { id: 'all', label: 'جميع الطلبات', count: stats.total },
    { id: 'pending', label: 'طلبات جديدة', count: stats.pendingCount },
    { id: 'prep', label: 'قيد التحضير', count: stats.prepCount },
    { id: 'ready', label: 'جاهز للتقديم', count: stats.readyCount },
    { id: 'unpaid', label: 'بانتظار الدفع', count: stats.unpaidCount },
    { id: 'delayed', label: 'طلبات متأخرة', count: stats.delayedCount },
  ];

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1E130D] flex flex-col lg:flex-row">
      {/* ===== DESKTOP-FIRST FIXED RIGHT SIDEBAR (Arabic RTL, >= 1024px only) ===== */}
      <aside
        aria-label="شريط تحكم الكاشير"
        className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 bg-[#2B1B12] text-[#FAF6F0] sticky top-0 h-screen border-l border-[#4A2E1B]"
      >
        <div className="p-5 border-b border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xl font-extrabold tracking-tight">
              NICE MART
            </span>
            <span className="text-[11px] font-mono text-[#E5C19B]">POS</span>
          </div>
          <p className="text-xs text-[#E5C19B]/90">
            شاشة الكاشير المركزية · السويس
          </p>
          {demoMode && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#B87333] text-white text-[11px] font-bold">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>وضع تجريبي للاختبار</span>
            </div>
          )}
        </div>

        {/* Sidebar Navigation Filters */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <div className="space-y-1.5">
            <p className="px-2 text-[11px] font-bold text-[#E5C19B]/80 mb-2">
              عرض الطلبات
            </p>
            {navFilters.map((item) => {
              const active = sidebarFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSidebarFilter(item.id)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B87333] text-white'
                      : 'text-[#FAF6F0]/85 hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums px-2 py-0.5 rounded-md text-[11px] ${
                      item.id === 'delayed' && item.count > 0
                        ? 'bg-red-600 text-white'
                        : active
                        ? 'bg-white/20 text-white'
                        : 'bg-white/10 text-[#E5C19B]'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <label
              htmlFor="desktop-table-filter"
              className="block px-1 text-[11px] font-bold text-[#E5C19B]/80"
            >
              تصفية حسب الطاولة
            </label>
            <select
              id="desktop-table-filter"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#3D271B] border border-white/15 text-xs font-semibold text-[#FAF6F0] cursor-pointer"
            >
              <option value="all">كل الطاولات</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  طاولة {t.tableNumber} — {t.zoneAr}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <p className="px-1 text-[11px] font-bold text-[#E5C19B]/80">
              التنبيهات الصوتية
            </p>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#3D271B] hover:bg-[#4A2E1B] text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#E5C19B]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-white/50" />
                )}
                <span>{soundEnabled ? 'الصوت مفعل' : 'الصوت صامت'}</span>
              </span>
              <span className="text-[11px] text-[#E5C19B]">
                {soundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => playNotificationChime()}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-white/15 text-[11px] font-semibold text-[#E5C19B] hover:bg-white/10 cursor-pointer"
            >
              تجربة نغمة التنبيه
            </button>
          </div>
        </div>

        {/* Sidebar Footer Links */}
        <div className="p-4 border-t border-white/10 space-y-2">
          {userRole === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#E5C19B]" />
              <span>لوحة الإدارة</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('customer')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>قائمة العميل</span>
          </button>
          {demoMode ? (
            <>
              <button
                type="button"
                onClick={() => resetDemoData()}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-white/15 hover:bg-white/10 text-[#E5C19B] text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة ضبط بيانات التجربة</span>
              </button>
              <button
                type="button"
                onClick={() => disableDemoMode()}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-red-200 hover:bg-red-950/50 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>إنهاء الوضع التجريبي</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => signOutUser()}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl text-red-200 hover:bg-red-950/50 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          )}
        </div>
      </aside>

      {/* ===== MAIN CASHIER WORKSPACE ===== */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Top Header (>= 1024px) */}
        <header className="hidden lg:flex items-center justify-between gap-6 px-6 py-4 bg-white border-b border-[#E5DACB] sticky top-0 z-20">
          <div className="space-y-0.5">
            <h1 className="text-lg font-extrabold text-[#2B1B12]">
              لوحة إدارة الطلبات المباشرة
            </h1>
            <LiveDesktopClock />
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-72">
              <Search className="w-4 h-4 text-[#8E6F5E] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="بحث في الطلبات (اختصار /)"
                placeholder="بحث برقم الطلب، الطاولة، أو الصنف (/)"
                className="w-full min-h-[40px] pr-10 pl-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#E5DACB] text-xs focus:outline-none focus:border-[#B87333]"
              />
            </div>

            <div className="flex items-center gap-3 pl-1 border-r border-[#E5DACB] pr-4">
              <div className="text-right">
                <p className="text-xs font-extrabold text-[#2B1B12]">
                  {demoMode
                    ? 'كاشير تجريبي (وضع الاختبار)'
                    : user?.displayName || 'كاشير نايس مارت'}
                </p>
                <p className="text-[11px] font-mono text-[#6A5243]">
                  {demoMode ? 'بيانات محلية للاختبار' : user?.email}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile / Tablet Compact Header (< 1024px — NO desktop sidebar) */}
        <header className="lg:hidden bg-[#2B1B12] text-[#FAF6F0] px-4 py-3 space-y-3 sticky top-0 z-20">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-base font-extrabold">
                NICE MART · الكاشير{demoMode ? ' (تجريبي)' : ''}
              </p>
              <p className="text-[11px] text-[#E5C19B] truncate max-w-[200px]">
                {demoMode
                  ? 'وضع الاختبار المحلي'
                  : user?.displayName || user?.email}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                aria-label={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#E5C19B]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-white/50" />
                )}
              </button>
              <button
                type="button"
                onClick={() => navigate('customer')}
                className="min-h-[40px] px-3 rounded-xl bg-white/10 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                القائمة
              </button>
              {demoMode ? (
                <button
                  type="button"
                  onClick={() => disableDemoMode()}
                  aria-label="إنهاء الوضع التجريبي"
                  className="min-h-[40px] px-3 rounded-xl bg-red-900/60 text-red-100 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  إنهاء
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  aria-label="تسجيل الخروج"
                  className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-red-200 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {navFilters.map((item) => {
              const active = sidebarFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSidebarFilter(item.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-[#B87333] text-white'
                      : 'bg-white/10 text-[#FAF6F0]/85'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums text-[11px]">
                    ({item.count})
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 space-y-5">
          {/* Statistics Strip */}
          <section
            aria-label="إحصائيات الكاشير"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            <div className="bg-white border border-[#E5DACB] rounded-2xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#6A5243]">طلبات جديدة</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-[#B87333]">
                {stats.pendingCount}
              </p>
            </div>
            <div className="bg-white border border-[#E5DACB] rounded-2xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#6A5243]">قيد التحضير</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1B12]">
                {stats.prepCount}
              </p>
            </div>
            <div className="bg-white border border-[#E5DACB] rounded-2xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#6A5243]">
                بانتظار الدفع
              </p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-[#8C5A32]">
                {stats.unpaidCount}
              </p>
            </div>
            <div
              className={`border rounded-2xl p-4 space-y-1 ${
                stats.delayedCount > 0
                  ? 'bg-red-50 border-red-300'
                  : 'bg-white border-[#E5DACB]'
              }`}
            >
              <p
                className={`text-xs font-semibold ${
                  stats.delayedCount > 0 ? 'text-red-800' : 'text-[#6A5243]'
                }`}
              >
                {stats.delayedCount > 0 ? 'تنبيه: طلبات متأخرة' : 'مبيعات اليوم'}
              </p>
              <p
                className={`text-2xl font-extrabold font-mono tabular-nums ${
                  stats.delayedCount > 0 ? 'text-red-800' : 'text-[#2B1B12]'
                }`}
              >
                {stats.delayedCount > 0
                  ? stats.delayedCount
                  : formatEGP(stats.todayRevenue)}
              </p>
            </div>
          </section>

          {/* Visual New Order Alert */}
          {newOrderNotice && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#B87333] text-white flex items-center justify-between gap-4 animate-soft-in"
            >
              <div className="flex items-center gap-3">
                <BellRing className="w-5 h-5 shrink-0" />
                <span className="text-sm font-bold">{newOrderNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNewOrderNotice(null)}
                className="text-xs font-bold underline cursor-pointer"
              >
                إخفاء
              </button>
            </div>
          )}

          {/* Delayed Orders Alert Banner */}
          {stats.delayedCount > 0 && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-900 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
                <span>
                  يوجد {stats.delayedCount} طلب مضى على استلامه أكثر من ١٠ دقائق
                  ولم يكتمل تسليمه بعد.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSidebarFilter((f) => (f === 'delayed' ? 'all' : 'delayed'))
                }
                className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800 cursor-pointer"
              >
                {sidebarFilter === 'delayed'
                  ? 'عرض كل الطلبات'
                  : 'تصفية المتأخرة'}
              </button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800"
            >
              {actionError}
            </div>
          )}

          {/* ===== DESKTOP MULTI-COLUMN ORDER BOARD (>= 1024px) ===== */}
          <div className="hidden lg:grid lg:grid-cols-3 2xl:grid-cols-5 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colOrders = filteredOrders.filter((o) =>
                col.statuses.includes(o.status)
              );
              return (
                <section
                  key={col.id}
                  data-testid={`staff-col-${col.id}`}
                  className={`border rounded-2xl p-3 space-y-3 min-h-[460px] ${col.colClass}`}
                >
                  <div className="flex items-center justify-between pb-2.5 border-b border-black/10">
                    <h2 className="text-sm font-extrabold text-[#2B1B12] whitespace-nowrap">
                      {col.titleAr}
                    </h2>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${col.badgeClass}`}
                    >
                      {colOrders.length}
                    </span>
                  </div>

                  {colOrders.length === 0 ? (
                    <p className="text-xs text-[#7D6657] text-center py-12">
                      لا توجد طلبات
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {colOrders.map((order) => (
                        <CashierOrderCard
                          key={order.id}
                          order={order}
                          nowMs={nowMs}
                          busy={busyOrderId === order.id}
                          onAction={handleAction}
                          onMarkPaid={handleMarkPaid}
                          onRequestCancel={() => setCancelTarget(order)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* ===== MOBILE & TABLET COMPACT RESPONSIVE ORDER LIST (< 1024px) ===== */}
          <div className="lg:hidden space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="bg-white border border-[#E5DACB] rounded-2xl p-10 text-center text-sm text-[#6A5243]">
                لا توجد طلبات مطابقة للتصفية الحالية.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredOrders.map((order) => (
                  <CashierOrderCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    busy={busyOrderId === order.id}
                    onAction={handleAction}
                    onMarkPaid={handleMarkPaid}
                    onRequestCancel={() => setCancelTarget(order)}
                  />
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Cancel Order Dialog */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E130D]/60 p-4"
        >
          <div className="bg-white border border-[#E5DACB] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#2B1B12]">
              إلغاء الطلب #{cancelTarget.orderNumber}
            </h2>
            <p className="text-xs text-[#6A5243]">
              طاولة رقم {cancelTarget.tableNumber} — يرجى توضيح سبب الإلغاء
              ليظهر للعميل.
            </p>
            <input
              type="text"
              maxLength={200}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="مثال: نفاد أحد المكونات أو طلب العميل"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E5DACB] text-sm focus:outline-none focus:border-[#B87333]"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E5DACB] text-xs font-bold text-[#2B1B12] cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-bold hover:bg-red-800 cursor-pointer"
              >
                تأكيد الإلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CashierOrderCard({
  order,
  nowMs,
  busy,
  onAction,
  onMarkPaid,
  onRequestCancel,
}: {
  order: Order;
  nowMs: number;
  busy: boolean;
  onAction: (orderId: string, next: OrderStatus) => void;
  onMarkPaid: (orderId: string) => void;
  onRequestCancel: () => void;
}) {
  const timeStr = new Date(toMillis(order.createdAt)).toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const elapsedStr = formatElapsedArabic(order.createdAt, nowMs);
  const delayed = isOrderDelayed(order, nowMs, 10);
  const statusBadge = STATUS_BADGE_MAP[order.status];
  const isPaid = order.paymentStatus === 'paid';
  const isNew = order.status === 'pending';

  return (
    <article
      className={`bg-white rounded-2xl p-4 space-y-3 border transition-colors ${
        delayed
          ? 'border-red-500 ring-1 ring-red-200'
          : isNew
          ? 'border-[#B87333]'
          : 'border-[#E5DACB]'
      }`}
    >
      {/* Delayed Order Alert */}
      {delayed && (
        <div className="px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] font-extrabold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>طلب متأخر · {elapsedStr}</span>
        </div>
      )}

      {/* Top Row: Large Table Number + Order Number + Elapsed Time */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[#F3ECE1]">
        <div className="space-y-1 min-w-0">
          <span className="inline-block px-3 py-1 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-extrabold tabular-nums">
            طاولة {order.tableNumber}
          </span>
          <p className="text-xs font-mono font-bold text-[#6A5243]">
            {order.orderNumber}
            {order.customerName ? ` · ${order.customerName}` : ''}
          </p>
        </div>

        <div className="text-left space-y-1 shrink-0">
          <div className="text-xs font-bold text-[#2B1B12] flex items-center justify-end gap-1 tabular-nums whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-[#8C5A32] shrink-0" />
            <span>{elapsedStr}</span>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <span className="text-[11px] font-mono text-[#6A5243] tabular-nums">
              {timeStr}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${statusBadge.className}`}
            >
              {statusBadge.labelAr}
            </span>
          </div>
        </div>
      </div>

      {/* Items List */}
      <ul className="space-y-2 text-xs sm:text-[13px]">
        {order.items.map((item, idx) => (
          <li key={`${item.productId}-${idx}`} className="space-y-0.5">
            <div className="flex items-baseline justify-between gap-2 font-bold text-[#2B1B12]">
              <span>
                <span className="tabular-nums font-mono text-[#B87333]">
                  {item.quantity}×{' '}
                </span>
                {item.productName}
              </span>
              <span className="tabular-nums font-mono text-[#5C4538] whitespace-nowrap shrink-0">
                {formatEGP(item.unitPrice * item.quantity)}
              </span>
            </div>
            {(item.selectedSize || item.extras.length > 0) && (
              <p className="text-[11px] text-[#6A5243]">
                {[item.selectedSize, ...item.extras].filter(Boolean).join(' · ')}
              </p>
            )}
            {item.notes && (
              <p className="text-[11px] text-[#8C5A32] font-semibold">
                ملاحظة: {item.notes}
              </p>
            )}
          </li>
        ))}
      </ul>

      {order.customerNotes && (
        <p className="text-xs bg-[#FAF6F0] border border-[#E5DACB] text-[#5C4538] p-2.5 rounded-xl font-medium">
          ملاحظات العميل: {order.customerNotes}
        </p>
      )}

      {order.status === 'cancelled' && order.cancelReason && (
        <p className="text-xs bg-red-50 text-red-800 p-2.5 rounded-xl">
          سبب الإلغاء: {order.cancelReason}
        </p>
      )}

      {/* Total & Payment Status */}
      <div className="pt-2.5 border-t border-[#F3ECE1] space-y-2.5">
        <div className="flex items-center justify-between text-sm font-extrabold text-[#2B1B12]">
          <span>الإجمالي</span>
          <span className="tabular-nums font-mono text-base">
            {formatEGP(order.total)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
              isPaid
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {isPaid ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <Banknote className="w-3.5 h-3.5" />
            )}
            <span>{isPaid ? 'تم الدفع' : 'غير مدفوع'}</span>
          </span>

          {!isPaid && order.status !== 'cancelled' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onMarkPaid(order.id)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              تأكيد الدفع
            </button>
          )}
        </div>
      </div>

      {/* Large Touch/Mouse Action Buttons */}
      {order.status !== 'delivered' && order.status !== 'cancelled' && (
        <div className="flex items-center gap-2 pt-1">
          {order.status === 'pending' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(order.id, 'accepted')}
              className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>قبول الطلب</span>
            </button>
          )}
          {order.status === 'accepted' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(order.id, 'preparing')}
              className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-[#B87333] text-white text-xs font-bold hover:bg-[#9E6026] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ChefHat className="w-4 h-4" />
              <span>بدء التحضير</span>
            </button>
          )}
          {order.status === 'preparing' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(order.id, 'ready')}
              className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>جاهز للتقديم</span>
            </button>
          )}
          {order.status === 'ready' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(order.id, 'delivered')}
              className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-4 h-4" />
              <span>تم التسليم</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onRequestCancel}
            aria-label={`إلغاء الطلب ${order.orderNumber}`}
            className="min-h-[42px] w-[42px] rounded-xl border border-red-200 text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer shrink-0"
          >
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}
    </article>
  );
}
