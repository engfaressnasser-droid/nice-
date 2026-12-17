import { QrCode, ShoppingBag } from 'lucide-react';
import { useCafe } from '../context/CafeContext';

interface TopNavProps {
  activeSection?: 'home' | 'menu';
  onSelectHome?: () => void;
  onSelectMenu?: () => void;
  onOpenCart: () => void;
}

export function TopNav({
  activeSection = 'home',
  onSelectHome,
  onSelectMenu,
  onOpenCart,
}: TopNavProps) {
  const {
    route,
    navigate,
    cartCount,
    activeTable,
    tablesNotInitialized,
    selectedTableId,
    tableValidationError,
  } = useCafe();

  const linkClass = (active: boolean) =>
    `text-sm font-semibold whitespace-nowrap shrink-0 transition-colors pb-1 border-b-2 cursor-pointer ${
      active
        ? 'text-[#2B1B12] border-[#B87333]'
        : 'text-[#6A5243] border-transparent hover:text-[#2B1B12]'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-[#FAF6F0]/95 backdrop-blur-md border-b border-[#E5DACB] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => (onSelectHome ? onSelectHome() : navigate('customer'))}
          className="text-lg md:text-xl font-extrabold tracking-tight text-[#2B1B12] whitespace-nowrap shrink-0 cursor-pointer"
        >
          NICE MART
        </button>

        {/* Zone 2: Desktop single-line navigation links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6"
        >
          <button
            type="button"
            onClick={() =>
              onSelectHome ? onSelectHome() : navigate('customer')
            }
            className={linkClass(
              route === 'customer' && activeSection === 'home'
            )}
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() =>
              onSelectMenu ? onSelectMenu() : navigate('customer')
            }
            className={linkClass(
              route === 'customer' && activeSection === 'menu'
            )}
          >
            القائمة
          </button>
          <button
            type="button"
            onClick={() => navigate('tracking')}
            className={linkClass(route === 'tracking')}
          >
            طلباتي
          </button>
          <button
            type="button"
            onClick={() => navigate('staff')}
            className={linkClass(route === 'staff')}
          >
            شاشة الكاشير
          </button>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className={linkClass(route === 'admin')}
          >
            الإدارة
          </button>
        </nav>

        {/* Zone 3: Mobile shows active Table Number; Desktop shows Table badge + Cart CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          {route !== 'admin' && (
            <div className="md:hidden flex items-center gap-1.5 text-xs font-bold text-[#2B1B12]">
              <QrCode className="w-4 h-4 text-[#B87333] shrink-0" />
              {activeTable ? (
                <span className="whitespace-nowrap tabular-nums px-2 py-0.5 rounded-lg bg-[#2B1B12] text-[#FAF6F0]">
                  طاولة {activeTable.tableNumber}
                </span>
              ) : tablesNotInitialized && selectedTableId ? (
                <span className="text-[#8C5A32] whitespace-nowrap">
                  بانتظار التفعيل
                </span>
              ) : tableValidationError ? (
                <span className="text-red-700 whitespace-nowrap">
                  طاولة غير صالحة
                </span>
              ) : selectedTableId ? (
                <span className="text-[#6A5243] whitespace-nowrap">
                  جاري التحقق...
                </span>
              ) : (
                <span className="text-[#6A5243] whitespace-nowrap">
                  امسح QR
                </span>
              )}
            </div>
          )}

          {route !== 'admin' && activeTable && (
            <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3ECE1] border border-[#E5DACB] text-xs font-extrabold text-[#2B1B12] whitespace-nowrap">
              <QrCode className="w-3.5 h-3.5 text-[#B87333] shrink-0" />
              <span className="tabular-nums">
                طاولة رقم {activeTable.tableNumber}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`سلة الطلبات (${cartCount} عناصر)`}
            className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-semibold hover:bg-[#4A2E1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>السلة</span>
            <span className="tabular-nums font-mono text-xs px-1.5 py-0.5 rounded-md bg-[#B87333] text-white">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
