import { useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import { calculateUnitPrice, formatEGP } from '../utils/pricing';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function CartDrawer({ open, onClose }: CartDrawerProps) {
  const {
    cart,
    cartTotals,
    activeTable,
    tableValidationError,
    settings,
    updateCartQuantity,
    removeFromCart,
    submitOrder,
    submittingOrder,
    navigate,
  } = useCafe();

  const [customerName, setCustomerName] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [step, setStep] = useState<'cart' | 'confirm'>('cart');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const canCheckout =
    Boolean(activeTable) && !tableValidationError && settings.acceptingOrders;

  const handlePlaceOrder = async () => {
    setErrorMsg(null);
    try {
      const created = await submitOrder(customerName, customerNotes);
      setStep('cart');
      setCustomerName('');
      setCustomerNotes('');
      onClose();
      navigate('tracking', {
        trackingToken: created.trackingToken || created.id,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إرسال الطلب، يرجى المحاولة.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="سلة الطلبات"
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#1E130D]/55 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-md bg-[#FAF6F0] h-[94vh] sm:h-full rounded-t-3xl sm:rounded-none flex flex-col sm:border-r border-[#E5DACB] animate-soft-in overflow-hidden">
        {/* Mobile sheet handle */}
        <div className="sm:hidden bg-white pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-[#D9CBB9]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#E5DACB] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#2B1B12]">
              {step === 'cart' ? 'سلة طلباتك' : 'مراجعة وتأكيد الطلب'}
            </h2>
            <p className="text-xs text-[#6A5243]">
              {activeTable
                ? `طاولة رقم ${activeTable.tableNumber} · ${activeTable.zoneAr}`
                : 'لم يتم تحديد طاولة نشطة'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق السلة"
            className="w-11 h-11 rounded-xl bg-[#F3ECE1] text-[#2B1B12] flex items-center justify-center hover:bg-[#E5DACB] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Table / Store warning */}
        {(!activeTable || tableValidationError) && (
          <div className="mx-4 mt-3 p-3.5 rounded-xl bg-[#FFF6EB] border border-[#E5B87B] flex items-start gap-2.5 text-xs text-[#6E4014] shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {tableValidationError ||
                'يرجى مسح رمز QR الموجود على طاولتك لتحديد رقم الطاولة قبل تأكيد الطلب.'}
            </span>
          </div>
        )}
        {!settings.acceptingOrders && (
          <div className="mx-4 mt-3 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>الكافيه متوقف مؤقتاً عن استقبال الطلبات حالياً.</span>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F3ECE1] flex items-center justify-center text-[#6A5243]">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <p className="text-base font-bold text-[#2B1B12]">
                سلة الطلبات فارغة
              </p>
              <p className="text-sm text-[#6A5243]">
                اختر مشروباتك أو حلوياتك المفضلة من القائمة لإضافتها هنا.
              </p>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-3">
              {cart.map((item) => {
                const unitPrice = calculateUnitPrice(
                  item.product,
                  item.selectedSize,
                  item.selectedExtras
                );
                return (
                  <div
                    key={item.cartKey}
                    className="p-4 rounded-2xl bg-white border border-[#E5DACB] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-[#2B1B12]">
                          {item.product.nameAr}
                        </h3>
                        <p className="text-xs text-[#6A5243]">
                          {item.selectedSize
                            ? `الحجم: ${item.selectedSize.nameAr}`
                            : 'حجم قياسي'}
                          {item.selectedExtras.length > 0 &&
                            ` · ${item.selectedExtras
                              .map((e) => e.nameAr)
                              .join('، ')}`}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-[#8C5A32]">
                            ملاحظة: {item.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.cartKey)}
                        aria-label={`حذف ${item.product.nameAr}`}
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-[#8E6F5E] hover:text-[#B91C1C] hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#F3ECE1]">
                      <div className="flex items-center gap-1.5 bg-[#F3ECE1] rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.cartKey, -1)}
                          aria-label={`إنقاص كمية ${item.product.nameAr}`}
                          className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-white text-[#2B1B12] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center text-sm font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.cartKey, 1)}
                          aria-label={`زيادة كمية ${item.product.nameAr}`}
                          className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-white text-[#2B1B12] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <span className="text-sm font-extrabold tabular-nums font-mono text-[#2B1B12]">
                        {formatEGP(unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-[#E5DACB] space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6A5243]">رقم الطاولة</span>
                  <span className="font-bold text-[#2B1B12]">
                    طاولة رقم {activeTable?.tableNumber}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#F3ECE1] space-y-2">
                  {cart.map((item) => {
                    const unit = calculateUnitPrice(
                      item.product,
                      item.selectedSize,
                      item.selectedExtras
                    );
                    return (
                      <div
                        key={item.cartKey}
                        className="flex items-start justify-between text-xs gap-2"
                      >
                        <div className="text-[#2B1B12]">
                          <span className="font-bold tabular-nums">
                            {item.quantity}×{' '}
                          </span>
                          <span className="font-semibold">
                            {item.product.nameAr}
                          </span>
                          {(item.selectedSize || item.selectedExtras.length > 0) && (
                            <div className="text-[#6A5243] mt-0.5">
                              {[
                                item.selectedSize?.nameAr,
                                ...item.selectedExtras.map((e) => e.nameAr),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {item.notes && (
                            <div className="text-[#8C5A32] mt-0.5">
                              ملاحظة: {item.notes}
                            </div>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums shrink-0">
                          {formatEGP(unit * item.quantity)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F3ECE1] border border-[#E5DACB] flex items-center gap-2.5 text-xs text-[#2B1B12] font-semibold">
                <Banknote className="w-4 h-4 text-[#B87333] shrink-0" />
                <span>الدفع عند الكاشير — لا يتطلب دفعاً إلكترونياً الآن</span>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-bold text-[#2B1B12] mb-1.5"
                  >
                    الاسم (اختياري)
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="اكتب اسمك ليسهل نداء الطلب"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E5DACB] text-sm focus:outline-none focus:border-[#B87333]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="checkout-notes"
                    className="block text-xs font-bold text-[#2B1B12] mb-1.5"
                  >
                    ملاحظات عامة للباريستا (اختياري)
                  </label>
                  <textarea
                    id="checkout-notes"
                    rows={2}
                    maxLength={240}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="مثال: تقديم الحلويات مع القهوة في نفس الوقت"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E5DACB] text-sm focus:outline-none focus:border-[#B87333]"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="p-4 sm:p-5 bg-white border-t border-[#E5DACB] space-y-3.5 shrink-0">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6A5243]">
                <span>المجموع الفرعي</span>
                <span className="tabular-nums font-medium">
                  {formatEGP(cartTotals.subtotal)}
                </span>
              </div>
              {settings.serviceFeePercent > 0 && (
                <div className="flex justify-between text-[#6A5243]">
                  <span>رسوم الخدمة ({settings.serviceFeePercent}%)</span>
                  <span className="tabular-nums font-medium">
                    {formatEGP(cartTotals.serviceFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-[#2B1B12] pt-2 border-t border-[#F3ECE1]">
                <span>الإجمالي</span>
                <span className="tabular-nums font-mono">
                  {formatEGP(cartTotals.total)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                disabled={!canCheckout}
                onClick={() => setStep('confirm')}
                className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] font-bold text-sm hover:bg-[#4A2E1B] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                متابعة لتأكيد الطلب
              </button>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={() => setStep('cart')}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-[#E5DACB] text-sm font-semibold text-[#2B1B12] hover:bg-[#F3ECE1] transition-colors cursor-pointer"
                >
                  رجوع
                </button>
                <button
                  type="button"
                  disabled={submittingOrder || !canCheckout}
                  onClick={handlePlaceOrder}
                  className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-[#B87333] text-white font-bold text-sm hover:bg-[#9E6026] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {submittingOrder ? 'جاري إرسال الطلب...' : 'تأكيد الطلب'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
