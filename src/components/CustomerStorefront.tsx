import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Coffee,
  FlaskConical,
  MapPin,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import { HERO_IMAGE } from '../data/demoData';
import type { Product } from '../types/cafe';
import { formatEGP } from '../utils/pricing';
import { ProductModal } from './ProductModal';

interface CustomerStorefrontProps {
  onOpenCart: () => void;
  onExploreMenu: () => void;
}

const STATUS_LABEL_AR: Record<string, string> = {
  pending: 'قيد المراجعة',
  accepted: 'تم القبول',
  preparing: 'جاري التحضير',
  ready: 'جاهز للتقديم',
  delivered: 'تم التوصيل',
  cancelled: 'ملغي',
};

export function CustomerStorefront({
  onOpenCart,
  onExploreMenu,
}: CustomerStorefrontProps) {
  const {
    loadingCatalog,
    loadingTables,
    categories,
    products,
    tables,
    settings,
    selectedTableId,
    activeTable,
    tablesNotInitialized,
    tableValidationError,
    selectTableManually,
    addToCart,
    activeTrackingToken,
    trackedOrder,
    navigate,
    cartCount,
    cartTotals,
    demoMode,
    enableDemoMode,
    disableDemoMode,
    resetDemoData,
    setDemoTable,
  } = useCafe();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.archived) return false;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        (p.nameEn || '').toLowerCase().includes(q) ||
        p.descriptionAr.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategoryId, searchQuery]);

  const featuredProducts = useMemo(
    () => products.filter((p) => !p.archived && p.available && p.featured).slice(0, 3),
    [products]
  );

  return (
    <main className="pb-20 md:pb-16">
      {/* Table Status Strip */}
      <section
        aria-label="معلومات الطاولة"
        className="bg-[#F3ECE1] border-b border-[#E5DACB]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2B1B12] text-[#FAF6F0] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-[#E5C19B]" />
            </div>

            {activeTable ? (
              <div className="text-xs sm:text-sm truncate">
                <span className="font-extrabold text-[#2B1B12]">
                  تم تحديد طاولتك: طاولة رقم {activeTable.tableNumber}
                </span>
                <span className="text-[#6A5243]">
                  {' '}
                  · {activeTable.zoneAr} · الدفع عند الكاشير
                </span>
              </div>
            ) : loadingTables && selectedTableId ? (
              <span className="text-xs sm:text-sm font-medium text-[#5C4538]">
                جاري التحقق من بيانات الطاولة...
              </span>
            ) : tablesNotInitialized && tableValidationError ? (
              <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#8C5A32] font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{tableValidationError}</span>
              </div>
            ) : tableValidationError ? (
              <div className="flex items-center gap-1.5 text-xs sm:text-sm text-red-800 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{tableValidationError}</span>
              </div>
            ) : (
              <span className="text-xs sm:text-sm font-medium text-[#5C4538]">
                امسح رمز QR على الطاولة لتحديد طاولتك تلقائياً
              </span>
            )}
          </div>

          {settings.allowManualTableSelection && tables.length > 0 && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label
                htmlFor="manual-table-select"
                className="text-xs font-semibold text-[#5C4538] whitespace-nowrap"
              >
                الطاولة:
              </label>
              <select
                id="manual-table-select"
                value={activeTable?.id || ''}
                onChange={(e) => {
                  if (e.target.value) selectTableManually(e.target.value);
                }}
                className="flex-1 sm:flex-initial min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#D9CBB9] text-xs font-bold text-[#2B1B12] cursor-pointer"
              >
                <option value="">اختر طاولة...</option>
                {tables
                  .filter((t) => t.active)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      طاولة {t.tableNumber} — {t.zoneAr}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Inline Demo Mode Control Bar (non-sticky so mobile chrome stays minimal) */}
      {demoMode && (
        <section
          aria-label="أدوات الوضع التجريبي"
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-3"
        >
          <div className="bg-[#2B1B12] text-[#FAF6F0] border border-[#4A2E1B] rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                <FlaskConical className="w-4 h-4 text-[#E5C19B] shrink-0" />
                <span>الوضع التجريبي مفعل</span>
                <span className="text-[11px] font-normal text-[#E5C19B]">
                  · بيانات محلية للاختبار بدون تسجيل دخول
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('staff')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#B87333] text-white text-xs font-bold hover:bg-[#9E6026] cursor-pointer whitespace-nowrap"
                >
                  تجربة شاشة الكاشير
                </button>
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 text-[#FAF6F0] text-xs font-bold hover:bg-white/20 cursor-pointer whitespace-nowrap"
                >
                  لوحة الإدارة
                </button>
                <button
                  type="button"
                  onClick={() => resetDemoData()}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-white/20 text-[#E5C19B] text-xs font-semibold hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة ضبط</span>
                </button>
                <button
                  type="button"
                  onClick={() => disableDemoMode()}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-red-300/40 text-red-200 text-xs font-semibold hover:bg-red-950/50 cursor-pointer whitespace-nowrap"
                >
                  إنهاء التجربة
                </button>
              </div>
            </div>

            {tables.filter((t) => t.active).length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
                <span className="text-[11px] text-[#E5C19B] whitespace-nowrap shrink-0">
                  محاكاة مسح QR:
                </span>
                {tables
                  .filter((t) => t.active)
                  .map((t) => {
                    const isSelected = activeTable?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDemoTable(t.id)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#E5C19B] text-[#2B1B12]'
                            : 'bg-white/10 text-[#FAF6F0] hover:bg-white/20'
                        }`}
                      >
                        طاولة {t.tableNumber}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Store Closed / Paused Banner */}
      {!settings.acceptingOrders && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-xl bg-[#FFF6EB] border border-[#E5B87B] text-xs font-bold text-[#6E4014] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>الكافيه متوقف مؤقتاً عن استقبال الطلبات الجديدة حالياً.</span>
          </div>
        </section>
      )}

      {/* Active Order Banner */}
      {activeTrackingToken && trackedOrder && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-4 rounded-2xl bg-[#2B1B12] text-[#FAF6F0] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs text-[#E5C19B]">
                طلبك رقم {trackedOrder.orderNumber} · طاولة{' '}
                {trackedOrder.tableNumber}
              </p>
              <p className="text-sm font-bold">
                {STATUS_LABEL_AR[trackedOrder.status] || trackedOrder.status} ·{' '}
                {trackedOrder.paymentStatus === 'paid'
                  ? 'تم الدفع'
                  : 'غير مدفوع'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate('tracking', {
                  trackingToken: trackedOrder.trackingToken || trackedOrder.id,
                })
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B87333] text-white text-xs font-bold hover:bg-[#9E6026] transition-colors cursor-pointer whitespace-nowrap"
            >
              متابعة الطلب
            </button>
          </div>
        </section>
      )}

      {/* Mobile-First App Hero (Gracefully scales to desktop split) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-6 md:pt-8 md:pb-10">
        <div className="grid lg:grid-cols-12 gap-5 lg:gap-8 items-stretch">
          <div className="lg:col-span-7 lg:order-2">
            <div className="relative aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:h-full lg:min-h-[340px] rounded-2xl overflow-hidden bg-[#EFE7DC] border border-[#E5DACB]">
              {!heroImgError ? (
                <img
                  src={HERO_IMAGE}
                  alt="بار القهوة المختصة في كافيه نايس مارت السويس"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#6A5243]">
                  <Coffee className="w-12 h-12" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-4 right-4 left-4 text-white flex items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] sm:text-xs text-white/85">
                    تشكيلة نايس مارت اليومية
                  </p>
                  <p className="text-sm sm:text-lg font-bold">
                    تحميص طازج وحلويات مخبوزة صباحاً
                  </p>
                </div>
                <span className="text-[11px] font-mono text-white/90 whitespace-nowrap shrink-0">
                  SUEZ · EGYPT
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 lg:order-1 flex flex-col justify-center space-y-4 sm:space-y-5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C5A32]">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>{settings.branchLocationAr}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[2.5rem] font-extrabold text-[#2B1B12] leading-[1.3] text-balance">
              أهلاً بكم في نايس مارت — قهوة مختصة تُحضّر على ذوقك
            </h1>

            <p className="text-sm sm:text-base text-[#5C4538] leading-relaxed">
              من قلب السويس، استمتع بحبوب الإسبريسو المحمصة طازجاً والعصائر
              والحلويات — اطلب مباشرة من طاولتك وتابع التحضير لحظة بلحظة.
            </p>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onExploreMenu}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-bold hover:bg-[#4A2E1B] transition-colors whitespace-nowrap cursor-pointer"
              >
                تصفح القائمة
              </button>
              <button
                type="button"
                onClick={onOpenCart}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-white border border-[#E5DACB] text-[#2B1B12] text-sm font-bold hover:border-[#B87333] transition-colors whitespace-nowrap cursor-pointer"
              >
                السلة ({cartCount})
                {cartCount > 0 ? ` · ${formatEGP(cartTotals.total)}` : ''}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Empty Catalog Prompt (when Firestore not yet seeded by admin) */}
      {!loadingCatalog && products.length === 0 && (
        <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <div className="bg-white border border-[#E5DACB] rounded-2xl p-6 sm:p-8 text-center space-y-4">
            <Coffee className="w-10 h-10 mx-auto text-[#B87333]" />
            <h2 className="text-lg sm:text-xl font-bold text-[#2B1B12]">
              القائمة بانتظار التفعيل من إدارة الكافيه
            </h2>
            <p className="text-sm text-[#5C4538] leading-relaxed">
              لم يتم تفعيل أصناف القائمة والطاولات في قاعدة البيانات بعد. يمكن
              لمدير الكافيه تهيئة البيانات الحية أو تشغيل الوضع التجريبي لاختبار
              النظام بالكامل فوراً.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  enableDemoMode({ tableId: selectedTableId || 'TABLE_05' })
                }
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#B87333] text-white text-sm font-bold hover:bg-[#9E6026] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" />
                <span>تشغيل الوضع التجريبي للاختبار</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-bold hover:bg-[#4A2E1B] transition-colors cursor-pointer"
              >
                فتح لوحة الإدارة
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Featured & Special Offers */}
      {featuredProducts.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          <div className="flex items-baseline justify-between gap-3 border-b border-[#E5DACB] pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B87333]" />
              <h2 className="text-lg sm:text-xl font-extrabold text-[#2B1B12]">
                اختيارات الباريستا
              </h2>
            </div>
            <span className="text-xs text-[#6A5243]">الأكثر طلباً</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={() => setActiveProduct(product)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Full Menu Section */}
      {products.length > 0 && (
        <section
          id="menu-section"
          className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5 scroll-mt-16"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#2B1B12]">
              القائمة الكاملة
            </h2>

            {/* Search */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#8E6F5E] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="ابحث في القائمة"
                placeholder="ابحث عن مشروب أو حلوى..."
                className="w-full min-h-[44px] pr-10 pl-4 py-2.5 rounded-xl bg-white border border-[#E5DACB] text-sm text-[#1E130D] placeholder:text-[#9A8577] focus:outline-none focus:border-[#B87333]"
              />
            </div>
          </div>

          {/* Horizontal Scrolling Category Navigation */}
          <div
            role="tablist"
            aria-label="تصنيفات القائمة"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === 'all'}
              onClick={() => setSelectedCategoryId('all')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-[#2B1B12] text-[#FAF6F0]'
                  : 'bg-white border border-[#E5DACB] text-[#5C4538] hover:border-[#B87333]'
              }`}
            >
              الكل
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#2B1B12] text-[#FAF6F0]'
                    : 'bg-white border border-[#E5DACB] text-[#5C4538] hover:border-[#B87333]'
                }`}
              >
                {cat.nameAr}
              </button>
            ))}
          </div>

          {/* Single-column mobile, responsive grid on tablet/desktop */}
          {visibleProducts.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-[#E5DACB]">
              <p className="text-sm text-[#6A5243]">
                لا توجد منتجات مطابقة لبحثك في هذا التصنيف.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onSelect={() => setActiveProduct(product)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Quiet Footer */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-6 border-t border-[#E5DACB] text-xs text-[#6A5243] flex flex-wrap items-center justify-between gap-4">
        <span>NICE MART Café · السويس، مصر</span>
        <div className="flex flex-wrap items-center gap-4">
          {!demoMode && (
            <button
              type="button"
              onClick={() =>
                enableDemoMode({ tableId: selectedTableId || 'TABLE_05' })
              }
              className="min-h-[40px] px-2 text-[#8C5A32] font-bold hover:text-[#2B1B12] inline-flex items-center gap-1 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>تفعيل الوضع التجريبي</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('staff')}
            className="min-h-[40px] px-2 hover:text-[#2B1B12] cursor-pointer"
          >
            شاشة الكاشير
          </button>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="min-h-[40px] px-2 hover:text-[#2B1B12] cursor-pointer"
          >
            لوحة الإدارة
          </button>
        </div>
      </footer>

      {/* Customization Bottom Sheet */}
      {activeProduct && (
        <ProductModal
          product={activeProduct}
          onClose={() => setActiveProduct(null)}
          onAdd={addToCart}
        />
      )}
    </main>
  );
}

function ProductCard({
  product,
  onSelect,
}: {
  product: Product;
  onSelect: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);

  return (
    <article className="bg-white border border-[#E5DACB] rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5">
      <div className="relative aspect-[16/10] sm:aspect-[4/3] bg-[#EFE7DC]">
        {!imgErr && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.nameAr}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#6A5243]">
            <Coffee className="w-9 h-9 mb-1" />
            <span className="text-xs font-medium">{product.nameAr}</span>
          </div>
        )}
        {!product.available && (
          <div className="absolute inset-0 bg-[#1E130D]/60 flex items-center justify-center">
            <span className="text-sm font-bold text-white">غير متاح حالياً</span>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-1">
          {(product.specialOfferLabel || product.nameEn) && (
            <p className="text-xs text-[#8C5A32] font-medium">
              {[product.specialOfferLabel, product.nameEn]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          <h3 className="text-base sm:text-lg font-bold text-[#2B1B12]">
            {product.nameAr}
          </h3>
          <p className="text-xs sm:text-sm text-[#6A5243] leading-relaxed line-clamp-2">
            {product.descriptionAr}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F3ECE1]">
          <span className="text-base sm:text-lg font-extrabold tabular-nums font-mono text-[#2B1B12] whitespace-nowrap">
            {formatEGP(product.price)}
          </span>
          <button
            type="button"
            disabled={!product.available}
            onClick={onSelect}
            aria-label={`أضف ${product.nameAr} إلى السلة`}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-xs sm:text-sm font-bold hover:bg-[#4A2E1B] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>اختيار وإضافة</span>
          </button>
        </div>
      </div>
    </article>
  );
}
