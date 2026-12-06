import { FormEvent, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { UNIT_OPTIONS } from '../data/catalog';
import { LanguageCode } from '../types/grocery';

interface CustomItemModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  onClose: () => void;
  onSave: (te: string, en: string, qty: string, price: number) => boolean;
  onValidationError: (message: string) => void;
}

export function CustomItemModal({
  isOpen,
  lang,
  onClose,
  onSave,
  onValidationError,
}: CustomItemModalProps) {
  const [te, setTe] = useState('');
  const [en, setEn] = useState('');
  const [selectedQty, setSelectedQty] = useState('');
  const [priceInput, setPriceInput] = useState('');

  const teInputRef = useRef<HTMLInputElement | null>(null);
  const qtySelectRef = useRef<HTMLSelectElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => {
        teInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    } else if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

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

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const trimmedTe = te.trim();
    const trimmedEn = en.trim();
    const qty = selectedQty.trim();

    if (!trimmedTe || !trimmedEn) {
      onValidationError(
        lang === 'te'
          ? 'దయచేసి పేరు వివరాలు నమోదు చేయండి / Enter item name.'
          : 'Enter item name. / దయచేసి పేరు వివరాలు నమోదు చేయండి.'
      );
      return;
    }

    if (!qty) {
      onValidationError(
        lang === 'te'
          ? 'దయచేసి పరిమాణం ఎంచుకోండి / Please select quantity.'
          : 'Please select a quantity. / దయచేసి పరిమాణం ఎంచుకోండి.'
      );
      qtySelectRef.current?.focus();
      return;
    }

    if (trimmedTe.length > 100 || trimmedEn.length > 100) {
      onValidationError(
        lang === 'te'
          ? 'పేరు చాలా పెద్దది / Item name is too long.'
          : 'Item name is too long. / పేరు చాలా పెద్దది.'
      );
      return;
    }

    const price = priceInput.trim() === '' ? 0 : Number(priceInput);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) {
      onValidationError(
        lang === 'te'
          ? 'ధర సరిగ్గా నమోదు చేయండి / Enter a valid price.'
          : 'Enter a valid price. / ధర సరిగ్గా నమోదు చేయండి.'
      );
      return;
    }

    const saved = onSave(trimmedTe, trimmedEn, qty, price);
    if (saved) {
      setTe('');
      setEn('');
      setSelectedQty('');
      setPriceInput('');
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
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-modal-title"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] shadow-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-[#cdd8cf] dark:bg-[#2d4436] mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between gap-3 mb-5">
          <h2
            id="custom-modal-title"
            className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]"
          >
            {lang === 'te'
              ? 'కొత్త ఐటమ్ చేర్చండి (Add Custom Item)'
              : 'Add Custom Item (కొత్త ఐటమ్ చేర్చండి)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close dialog'}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#526658] dark:text-[#96ab9c] hover:bg-[#edf3ee] dark:hover:bg-[#1b2c22]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#142018] dark:text-[#e7efe9]">
            <span>తెలుగు పేరు (Telugu Name)</span>
            <input
              ref={teInputRef}
              id="c-te"
              type="text"
              required
              maxLength={100}
              value={te}
              onChange={(e) => setTe(e.target.value)}
              placeholder="ఉదా: పల్లీలు"
              className="w-full min-h-[46px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 text-[15px] font-normal text-[#142018] dark:text-[#e7efe9] placeholder:text-[#687d6e] dark:placeholder:text-[#7f9687] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#142018] dark:text-[#e7efe9]">
            <span>ఇంగ్లీష్ పేరు (English Name)</span>
            <input
              id="c-en"
              type="text"
              required
              maxLength={100}
              value={en}
              onChange={(e) => setEn(e.target.value)}
              placeholder="e.g. Groundnuts"
              className="w-full min-h-[46px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 text-[15px] font-normal text-[#142018] dark:text-[#e7efe9] placeholder:text-[#687d6e] dark:placeholder:text-[#7f9687] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#142018] dark:text-[#e7efe9]">
            <span>పరిమాణం ఎంచుకోండి (Select Quantity)</span>
            <select
              ref={qtySelectRef}
              id="c-selected-qty"
              required
              value={selectedQty}
              onChange={(e) => setSelectedQty(e.target.value)}
              className={`w-full min-h-[46px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 font-mono text-[15px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                selectedQty
                  ? 'text-[#142018] dark:text-[#e7efe9]'
                  : 'text-[#526658] dark:text-[#96ab9c]'
              }`}
            >
              <option value="">
                {lang === 'te' ? 'పరిమాణం ఎంచుకోండి (Select)' : 'Select Quantity (ఎంచుకోండి)'}
              </option>
              <optgroup label={lang === 'te' ? 'బరువు (Weight: gm / kg)' : 'Weight (gm / kg)'}>
                {UNIT_OPTIONS.weight.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'te' ? 'ద్రవం (Liquid: ml / litre)' : 'Liquid (ml / litre)'}>
                {UNIT_OPTIONS.liquid.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'te' ? 'ప్యాకెట్లు / సంఖ్య (Packs & Pieces)' : 'Packs & Pieces'}>
                {UNIT_OPTIONS.piece.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#142018] dark:text-[#e7efe9]">
            <span>అంచనా ధర ₹ (Optional Price)</span>
            <input
              id="c-price"
              type="number"
              min={0}
              max={10000000}
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="₹ 100"
              className="w-full min-h-[46px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 font-mono text-[15px] font-normal text-[#142018] dark:text-[#e7efe9] placeholder:text-[#687d6e] dark:placeholder:text-[#7f9687] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
            />
          </label>

          <button
            type="submit"
            className="mt-2 w-full min-h-[50px] rounded-full bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] font-semibold text-[15px] hover:opacity-95 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
          >
            {lang === 'te'
              ? 'లిస్ట్‌కు జోడించు (Add Item)'
              : 'Add Item to List (లిస్ట్‌కు జోడించు)'}
          </button>
        </form>
      </div>
    </div>
  );
}
