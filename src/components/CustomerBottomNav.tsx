import { ClipboardList, Coffee, Home, ShoppingBag } from 'lucide-react';
import { useCafe } from '../context/CafeContext';

interface CustomerBottomNavProps {
  activeSection: 'home' | 'menu';
  onSelectHome: () => void;
  onSelectMenu: () => void;
  onOpenCart: () => void;
}

export function CustomerBottomNav({
  activeSection,
  onSelectHome,
  onSelectMenu,
  onOpenCart,
}: CustomerBottomNavProps) {
  const { route, navigate, cartCount, activeTrackingToken } = useCafe();

  const isHomeActive = route === 'customer' && activeSection === 'home';
  const isMenuActive = route === 'customer' && activeSection === 'menu';
  const isOrdersActive = route === 'tracking';

  const itemClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] text-[11px] font-bold transition-colors cursor-pointer ${
      active ? 'text-[#2B1B12]' : 'text-[#7A6254] hover:text-[#2B1B12]'
    }`;

  return (
    <nav
      aria-label="التنقل السفلي للعميل"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#FAF6F0]/95 backdrop-blur-md border-t border-[#E5DACB] grid grid-cols-4 no-print"
    >
      <button
        type="button"
        onClick={onSelectHome}
        className={itemClass(isHomeActive)}
      >
        {isHomeActive && (
          <span className="absolute top-0 inset-x-5 h-0.5 bg-[#B87333] rounded-b-full" />
        )}
        <Home className="w-5 h-5" />
        <span>الرئيسية</span>
      </button>

      <button
        type="button"
        onClick={onSelectMenu}
        className={itemClass(isMenuActive)}
      >
        {isMenuActive && (
          <span className="absolute top-0 inset-x-5 h-0.5 bg-[#B87333] rounded-b-full" />
        )}
        <Coffee className="w-5 h-5" />
        <span>القائمة</span>
      </button>

      <button
        type="button"
        onClick={() => navigate('tracking')}
        className={itemClass(isOrdersActive)}
      >
        {isOrdersActive && (
          <span className="absolute top-0 inset-x-5 h-0.5 bg-[#B87333] rounded-b-full" />
        )}
        <div className="relative">
          <ClipboardList className="w-5 h-5" />
          {activeTrackingToken && !isOrdersActive && (
            <span className="absolute -top-1 -left-1.5 w-2 h-2 rounded-full bg-[#B87333]" />
          )}
        </div>
        <span>طلباتي</span>
      </button>

      <button
        type="button"
        onClick={onOpenCart}
        aria-label={`السلة (${cartCount} عناصر)`}
        className={itemClass(false)}
      >
        <div className="relative">
          <ShoppingBag className="w-5 h-5" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -left-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B87333] text-white text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center">
              {cartCount}
            </span>
          )}
        </div>
        <span>السلة</span>
      </button>
    </nav>
  );
}
