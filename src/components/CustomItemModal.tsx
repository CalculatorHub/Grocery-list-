import { FormEvent, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CATALOG } from '../data/catalog';
import { GroceryItem, LanguageCode } from '../types/grocery';

export type MeasurementUnit = 'kg' | 'g' | 'litre' | 'ml' | 'pieces' | 'packets';

const UNITS: Array<{ id: MeasurementUnit; en: string; te: string }> = [
  { id: 'kg', en: 'kg', te: 'కిలో (kg)' },
  { id: 'g', en: 'g', te: 'గ్రా. (g)' },
  { id: 'litre', en: 'litre', te: 'లీటర్ (litre)' },
  { id: 'ml', en: 'ml', te: 'మి.లీ (ml)' },
  { id: 'pieces', en: 'pieces', te: 'పీసులు (pieces)' },
  { id: 'packets', en: 'packets', te: 'ప్యాకెట్లు (packets)' },
];

const QUICK_PRESETS = ['250 g', '500 g', '1 kg', '2 kg', '500 ml', '1 litre', '1 packet', '6 pieces'];

function parseQtyString(raw: string): { amount: string; unit: MeasurementUnit } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^([\d.]+)\s*(.+)$/);
  if (!match) {
    return { amount: '1', unit: 'kg' };
  }
  const amount = match[1];
  const unitRaw = match[2].toLowerCase();
  if (unitRaw.includes('kg')) return { amount, unit: 'kg' };
  if (unitRaw.includes('gm') || unitRaw === 'g' || unitRaw.startsWith('gram')) {
    return { amount, unit: 'g' };
  }
  if (unitRaw.includes('litre') || unitRaw === 'l' || unitRaw.includes('liter')) {
    return { amount, unit: 'litre' };
  }
  if (unitRaw.includes('ml')) return { amount, unit: 'ml' };
  if (unitRaw.includes('packet') || unitRaw.includes('box')) return { amount, unit: 'packets' };
  if (unitRaw.includes('piece') || unitRaw.includes('pc')) return { amount, unit: 'pieces' };
  return { amount, unit: 'kg' };
}

function formatQty(amount: string, unit: MeasurementUnit): string {
  const num = Number(amount);
  if (unit === 'pieces' && num === 1) return '1 piece';
  if (unit === 'packets' && num === 1) return '1 packet';
  const normalizedUnit = unit === 'g' ? 'gm' : unit;
  return `${amount} ${normalizedUnit}`;
}

interface CustomItemModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  editingItem?: GroceryItem | null;
  onClose: () => void;
  onSave: (
    te: string,
    en: string,
    qty: string,
    price: number,
    category: string,
    editingId?: string
  ) => boolean;
  onValidationError: (message: string) => void;
}

export function CustomItemModal({
  isOpen,
  lang,
  editingItem,
  onClose,
  onSave,
  onValidationError,
}: CustomItemModalProps) {
  const [te, setTe] = useState('');
  const [en, setEn] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<MeasurementUnit>('kg');
  const [priceInput, setPriceInput] = useState('');
  const [category, setCategory] = useState('Custom');

  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (editingItem) {
        setTe(editingItem.te || '');
        setEn(editingItem.en || '');
        const parsed = parseQtyString(editingItem.qty || '1 kg');
        setAmount(parsed.amount);
        setUnit(parsed.unit);
        setPriceInput(editingItem.price > 0 ? String(editingItem.price) : '');
        setCategory(editingItem.cat || 'Custom');
      } else {
        setTe('');
        setEn('');
        setAmount('1');
        setUnit('kg');
        setPriceInput('');
        setCategory('Custom');
      }
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => {
        firstInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    } else if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen, editingItem]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isEditing = Boolean(editingItem);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const rawTe = te.trim();
    const rawEn = en.trim();
    const finalTe = rawTe || rawEn;
    const finalEn = rawEn || rawTe;

    if (!finalTe && !finalEn) {
      onValidationError(
        lang === 'te'
          ? 'దయచేసి వస్తువు పేరు నమోదు చేయండి.'
          : 'Please enter the item name.'
      );
      firstInputRef.current?.focus();
      return;
    }

    if (finalTe.length > 100 || finalEn.length > 100) {
      onValidationError(
        lang === 'te' ? 'వస్తువు పేరు చాలా పొడవుగా ఉంది.' : 'Item name is too long.'
      );
      return;
    }

    const parsedAmt = Number(amount);
    if (!amount.trim() || !Number.isFinite(parsedAmt) || parsedAmt <= 0 || parsedAmt > 10000) {
      onValidationError(
        lang === 'te'
          ? 'దయచేసి సరైన పరిమాణం నమోదు చేయండి.'
          : 'Please enter a valid quantity amount.'
      );
      amountInputRef.current?.focus();
      return;
    }

    const price = priceInput.trim() === '' ? 0 : Number(priceInput);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) {
      onValidationError(
        lang === 'te' ? 'సరైన ధర నమోదు చేయండి.' : 'Please enter a valid price.'
      );
      return;
    }

    const qtyString = formatQty(String(parsedAmt), unit);
    const saved = onSave(finalTe, finalEn, qtyString, price, category || 'Custom', editingItem?.id);
    if (saved) {
      onClose();
    }
  };

  return (
    <div
      id="custom-modal"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-modal-title"
        className="w-full sm:max-w-lg rounded-t-[30px] sm:animate-glass-sheet rounded-[28px] ios-glass-strong p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1.5 rounded-full bg-black/15 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between gap-3 mb-5">
          <h2
            id="custom-modal-title"
            className="text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC]"
          >
            {isEditing
              ? lang === 'te'
                ? 'వస్తువు వివరాలు మార్చండి'
                : 'Edit Grocery Item'
              : lang === 'te'
              ? 'వస్తువు జోడించండి'
              : 'Add Item'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close dialog'}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-[#465066] dark:text-[#B4BDD0] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              <span>{lang === 'te' ? 'తెలుగు పేరు' : 'Telugu Name'}</span>
              <input
                ref={lang === 'te' ? firstInputRef : undefined}
                id="c-te"
                type="text"
                maxLength={100}
                value={te}
                onChange={(e) => setTe(e.target.value)}
                placeholder="ఉదా: పల్లీలు"
                className="w-full min-h-[44px] rounded-[14px] ios-glass-input px-3.5 text-sm font-normal text-[#0E1525] dark:text-[#F6F8FC] placeholder:text-[#465066] dark:placeholder:text-[#A1A7B5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              <span>{lang === 'te' ? 'ఇంగ్లీష్ పేరు' : 'English Name'}</span>
              <input
                ref={lang === 'en' ? firstInputRef : undefined}
                id="c-en"
                type="text"
                maxLength={100}
                value={en}
                onChange={(e) => setEn(e.target.value)}
                placeholder="e.g. Groundnuts"
                className="w-full min-h-[44px] rounded-[14px] ios-glass-input px-3.5 text-sm font-normal text-[#0E1525] dark:text-[#F6F8FC] placeholder:text-[#465066] dark:placeholder:text-[#A1A7B5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              />
            </label>
          </div>

          {/* Quantity & Measurement Unit Picker */}
          <div className="flex flex-col gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'పరిమాణం మరియు యూనిట్' : 'Quantity & Measurement Unit'}
            </span>
            <div className="grid grid-cols-5 gap-2.5">
              <input
                ref={amountInputRef}
                id="c-qty-amount"
                type="number"
                step="any"
                min="0.01"
                max="10000"
                aria-label={lang === 'te' ? 'పరిమాణం సంఖ్య' : 'Quantity amount'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1"
                className="col-span-2 min-h-[44px] rounded-[14px] ios-glass-input px-3.5 font-mono text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              />
              <select
                id="c-qty-unit"
                aria-label={lang === 'te' ? 'కొలత యూనిట్' : 'Measurement unit'}
                value={unit}
                onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
                className="col-span-3 min-h-[44px] py-2 rounded-[14px] ios-glass-input px-3 text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              >
                {UNITS.map((u) => (
                  <option key={u.id} value={u.id} className="bg-white dark:bg-[#1C1C1E]">
                    {lang === 'te' ? u.te : u.en}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Unit Presets */}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {QUICK_PRESETS.map((preset) => {
                const parsed = parseQtyString(preset);
                const isSelected = amount === parsed.amount && unit === parsed.unit;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(parsed.amount);
                      setUnit(parsed.unit);
                    }}
                    className={`min-h-[34px] px-3 rounded-full font-mono text-xs font-semibold border transition-all ${
                      isSelected
                        ? 'ios-glass-tint text-[#157A33] dark:text-[#5CE087]'
                        : 'ios-btn-glass text-[#465066] dark:text-[#B4BDD0] hover:border-[#16883B]/40'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              <span>{lang === 'te' ? 'కేటగిరీ' : 'Category'}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-[14px] ios-glass-input px-3 text-sm font-normal text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              >
                <option value="Custom" className="bg-white dark:bg-[#1C1C1E]">
                  {lang === 'te' ? 'ఇతర సరుకులు (Custom)' : 'Custom'}
                </option>
                {CATALOG.map((cat) => (
                  <option key={cat.id} value={cat.en} className="bg-white dark:bg-[#1C1C1E]">
                    {lang === 'te' ? cat.te : cat.en}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              <span>{lang === 'te' ? 'అంచనా ధర ₹ (ఐచ్ఛికం)' : 'Estimated Price ₹ (Optional)'}</span>
              <input
                id="c-price"
                type="number"
                min={0}
                max={10000000}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="₹ 100"
                className="w-full min-h-[44px] rounded-[14px] ios-glass-input px-3.5 font-mono text-sm font-normal text-[#0E1525] dark:text-[#F6F8FC] placeholder:text-[#465066] dark:placeholder:text-[#A1A7B5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              />
            </label>
          </div>

          <button
            type="submit"
            className="mt-1 w-full min-h-[48px] rounded-full ios-btn-primary font-bold text-[15px] transition-transform active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
          >
            {isEditing
              ? lang === 'te'
                ? 'మార్పులు సేవ్ చేయండి'
                : 'Save Changes'
              : lang === 'te'
              ? 'వస్తువు జోడించండి'
              : 'Add Item'}
          </button>
        </form>
      </div>
    </div>
  );
}
