import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BarChart3,
  Coffee,
  Database,
  Download,
  Edit3,
  FlaskConical,
  LogIn,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import { IMAGE_MAP } from '../data/demoData';
import type {
  CafeTable,
  Category,
  Order,
  Product,
  ProductExtra,
  ProductSize,
  StaffUser,
} from '../types/cafe';
import {
  buildTableQrUrl,
  computeSalesAnalytics,
  formatEGP,
  formatTableIdFromNumber,
  toMillis,
} from '../utils/pricing';

type AdminTab = 'menu' | 'tables' | 'orders' | 'analytics' | 'settings';

const PRESET_IMAGES = [
  { label: 'قهوة ساخنة / لاتيه', url: IMAGE_MAP.hotCoffee },
  { label: 'قهوة مثلجة / آيس لاتيه', url: IMAGE_MAP.icedCoffee },
  { label: 'عصائر طازجة', url: IMAGE_MAP.freshJuice },
  { label: 'ميلك شيك', url: IMAGE_MAP.milkshake },
  { label: 'حلويات ومخبوزات', url: IMAGE_MAP.dessert },
];

const ORDER_STATUS_AR: Record<string, string> = {
  pending: 'طلب جديد',
  accepted: 'تم القبول',
  preparing: 'قيد التحضير',
  ready: 'جاهز للتقديم',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

async function generateBrandedQrPng(
  table: CafeTable,
  qrUrl: string
): Promise<string> {
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrUrl, {
    width: 440,
    margin: 2,
    color: { dark: '#2B1B12', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrCanvas.toDataURL('image/png');

  // Warm cream background
  ctx.fillStyle = '#FAF6F0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Espresso outer border
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  // Top espresso header band
  ctx.fillStyle = '#2B1B12';
  ctx.fillRect(24, 24, canvas.width - 48, 130);

  ctx.fillStyle = '#FAF6F0';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Cairo, system-ui, sans-serif';
  ctx.fillText('NICE MART', canvas.width / 2, 86);

  ctx.fillStyle = '#E5C19B';
  ctx.font = '600 20px Cairo, system-ui, sans-serif';
  ctx.fillText('SPECIALTY CAFÉ · SUEZ, EGYPT', canvas.width / 2, 126);

  // White card behind QR
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(90, 190, 460, 460);
  ctx.strokeStyle = '#E5DACB';
  ctx.lineWidth = 3;
  ctx.strokeRect(90, 190, 460, 460);

  ctx.drawImage(qrCanvas, 100, 200, 440, 440);

  // Table Number & Arabic prompt
  ctx.fillStyle = '#2B1B12';
  ctx.font = 'bold 44px Cairo, system-ui, sans-serif';
  ctx.fillText(`طاولة رقم ${table.tableNumber}`, canvas.width / 2, 712);

  ctx.fillStyle = '#8C5A32';
  ctx.font = 'bold 22px Cairo, system-ui, sans-serif';
  ctx.fillText(
    `${table.zoneAr || 'الصالة الرئيسية'} · ${table.id}`,
    canvas.width / 2,
    752
  );

  ctx.fillStyle = '#5C4538';
  ctx.font = '600 20px Cairo, system-ui, sans-serif';
  ctx.fillText(
    'امسح الكود بكاميرا الهاتف لتصفح القائمة والطلب',
    canvas.width / 2,
    792
  );

  return canvas.toDataURL('image/png');
}

export function AdminDashboard() {
  const {
    authReady,
    user,
    userRole,
    authError,
    clearAuthError,
    qrBaseUrl,
    signInWithGoogle,
    signOutUser,
    categories,
    products,
    tables,
    settings,
    staffOrders,
    staffList,
    saveProduct,
    deleteProduct,
    saveCategory,
    saveTable,
    deleteTable,
    saveSettings,
    saveStaffUser,
    removeStaffUser,
    seedFirestoreCatalog,
    demoMode,
    enableDemoMode,
    disableDemoMode,
    resetDemoData,
  } = useCafe();

  const [tab, setTab] = useState<AdminTab>('tables');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const canAccessAdmin = authReady && userRole === 'admin';

  if (!authReady) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-[#6A5243]">
        جاري التحقق من صلاحيات الإدارة...
      </main>
    );
  }

  if (!canAccessAdmin) {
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
      <main className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-[#E5DACB] rounded-2xl p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F3ECE1] flex items-center justify-center text-[#2B1B12]">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[#2B1B12]">
            لوحة إدارة نايس مارت — للمديرين فقط
          </h1>
          {!user ? (
            <>
              <p className="text-sm text-[#5C4538]">
                سجّل الدخول بحساب المدير للتحكم في القائمة، الأسعار، الطاولات،
                رموز QR القابلة للطباعة، وتحليلات المبيعات.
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
                    فتح صفحة الإدارة في نافذة جديدة لتسجيل الدخول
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
                الحساب ({user.email}) لا يملك صلاحية المدير.
              </p>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="px-4 py-2.5 rounded-xl bg-[#2B1B12] text-white text-xs font-bold cursor-pointer"
              >
                تسجيل الخروج
              </button>
            </>
          )}
          <div className="pt-2 border-t border-[#F3ECE1]">
            <button
              type="button"
              onClick={() => enableDemoMode()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#B87333] text-white text-xs sm:text-sm font-bold hover:bg-[#9E6026] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4" />
              <span>تشغيل الوضع التجريبي (دخول مدير للاختبار)</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const notify = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E5DACB] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#2B1B12]">
              لوحة تحكم الإدارة — NICE MART
            </h1>
            {demoMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#B87333] text-white text-xs font-bold">
                <FlaskConical className="w-3.5 h-3.5" />
                <span>وضع تجريبي</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#6A5243] mt-1">
            {demoMode
              ? 'وضع تجريبي محلي للاختبار — جميع التعديلات تُحفظ محلياً ولا تؤثر على قاعدة البيانات الحية'
              : `متصل بقاعدة بيانات Cloud Firestore · ${user?.email || ''}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {demoMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  notify('تمت إعادة ضبط بيانات الوضع التجريبي.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3ECE1] text-[#2B1B12] text-xs font-bold hover:bg-[#E5DACB] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة ضبط التجربة</span>
              </button>
              <button
                type="button"
                onClick={() => disableDemoMode()}
                className="px-4 py-2 rounded-xl border border-red-200 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                إنهاء الوضع التجريبي
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={async () => {
                  const res = await seedFirestoreCatalog(false);
                  notify(res.message);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B87333] text-white text-xs font-bold hover:bg-[#9E6026] cursor-pointer"
              >
                <Database className="w-4 h-4" />
                <span>تهيئة البيانات الافتراضية</span>
              </button>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="px-4 py-2 rounded-xl border border-[#E5DACB] text-xs font-bold text-[#2B1B12] hover:bg-[#F3ECE1] cursor-pointer"
              >
                تسجيل الخروج
              </button>
            </>
          )}
        </div>
      </div>

      {feedbackMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-semibold no-print"
        >
          {feedbackMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
        {(
          [
            { id: 'tables', label: 'الطاولات و QR', icon: QrCode },
            { id: 'menu', label: 'إدارة القائمة', icon: Coffee },
            { id: 'orders', label: 'سجل الطلبات', icon: Search },
            { id: 'analytics', label: 'تحليلات المبيعات', icon: BarChart3 },
            { id: 'settings', label: 'الإعدادات والصلاحيات', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#2B1B12] text-[#FAF6F0]'
                  : 'bg-white border border-[#E5DACB] text-[#5C4538] hover:border-[#B87333]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'menu' && (
        <MenuManagerTab
          categories={categories}
          products={products}
          onSaveProduct={async (p) => {
            await saveProduct(p);
            notify(`تم حفظ المنتج "${p.nameAr}" بنجاح.`);
          }}
          onDeleteProduct={async (id) => {
            await deleteProduct(id);
            notify('تم حذف المنتج.');
          }}
          onSaveCategory={async (c) => {
            await saveCategory(c);
            notify(`تم حفظ التصنيف "${c.nameAr}".`);
          }}
        />
      )}

      {tab === 'tables' && (
        <TablesManagerTab
          tables={tables}
          qrBaseUrl={qrBaseUrl}
          onSaveTable={async (t) => {
            await saveTable(t);
            notify(`تم حفظ الطاولة رقم ${t.tableNumber} (${t.id}).`);
          }}
          onDeleteTable={async (id) => {
            await deleteTable(id);
            notify('تم حذف الطاولة.');
          }}
        />
      )}

      {tab === 'orders' && <OrdersHistoryTab orders={staffOrders} tables={tables} />}

      {tab === 'analytics' && <AnalyticsTab orders={staffOrders} />}

      {tab === 'settings' && (
        <SettingsAndStaffTab
          settings={settings}
          staffList={staffList}
          onSaveSettings={async (s) => {
            await saveSettings(s);
            notify('تم تحديث إعدادات الكافيه.');
          }}
          onSaveStaff={async (st) => {
            await saveStaffUser(st);
            notify(`تم حفظ صلاحية ${st.email}.`);
          }}
          onRemoveStaff={async (email) => {
            await removeStaffUser(email);
            notify(`تمت إزالة ${email}.`);
          }}
        />
      )}
    </main>
  );
}

/* ==================== 1. MENU MANAGEMENT ==================== */
function MenuManagerTab({
  categories,
  products,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
}: {
  categories: Category[];
  products: Product[];
  onSaveProduct: (p: Product) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onSaveCategory: (c: Category) => Promise<void>;
}) {
  const [editing, setEditing] = useState<Product | null>(null);
  const [newCatNameAr, setNewCatNameAr] = useState('');
  const [newCatNameEn, setNewCatNameEn] = useState('');

  const openNewProduct = () => {
    setEditing({
      id: `prod-${Date.now()}`,
      categoryId: categories[0]?.id || 'hot-coffee',
      nameAr: '',
      nameEn: '',
      descriptionAr: '',
      price: 75,
      imageUrl: IMAGE_MAP.hotCoffee,
      available: true,
      featured: false,
      specialOfferLabel: '',
      sizes: [
        { id: 'regular', nameAr: 'وسط', nameEn: 'Regular', priceDelta: 0 },
        { id: 'large', nameAr: 'كبير', nameEn: 'Large', priceDelta: 20 },
      ],
      extras: [],
      archived: false,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-extrabold text-[#2B1B12]">
          المنتجات ({products.length})
        </h2>
        <button
          type="button"
          onClick={openNewProduct}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة منتج جديد</span>
        </button>
      </div>

      {editing && (
        <ProductEditorForm
          initial={editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSubmit={async (saved) => {
            await onSaveProduct(saved);
            setEditing(null);
          }}
        />
      )}

      <div className="bg-white border border-[#E5DACB] rounded-2xl overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead className="bg-[#FAF6F0] border-b border-[#E5DACB] text-xs text-[#6A5243]">
            <tr>
              <th className="py-3 px-4">المنتج</th>
              <th className="py-3 px-4">التصنيف</th>
              <th className="py-3 px-4">السعر</th>
              <th className="py-3 px-4">التوفر</th>
              <th className="py-3 px-4">مميز</th>
              <th className="py-3 px-4">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECE1]">
            {products.map((p) => {
              const cat = categories.find((c) => c.id === p.categoryId);
              return (
                <tr key={p.id} className="hover:bg-[#FAF6F0]/60">
                  <td className="py-3 px-4 font-bold text-[#2B1B12]">
                    {p.nameAr}
                    {p.archived && (
                      <span className="text-xs font-normal text-red-700 mr-2">
                        (مؤرشف)
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#6A5243]">
                    {cat?.nameAr || p.categoryId}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums font-bold">
                    {formatEGP(p.price)}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveProduct({ ...p, available: !p.available })
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        p.available
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {p.available ? 'متاح' : 'غير متاح'}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveProduct({ ...p, featured: !p.featured })
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        p.featured
                          ? 'bg-[#F3ECE1] text-[#8C5A32] border border-[#B87333]'
                          : 'bg-white text-[#6A5243] border border-[#E5DACB]'
                      }`}
                    >
                      {p.featured ? 'مميز' : 'عادي'}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        aria-label={`تعديل ${p.nameAr}`}
                        className="p-1.5 rounded-lg border border-[#E5DACB] hover:bg-[#F3ECE1] text-[#2B1B12] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveProduct({ ...p, archived: !p.archived })
                        }
                        className="px-2 py-1 rounded-lg border border-[#E5DACB] text-xs text-[#6A5243] hover:text-[#2B1B12] cursor-pointer"
                      >
                        {p.archived ? 'استعادة' : 'أرشفة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(p.id)}
                        aria-label={`حذف ${p.nameAr}`}
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Category Quick Manager */}
      <div className="bg-white border border-[#E5DACB] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#2B1B12]">إدارة التصنيفات</h3>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSaveCategory({ ...cat, active: !cat.active })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                cat.active
                  ? 'bg-[#FAF6F0] border-[#B87333] text-[#2B1B12]'
                  : 'bg-gray-100 border-gray-300 text-gray-500 line-through'
              }`}
            >
              {cat.nameAr}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <input
            type="text"
            value={newCatNameAr}
            onChange={(e) => setNewCatNameAr(e.target.value)}
            placeholder="اسم التصنيف بالعربية"
            className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs"
          />
          <input
            type="text"
            value={newCatNameEn}
            onChange={(e) => setNewCatNameEn(e.target.value)}
            placeholder="Category Name (EN)"
            className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!newCatNameAr.trim()) return;
              const slug =
                (newCatNameEn || newCatNameAr)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-|-$/g, '') || `cat-${Date.now()}`;
              onSaveCategory({
                id: slug,
                nameAr: newCatNameAr.trim(),
                nameEn: newCatNameEn.trim() || newCatNameAr.trim(),
                slug,
                sortOrder: categories.length + 1,
                active: true,
              });
              setNewCatNameAr('');
              setNewCatNameEn('');
            }}
            className="px-4 py-2 rounded-xl bg-[#2B1B12] text-white text-xs font-bold cursor-pointer"
          >
            إضافة تصنيف
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductEditorForm({
  initial,
  categories,
  onCancel,
  onSubmit,
}: {
  initial: Product;
  categories: Category[];
  onCancel: () => void;
  onSubmit: (p: Product) => Promise<void>;
}) {
  const [form, setForm] = useState<Product>(initial);
  const [sizeName, setSizeName] = useState('');
  const [sizeDelta, setSizeDelta] = useState('0');
  const [extraName, setExtraName] = useState('');
  const [extraPrice, setExtraPrice] = useState('20');

  const addSize = () => {
    if (!sizeName.trim()) return;
    const next: ProductSize = {
      id: `sz-${Date.now()}`,
      nameAr: sizeName.trim(),
      nameEn: sizeName.trim(),
      priceDelta: Number(sizeDelta) || 0,
    };
    setForm((prev) => ({ ...prev, sizes: [...prev.sizes, next] }));
    setSizeName('');
    setSizeDelta('0');
  };

  const addExtra = () => {
    if (!extraName.trim()) return;
    const next: ProductExtra = {
      id: `ex-${Date.now()}`,
      nameAr: extraName.trim(),
      nameEn: extraName.trim(),
      price: Math.max(0, Number(extraPrice) || 0),
    };
    setForm((prev) => ({ ...prev, extras: [...prev.extras, next] }));
    setExtraName('');
    setExtraPrice('20');
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!form.nameAr.trim()) return;
        onSubmit(form);
      }}
      className="bg-white border border-[#B87333] rounded-2xl p-6 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold text-[#2B1B12]">
          {initial.nameAr ? `تعديل: ${initial.nameAr}` : 'إضافة منتج جديد'}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-bold text-[#6A5243] cursor-pointer"
        >
          إغلاق
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-bold mb-1">الاسم بالعربية *</label>
          <input
            required
            type="text"
            value={form.nameAr}
            onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">الاسم بالإنجليزية</label>
          <input
            type="text"
            value={form.nameEn}
            onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">التصنيف</label>
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">السعر (ج.م)</label>
          <input
            type="number"
            min={0}
            step="0.5"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">صورة جاهزة أو رابط</label>
          <select
            value={
              PRESET_IMAGES.some((p) => p.url === form.imageUrl)
                ? form.imageUrl
                : 'custom'
            }
            onChange={(e) => {
              if (e.target.value !== 'custom') {
                setForm({ ...form, imageUrl: e.target.value });
              }
            }}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm bg-white"
          >
            {PRESET_IMAGES.map((img) => (
              <option key={img.url} value={img.url}>
                {img.label}
              </option>
            ))}
            <option value="custom">رابط صورة مخصص</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">رابط الصورة (اختياري)</label>
          <input
            type="text"
            maxLength={500}
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-xs font-mono"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold mb-1">الوصف</label>
        <input
          type="text"
          maxLength={400}
          value={form.descriptionAr}
          onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })}
          className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
        />
      </div>

      {/* Sizes & Extras */}
      <div className="grid md:grid-cols-2 gap-5 pt-2 border-t border-[#F3ECE1]">
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[#2B1B12]">الأحجام</h4>
          <div className="flex flex-wrap gap-2">
            {form.sizes.map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF6F0] border border-[#E5DACB] text-xs"
              >
                <span>
                  {s.nameAr} (+{s.priceDelta})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      sizes: form.sizes.filter((x) => x.id !== s.id),
                    })
                  }
                  className="text-red-700 font-bold cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="الحجم (مثال: كبير)"
              value={sizeName}
              onChange={(e) => setSizeName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5DACB] text-xs"
            />
            <input
              type="number"
              placeholder="+ السعر"
              value={sizeDelta}
              onChange={(e) => setSizeDelta(e.target.value)}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E5DACB] text-xs"
            />
            <button
              type="button"
              onClick={addSize}
              className="px-3 py-1.5 rounded-lg bg-[#F3ECE1] text-xs font-bold cursor-pointer"
            >
              إضافة
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[#2B1B12]">الإضافات</h4>
          <div className="flex flex-wrap gap-2">
            {form.extras.map((ex) => (
              <span
                key={ex.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF6F0] border border-[#E5DACB] text-xs"
              >
                <span>
                  {ex.nameAr} (+{ex.price})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      extras: form.extras.filter((x) => x.id !== ex.id),
                    })
                  }
                  className="text-red-700 font-bold cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="الإضافة (مثال: شوت إضافي)"
              value={extraName}
              onChange={(e) => setExtraName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5DACB] text-xs"
            />
            <input
              type="number"
              placeholder="السعر"
              value={extraPrice}
              onChange={(e) => setExtraPrice(e.target.value)}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E5DACB] text-xs"
            />
            <button
              type="button"
              onClick={addExtra}
              className="px-3 py-1.5 rounded-lg bg-[#F3ECE1] text-xs font-bold cursor-pointer"
            >
              إضافة
            </button>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-[#E5DACB] text-xs font-bold cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
        >
          حفظ المنتج
        </button>
      </div>
    </form>
  );
}

/* ==================== 2. TABLE & QR MANAGEMENT ==================== */
function TablesManagerTab({
  tables,
  qrBaseUrl,
  onSaveTable,
  onDeleteTable,
}: {
  tables: CafeTable[];
  qrBaseUrl: string;
  onSaveTable: (t: CafeTable) => Promise<void>;
  onDeleteTable: (id: string) => Promise<void>;
}) {
  const [tableNumber, setTableNumber] = useState(
    Math.max(1, ...tables.map((t) => t.tableNumber), 0) + 1
  );
  const [zoneAr, setZoneAr] = useState('الصالة الرئيسية');
  const [seats, setSeats] = useState(4);
  const [editingTable, setEditingTable] = useState<CafeTable | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      tables.map(async (t) => {
        const url = buildTableQrUrl(qrBaseUrl, t.id);
        const dataUrl = await QRCode.toDataURL(url, {
          width: 320,
          margin: 2,
          color: { dark: '#2B1B12', light: '#FFFFFF' },
        });
        return [t.id, dataUrl] as const;
      })
    ).then((entries) => {
      if (active) setQrMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [tables, qrBaseUrl]);

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1, Math.floor(tableNumber));
    const tableId = formatTableIdFromNumber(num);
    await onSaveTable({
      id: tableId,
      tableNumber: num,
      labelAr: `طاولة ${num} — ${zoneAr.trim() || 'الصالة الرئيسية'}`,
      seats: Math.max(1, seats),
      zoneAr: zoneAr.trim() || 'الصالة الرئيسية',
      active: true,
    });
    setTableNumber(num + 1);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    await onSaveTable({
      ...editingTable,
      tableNumber: Math.max(1, Math.floor(editingTable.tableNumber)),
      seats: Math.max(1, Math.floor(editingTable.seats)),
      zoneAr: editingTable.zoneAr.trim() || 'الصالة الرئيسية',
      labelAr:
        editingTable.labelAr.trim() ||
        `طاولة ${editingTable.tableNumber} — ${editingTable.zoneAr}`,
    });
    setEditingTable(null);
  };

  const handleDownloadBrandedQr = async (table: CafeTable) => {
    const url = buildTableQrUrl(qrBaseUrl, table.id);
    const pngDataUrl = await generateBrandedQrPng(table, url);
    const a = document.createElement('a');
    a.href = pngDataUrl;
    a.download = `nice-mart-${table.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAddTable}
        className="bg-white border border-[#E5DACB] rounded-2xl p-5 flex flex-wrap items-end gap-4 no-print"
      >
        <div>
          <label className="block text-xs font-bold mb-1">رقم الطاولة</label>
          <input
            type="number"
            min={1}
            value={tableNumber}
            onChange={(e) => setTableNumber(Number(e.target.value))}
            className="w-28 px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">المنطقة</label>
          <input
            type="text"
            value={zoneAr}
            onChange={(e) => setZoneAr(e.target.value)}
            className="w-48 px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">عدد المقاعد</label>
          <input
            type="number"
            min={1}
            max={20}
            value={seats}
            onChange={(e) => setSeats(Number(e.target.value))}
            className="w-24 px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
        >
          إنشاء طاولة + QR
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E5DACB] text-xs font-bold text-[#2B1B12] hover:bg-[#F3ECE1] cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>طباعة بطاقات QR بتصميم نايس مارت</span>
        </button>
      </form>

      {/* Edit Table Modal/Panel */}
      {editingTable && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white border-2 border-[#B87333] rounded-2xl p-5 space-y-4 no-print"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#2B1B12]">
              تعديل بيانات الطاولة ({editingTable.id})
            </h3>
            <button
              type="button"
              onClick={() => setEditingTable(null)}
              className="text-xs font-bold text-[#6A5243] cursor-pointer"
            >
              إلغاء
            </button>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">رقم الطاولة</label>
              <input
                type="number"
                min={1}
                value={editingTable.tableNumber}
                onChange={(e) =>
                  setEditingTable({
                    ...editingTable,
                    tableNumber: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الوصف</label>
              <input
                type="text"
                value={editingTable.labelAr}
                onChange={(e) =>
                  setEditingTable({ ...editingTable, labelAr: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المنطقة</label>
              <input
                type="text"
                value={editingTable.zoneAr}
                onChange={(e) =>
                  setEditingTable({ ...editingTable, zoneAr: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المقاعد</label>
              <input
                type="number"
                min={1}
                max={40}
                value={editingTable.seats}
                onChange={(e) =>
                  setEditingTable({
                    ...editingTable,
                    seats: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
            >
              حفظ التعديلات
            </button>
          </div>
        </form>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {tables.map((table) => {
          const qrSrc = qrMap[table.id];
          const tableUrl = buildTableQrUrl(qrBaseUrl, table.id);
          return (
            <div
              key={table.id}
              className="bg-white border-2 border-[#2B1B12]/15 rounded-2xl p-5 flex flex-col items-center text-center space-y-3 print:break-inside-avoid print:border-[#2B1B12]"
            >
              <div className="w-full flex items-center justify-between text-xs no-print">
                <button
                  type="button"
                  onClick={() => onSaveTable({ ...table, active: !table.active })}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    table.active
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-800 border border-red-200'
                  }`}
                >
                  {table.active ? 'نشطة' : 'معطلة'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTable(table)}
                    aria-label={`تعديل طاولة ${table.tableNumber}`}
                    className="p-1.5 rounded-lg border border-[#E5DACB] text-[#2B1B12] hover:bg-[#F3ECE1] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTable(table.id)}
                    aria-label={`حذف طاولة ${table.tableNumber}`}
                    className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Branded Print Header */}
              <div className="w-full rounded-xl bg-[#2B1B12] text-[#FAF6F0] py-2.5 px-4">
                <p className="text-sm font-extrabold tracking-wide">NICE MART</p>
                <p className="text-[10px] text-[#E5C19B]">
                  SPECIALTY CAFÉ · SUEZ, EGYPT
                </p>
              </div>

              <div className="space-y-0.5">
                <h3 className="text-xl font-extrabold text-[#2B1B12]">
                  طاولة رقم {table.tableNumber}
                </h3>
                <p className="text-xs text-[#6A5243]">
                  {table.zoneAr} · {table.seats} مقاعد ·{' '}
                  <span className="font-mono">{table.id}</span>
                </p>
              </div>

              {qrSrc && (
                <img
                  src={qrSrc}
                  alt={`رمز QR لطاولة رقم ${table.tableNumber}`}
                  className="w-44 h-44 rounded-xl border border-[#E5DACB] p-1 bg-white"
                />
              )}

              <p className="text-xs font-semibold text-[#5C4538]">
                امسح الكود للطلب من طاولتك مباشرة
              </p>

              <p className="text-[11px] font-mono text-[#6A5243] break-all dir-ltr no-print">
                {tableUrl}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 no-print">
                <button
                  type="button"
                  onClick={() => handleDownloadBrandedQr(table)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل QR (PNG)</span>
                </button>
                <a
                  href={tableUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B87333] text-white text-xs font-bold hover:bg-[#9E6026] cursor-pointer"
                >
                  <span>اختبار القائمة (طاولة {table.tableNumber})</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==================== 3. ORDERS HISTORY ==================== */
function OrdersHistoryTab({
  orders,
  tables,
}: {
  orders: Order[];
  tables: CafeTable[];
}) {
  const [search, setSearch] = useState('');
  const [tableFilter, setTableFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      .filter((o) => {
        if (tableFilter !== 'all' && o.tableId !== tableFilter) return false;
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (!q) return true;
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          o.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      });
  }, [orders, search, tableFilter, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E5DACB] rounded-2xl p-4 flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث برقم الطلب أو اسم العميل أو المنتج..."
          className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-[#E5DACB] text-sm"
        />
        <select
          value={tableFilter}
          onChange={(e) => setTableFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs font-bold bg-white"
        >
          <option value="all">كل الطاولات</option>
          {tables.map((t) => (
            <option key={t.id} value={t.id}>
              طاولة {t.tableNumber}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs font-bold bg-white"
        >
          <option value="all">كل الحالات</option>
          <option value="pending">طلب جديد</option>
          <option value="accepted">تم القبول</option>
          <option value="preparing">قيد التحضير</option>
          <option value="ready">جاهز للتقديم</option>
          <option value="delivered">تم التسليم</option>
          <option value="cancelled">ملغي</option>
        </select>
      </div>

      <div className="bg-white border border-[#E5DACB] rounded-2xl overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead className="bg-[#FAF6F0] border-b border-[#E5DACB] text-xs text-[#6A5243]">
            <tr>
              <th className="py-3 px-4">رقم الطلب</th>
              <th className="py-3 px-4">الطاولة</th>
              <th className="py-3 px-4">العميل</th>
              <th className="py-3 px-4">العناصر</th>
              <th className="py-3 px-4">الإجمالي</th>
              <th className="py-3 px-4">التحضير</th>
              <th className="py-3 px-4">الدفع</th>
              <th className="py-3 px-4">التفاصيل</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECE1]">
            {filtered.map((o) => (
              <tr key={o.id} className="hover:bg-[#FAF6F0]/50">
                <td className="py-3 px-4 font-mono font-bold text-[#2B1B12]">
                  {o.orderNumber}
                </td>
                <td className="py-3 px-4 tabular-nums">طاولة {o.tableNumber}</td>
                <td className="py-3 px-4 text-xs text-[#5C4538]">
                  {o.customerName || '—'}
                </td>
                <td className="py-3 px-4 tabular-nums text-xs">
                  {o.items.reduce((s, i) => s + i.quantity, 0)} أصناف
                </td>
                <td className="py-3 px-4 font-mono tabular-nums font-bold">
                  {formatEGP(o.total)}
                </td>
                <td className="py-3 px-4 text-xs font-bold">
                  {ORDER_STATUS_AR[o.status] || o.status}
                </td>
                <td className="py-3 px-4 text-xs font-bold">
                  <span
                    className={
                      o.paymentStatus === 'paid'
                        ? 'text-emerald-700'
                        : 'text-[#8C5A32]'
                    }
                  >
                    {o.paymentStatus === 'paid' ? 'تم الدفع' : 'غير مدفوع'}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(o)}
                    className="text-xs font-bold text-[#B87333] underline cursor-pointer"
                  >
                    عرض
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E130D]/60 p-4"
        >
          <div className="bg-white border border-[#E5DACB] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-[#F3ECE1] pb-3">
              <h3 className="font-bold text-[#2B1B12]">
                تفاصيل الطلب {selectedOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-xs font-bold text-[#6A5243] cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {selectedOrder.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {it.quantity}× {it.productName}{' '}
                    {it.selectedSize ? `(${it.selectedSize})` : ''}
                  </span>
                  <span className="font-mono font-bold">
                    {formatEGP(it.unitPrice * it.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#F3ECE1] flex justify-between font-bold text-sm">
              <span>
                الإجمالي ({selectedOrder.paymentStatus === 'paid' ? 'مدفوع' : 'غير مدفوع'})
              </span>
              <span className="font-mono">{formatEGP(selectedOrder.total)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 4. SALES ANALYTICS ==================== */
function AnalyticsTab({ orders }: { orders: Order[] }) {
  const analytics = useMemo(() => computeSalesAnalytics(orders), [orders]);
  const paidRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled' && o.paymentStatus === 'paid')
        .reduce((sum, o) => sum + (Number(o.total) || 0), 0),
    [orders]
  );
  const maxRevenue = Math.max(
    1,
    ...analytics.topProducts.map((p) => p.revenue)
  );

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="مبيعات اليوم" value={formatEGP(analytics.dailySales)} />
        <MetricCard
          label="المحصّل نقدياً (المدفوع)"
          value={formatEGP(paidRevenue)}
          sub={`إجمالي الشهر: ${formatEGP(analytics.monthlySales)}`}
        />
        <MetricCard
          label="إجمالي الطلبات"
          value={String(analytics.totalOrders)}
          sub={`مكتمل: ${analytics.completedOrders} · ملغي: ${analytics.cancelledOrders}`}
        />
        <MetricCard
          label="متوسط قيمة الطلب"
          value={formatEGP(analytics.averageOrderValue)}
        />
      </div>

      <div className="bg-white border border-[#E5DACB] rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-extrabold text-[#2B1B12]">
          المنتجات الأكثر مبيعاً والإيرادات لكل منتج
        </h3>
        {analytics.topProducts.length === 0 ? (
          <p className="text-sm text-[#6A5243]">لا توجد مبيعات مسجلة بعد.</p>
        ) : (
          <div className="space-y-3">
            {analytics.topProducts.map((item) => {
              const pct = Math.round((item.revenue / maxRevenue) * 100);
              return (
                <div key={item.productId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#2B1B12]">
                      {item.productName}
                    </span>
                    <span className="tabular-nums text-[#5C4538]">
                      {item.quantitySold} وحدة ·{' '}
                      <strong className="font-mono text-[#2B1B12]">
                        {formatEGP(item.revenue)}
                      </strong>
                    </span>
                  </div>
                  <div className="h-2 bg-[#F3ECE1] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#B87333] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="bg-white border border-[#E5DACB] rounded-2xl p-5 space-y-1.5">
      <p className="text-xs font-semibold text-[#6A5243]">{label}</p>
      <p className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1B12]">
        {value}
      </p>
      {sub && <p className="text-xs text-[#8C5A32]">{sub}</p>}
    </div>
  );
}

/* ==================== 5. SETTINGS & STAFF ACCESS ==================== */
function SettingsAndStaffTab({
  settings,
  staffList,
  onSaveSettings,
  onSaveStaff,
  onRemoveStaff,
}: {
  settings: ReturnType<typeof useCafe>['settings'];
  staffList: StaffUser[];
  onSaveSettings: (s: ReturnType<typeof useCafe>['settings']) => Promise<void>;
  onSaveStaff: (s: StaffUser) => Promise<void>;
  onRemoveStaff: (email: string) => Promise<void>;
}) {
  const [form, setForm] = useState(settings);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'staff' | 'admin'>('staff');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveSettings(form);
        }}
        className="bg-white border border-[#E5DACB] rounded-2xl p-6 space-y-4"
      >
        <h3 className="text-base font-extrabold text-[#2B1B12]">
          إعدادات التشغيل والطاولات
        </h3>
        <div>
          <label className="block text-xs font-bold mb-1">اسم الكافيه</label>
          <input
            type="text"
            value={form.cafeNameAr}
            onChange={(e) => setForm({ ...form, cafeNameAr: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">العنوان</label>
          <input
            type="text"
            value={form.branchLocationAr}
            onChange={(e) =>
              setForm({ ...form, branchLocationAr: e.target.value })
            }
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">
            رابط التطبيق الأساسي (للـ QR Codes)
          </label>
          <input
            type="text"
            placeholder={typeof window !== 'undefined' ? window.location.origin : ''}
            value={form.appUrl || ''}
            onChange={(e) => setForm({ ...form, appUrl: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#E5DACB] text-xs font-mono"
          />
          <p className="text-[11px] text-[#6A5243] mt-1">
            اتركه فارغاً ليتم استخدام رابط المتصفح الحالي تلقائياً لتجنب مشاكل 404.
          </p>
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">رسوم الخدمة (%)</label>
          <input
            type="number"
            min={0}
            max={30}
            value={form.serviceFeePercent}
            onChange={(e) =>
              setForm({ ...form, serviceFeePercent: Number(e.target.value) })
            }
            className="w-32 px-3 py-2 rounded-xl border border-[#E5DACB] text-sm font-mono"
          />
        </div>

        <label className="flex items-center gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={form.allowManualTableSelection}
            onChange={(e) =>
              setForm({ ...form, allowManualTableSelection: e.target.checked })
            }
            className="w-4 h-4 accent-[#2B1B12]"
          />
          <span className="text-sm font-semibold text-[#2B1B12]">
            السماح باختيار الطاولة يدوياً من موقع العميل
          </span>
        </label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.acceptingOrders}
            onChange={(e) =>
              setForm({ ...form, acceptingOrders: e.target.checked })
            }
            className="w-4 h-4 accent-[#2B1B12]"
          />
          <span className="text-sm font-semibold text-[#2B1B12]">
            استقبال الطلبات مفعل حالياً
          </span>
        </label>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#2B1B12] text-white text-xs font-bold hover:bg-[#4A2E1B] cursor-pointer"
        >
          حفظ الإعدادات
        </button>
      </form>

      <div className="bg-white border border-[#E5DACB] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#B87333]" />
          <h3 className="text-base font-extrabold text-[#2B1B12]">
            صلاحيات الكاشير والمديرين
          </h3>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.trim()) return;
            onSaveStaff({
              email: email.trim().toLowerCase(),
              displayName: displayName.trim() || email.trim(),
              role,
              active: true,
            });
            setEmail('');
            setDisplayName('');
          }}
          className="grid sm:grid-cols-3 gap-2.5"
        >
          <input
            required
            type="email"
            placeholder="البريد الإلكتروني (Google)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs"
          />
          <input
            type="text"
            placeholder="الاسم"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E5DACB] text-xs"
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'staff' | 'admin')}
              className="flex-1 px-2.5 py-2 rounded-xl border border-[#E5DACB] text-xs bg-white"
            >
              <option value="staff">كاشير / موظف</option>
              <option value="admin">مدير</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#2B1B12] text-white text-xs font-bold cursor-pointer"
            >
              إضافة
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#F3ECE1]">
          {staffList.map((st) => (
            <div
              key={st.email}
              className="py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-[#2B1B12]">{st.displayName}</p>
                <p className="text-[#6A5243] font-mono">{st.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#8C5A32]">
                  {st.role === 'admin' ? 'مدير' : 'كاشير / موظف'}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveStaff(st.email)}
                  className="text-red-700 hover:text-red-900 cursor-pointer"
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
