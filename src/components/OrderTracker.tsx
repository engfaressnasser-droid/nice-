import { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import type { OrderStatus } from '../types/cafe';
import { formatEGP, toMillis } from '../utils/pricing';

const STEPS: Array<{
  status: OrderStatus;
  labelAr: string;
  descAr: string;
}> = [
  {
    status: 'pending',
    labelAr: 'تم استلام الطلب',
    descAr: 'بانتظار مراجعة وقبول الكاشير',
  },
  {
    status: 'accepted',
    labelAr: 'تم قبول الطلب',
    descAr: 'تم تأكيد طلبك وجدولته للتحضير',
  },
  {
    status: 'preparing',
    labelAr: 'جاري التحضير',
    descAr: 'الباريستا يحضّر مشروباتك الآن بعناية',
  },
  {
    status: 'ready',
    labelAr: 'جاهز للتقديم',
    descAr: 'طلبك جاهز وسيصل لطاولتك خلال لحظات',
  },
  {
    status: 'delivered',
    labelAr: 'تم التوصيل',
    descAr: 'بالهناء والشفاء من نايس مارت كافيه',
  },
];

const STATUS_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  accepted: 1,
  preparing: 2,
  ready: 3,
  delivered: 4,
  cancelled: -1,
};

export function OrderTracker() {
  const {
    trackedOrder,
    activeTrackingToken,
    loadingTrackedOrder,
    navigate,
    setActiveTrackingToken,
  } = useCafe();
  const [tokenInput, setTokenInput] = useState('');

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    navigate('tracking', { trackingToken: cleaned });
  };

  if (!activeTrackingToken) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 pt-10 pb-24 md:py-16 text-center space-y-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F3ECE1] flex items-center justify-center text-[#6A5243]">
          <Coffee className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-[#2B1B12]">
            متابعة حالة الطلب مباشرة
          </h1>
          <p className="text-sm text-[#6A5243] leading-relaxed">
            عند إرسال طلب من طاولتك ستنتقل تلقائياً لشاشة المتابعة الفورية، أو
            يمكنك إدخال رمز المتابعة الخاص بطلبك أدناه.
          </p>
        </div>

        <form
          onSubmit={handleLookup}
          className="bg-white border border-[#E5DACB] rounded-2xl p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="أدخل رمز المتابعة (مثال: nt_...)"
            aria-label="رمز المتابعة"
            className={`flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#E5DACB] text-sm placeholder:font-sans placeholder:text-[#9A8577] focus:outline-none focus:border-[#B87333] ${
              tokenInput ? 'font-mono' : ''
            }`}
          />
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B87333] text-white text-xs sm:text-sm font-bold hover:bg-[#9E6026] cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>تتبع الطلب</span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => navigate('customer')}
          className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-bold hover:bg-[#4A2E1B] transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى القائمة</span>
        </button>
      </main>
    );
  }

  if (loadingTrackedOrder) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-24 text-center text-sm text-[#6A5243]">
        جاري تحميل بيانات الطلب المباشرة...
      </main>
    );
  }

  if (!trackedOrder) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 pt-12 pb-24 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-red-50 flex items-center justify-center text-red-700">
          <XCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-[#2B1B12]">
          لم يتم العثور على طلب بهذا الرمز
        </h1>
        <p className="text-sm text-[#6A5243]">
          تأكد من صحة رمز المتابعة أو ارجع إلى القائمة لبدء طلب جديد.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTrackingToken(null)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5DACB] text-xs font-bold text-[#2B1B12] cursor-pointer"
          >
            إدخال رمز آخر
          </button>
          <button
            type="button"
            onClick={() => navigate('customer')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2B1B12] text-white text-xs font-bold cursor-pointer"
          >
            العودة إلى القائمة
          </button>
        </div>
      </main>
    );
  }

  const currentIdx = STATUS_INDEX[trackedOrder.status];
  const isCancelled = trackedOrder.status === 'cancelled';
  const isPaid = trackedOrder.paymentStatus === 'paid';
  const createdTime = new Date(toMillis(trackedOrder.createdAt)).toLocaleTimeString(
    'ar-EG',
    { hour: '2-digit', minute: '2-digit' }
  );

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:py-10 space-y-5 animate-soft-in">
      <div className="bg-white border border-[#E5DACB] rounded-2xl p-5 sm:p-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#F3ECE1]">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#8C5A32]">
              متابعة الطلب الفورية · {createdTime}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#2B1B12]">
              طلب رقم{' '}
              <span className="font-mono tabular-nums">
                {trackedOrder.orderNumber}
              </span>
            </h1>
            <p className="text-sm text-[#6A5243]">
              طاولة رقم{' '}
              <span className="font-bold text-[#2B1B12] tabular-nums">
                {trackedOrder.tableNumber}
              </span>
              {trackedOrder.customerName && ` · ${trackedOrder.customerName}`}
            </p>
          </div>

          <div className="sm:text-left flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F3ECE1]">
            <div>
              <span className="text-xs text-[#6A5243] block">الإجمالي</span>
              <span className="text-xl font-extrabold tabular-nums font-mono text-[#2B1B12]">
                {formatEGP(trackedOrder.total)}
              </span>
            </div>
            <div
              data-testid="tracker-payment-status"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                isPaid
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-[#FFF6EB] text-[#8C5A32] border border-[#E5B87B]'
              }`}
            >
              {isPaid ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Banknote className="w-3.5 h-3.5" />
              )}
              <span>{isPaid ? 'تم الدفع' : 'غير مدفوع — الدفع عند الكاشير'}</span>
            </div>
          </div>
        </div>

        {/* Cancelled State */}
        {isCancelled ? (
          <div className="p-4 sm:p-5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
            <XCircle className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-red-900">
                تم إلغاء الطلب
              </h2>
              <p className="text-sm text-red-800">
                {trackedOrder.cancelReason ||
                  'نعتذر، تم إلغاء هذا الطلب من قِبل فريق الكافيه.'}
              </p>
            </div>
          </div>
        ) : (
          /* Progress Stepper */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6A5243]">
              <span>تقدم التحضير</span>
              <span className="tabular-nums">
                الخطوة {currentIdx + 1} من {STEPS.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {STEPS.map((step, index) => {
                const done = index < currentIdx;
                const active = index === currentIdx;
                return (
                  <div
                    key={step.status}
                    className={`flex items-start gap-3.5 p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-[#F3ECE1] border-[#B87333]'
                        : done
                        ? 'bg-white border-[#E5DACB]'
                        : 'bg-[#FAF6F0]/60 border-transparent opacity-60'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-[#2B1B12] text-white'
                          : active
                          ? 'bg-[#B87333] text-white'
                          : 'bg-[#E5DACB] text-[#6A5243]'
                      }`}
                    >
                      {done ? (
                        <Check className="w-4 h-4" />
                      ) : active && step.status === 'preparing' ? (
                        <ChefHat className="w-4 h-4" />
                      ) : active && step.status === 'ready' ? (
                        <Sparkles className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-bold text-[#2B1B12]">
                        {step.labelAr}
                      </h3>
                      <p className="text-xs text-[#6A5243]">{step.descAr}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Order Snapshot */}
        <div className="pt-4 border-t border-[#F3ECE1] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#2B1B12]">تفاصيل الطلب</h2>
            <span className="text-[11px] font-mono text-[#6A5243] break-all">
              {trackedOrder.trackingToken || trackedOrder.id}
            </span>
          </div>
          <div className="space-y-2">
            {trackedOrder.items.map((item, idx) => (
              <div
                key={`${item.productId}-${idx}`}
                className="flex items-start justify-between text-sm py-2 border-b border-[#F3ECE1] last:border-b-0"
              >
                <div>
                  <span className="font-bold tabular-nums text-[#2B1B12]">
                    {item.quantity}×{' '}
                  </span>
                  <span className="font-semibold text-[#2B1B12]">
                    {item.productName}
                  </span>
                  {(item.selectedSize || item.extras.length > 0) && (
                    <p className="text-xs text-[#6A5243] mt-0.5">
                      {[item.selectedSize, ...item.extras]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-xs text-[#8C5A32] mt-0.5">
                      ملاحظة: {item.notes}
                    </p>
                  )}
                </div>
                <span className="font-semibold tabular-nums text-[#2B1B12]">
                  {formatEGP(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          {trackedOrder.customerNotes && (
            <p className="text-xs text-[#6A5243] bg-[#FAF6F0] p-3 rounded-xl">
              ملاحظاتك: {trackedOrder.customerNotes}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('customer')}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-bold hover:bg-[#4A2E1B] transition-colors cursor-pointer"
          >
            طلب مشروبات إضافية
          </button>
          {(trackedOrder.status === 'delivered' || isCancelled) && (
            <button
              type="button"
              onClick={() => {
                setActiveTrackingToken(null);
                navigate('customer');
              }}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-[#E5DACB] text-xs font-semibold text-[#6A5243] hover:text-[#2B1B12] cursor-pointer"
            >
              بدء طلب جديد
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
