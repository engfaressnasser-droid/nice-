import { useState } from 'react';
import { Coffee, Minus, Plus, X } from 'lucide-react';
import type { Product, ProductExtra, ProductSize } from '../types/cafe';
import { calculateUnitPrice, formatEGP } from '../utils/pricing';

interface ProductModalProps {
  product: Product;
  onClose: () => void;
  onAdd: (
    product: Product,
    quantity: number,
    size?: ProductSize,
    extras?: ProductExtra[],
    notes?: string
  ) => void;
}

export function ProductModal({ product, onClose, onAdd }: ProductModalProps) {
  const [selectedSize, setSelectedSize] = useState<ProductSize | undefined>(
    product.sizes.length > 0 ? product.sizes[0] : undefined
  );
  const [selectedExtras, setSelectedExtras] = useState<ProductExtra[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [imgError, setImgError] = useState(false);

  const unitPrice = calculateUnitPrice(product, selectedSize, selectedExtras);
  const lineTotal = Math.round(unitPrice * quantity * 100) / 100;

  const toggleExtra = (extra: ProductExtra) => {
    setSelectedExtras((prev) =>
      prev.some((e) => e.id === extra.id)
        ? prev.filter((e) => e.id !== extra.id)
        : [...prev, extra]
    );
  };

  const handleConfirm = () => {
    onAdd(product, quantity, selectedSize, selectedExtras, notes);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E130D]/60 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="bg-[#FAF6F0] w-full sm:max-w-lg sm:rounded-2xl rounded-t-3xl border border-[#E5DACB] overflow-hidden max-h-[92vh] flex flex-col animate-soft-in">
        {/* Mobile bottom-sheet drag handle */}
        <div className="sm:hidden bg-[#FAF6F0] pt-2.5 pb-1.5 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-[#D9CBB9]" />
        </div>

        {/* Product Image */}
        <div className="relative h-48 sm:h-56 bg-[#EFE7DC] shrink-0">
          {!imgError && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.nameAr}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#6A5243]">
              <Coffee className="w-10 h-10 mb-2" />
              <span className="text-sm font-medium">{product.nameAr}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المنتج"
            className="absolute top-3 left-3 w-11 h-11 rounded-full bg-white/95 text-[#2B1B12] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3 right-4 left-4 text-white">
            <h2 id="product-modal-title" className="text-lg sm:text-xl font-bold">
              {product.nameAr}
            </h2>
            {product.nameEn && (
              <p className="text-xs text-white/85 font-mono">{product.nameEn}</p>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
          <p className="text-sm text-[#5C4538] leading-relaxed">
            {product.descriptionAr}
          </p>

          {/* Sizes */}
          {product.sizes.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#2B1B12]">اختر الحجم</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {product.sizes.map((size) => {
                  const active = selectedSize?.id === size.id;
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-h-[48px] p-3 rounded-xl border text-right transition-colors cursor-pointer flex items-center justify-between ${
                        active
                          ? 'bg-[#2B1B12] text-[#FAF6F0] border-[#2B1B12]'
                          : 'bg-white text-[#2B1B12] border-[#E5DACB] hover:border-[#B87333]'
                      }`}
                    >
                      <span className="text-sm font-semibold">{size.nameAr}</span>
                      <span className="text-xs tabular-nums opacity-85">
                        {size.priceDelta > 0
                          ? `+${formatEGP(size.priceDelta)}`
                          : 'أساسي'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Extras */}
          {product.extras.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#2B1B12]">
                إضافات وتخصيص (اختياري)
              </h3>
              <div className="space-y-2">
                {product.extras.map((extra) => {
                  const checked = selectedExtras.some((e) => e.id === extra.id);
                  return (
                    <label
                      key={extra.id}
                      className={`min-h-[48px] flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#F3ECE1] border-[#B87333]'
                          : 'bg-white border-[#E5DACB] hover:border-[#D5C3AE]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExtra(extra)}
                          className="w-5 h-5 accent-[#2B1B12]"
                        />
                        <span className="text-sm font-medium text-[#2B1B12]">
                          {extra.nameAr}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[#6A5243]">
                        +{formatEGP(extra.price)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <label
              htmlFor="item-notes"
              className="block text-sm font-bold text-[#2B1B12]"
            >
              ملاحظات خاصة بالمشروب
            </label>
            <input
              id="item-notes"
              type="text"
              maxLength={160}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: سكر خفيف، بدون ثلج، حليب ساخن جداً..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E5DACB] text-sm text-[#1E130D] placeholder:text-[#9A8577] focus:outline-none focus:border-[#B87333]"
            />
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="p-4 bg-white border-t border-[#E5DACB] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 bg-[#F3ECE1] rounded-xl p-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="تقليل الكمية"
              className="w-11 h-11 rounded-lg flex items-center justify-center text-[#2B1B12] hover:bg-white transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-7 text-center font-bold tabular-nums text-sm text-[#2B1B12]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              aria-label="زيادة الكمية"
              className="w-11 h-11 rounded-lg flex items-center justify-center text-[#2B1B12] hover:bg-white transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 min-h-[48px] py-3 px-4 rounded-xl bg-[#2B1B12] text-[#FAF6F0] font-bold text-sm hover:bg-[#4A2E1B] active:scale-[0.98] transition-all flex items-center justify-between cursor-pointer"
          >
            <span>أضف إلى السلة</span>
            <span className="tabular-nums font-mono">{formatEGP(lineTotal)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
