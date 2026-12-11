import { GroceryItem, LanguageCode } from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';

interface PrintableSheetProps {
  items: GroceryItem[];
  monthKey: string;
  monthlyBudget: number;
  lang: LanguageCode;
  listTitle?: string;
}

export function PrintableSheet({
  items,
  monthKey,
  monthlyBudget,
  lang,
  listTitle,
}: PrintableSheetProps) {
  const sorted = [...items].sort((a, b) => (a.cat || '').localeCompare(b.cat || ''));
  const purchasedCount = sorted.filter((i) => i.purchased).length;
  const pendingCount = sorted.length - purchasedCount;
  const totalSpend = sorted.reduce((s, i) => s + (Number(i.price) || 0), 0);
  const remaining = monthlyBudget - totalSpend;
  const generated = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="hidden print-only bg-white text-[#202B24] p-2">
      <div className="flex items-start justify-between border-b-2 border-[#16834A] pb-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-[#105C37]">
            Mana Grocery — మన సరుకుల జాబితా
          </h1>
          <p className="text-sm text-[#5E6B63] mt-0.5">
            {listTitle || (lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List')} ·{' '}
            {formatMonthLabel(monthKey, 'en')} ({formatMonthLabel(monthKey, 'te')})
          </p>
        </div>
        <div className="text-right text-xs text-[#5E6B63]">
          <p>Generated: {generated}</p>
          <p>
            Purchased: {purchasedCount} · Pending: {pendingCount} (Total: {sorted.length})
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-4 p-3 rounded-lg border border-[#E5EAE6] bg-[#F7F9F7] text-xs">
        <div>
          <span className="text-[#5E6B63] block">Total Items</span>
          <strong className="text-sm font-mono">{sorted.length}</strong>
        </div>
        <div>
          <span className="text-[#5E6B63] block">Estimated Total</span>
          <strong className="text-sm font-mono">₹{totalSpend.toLocaleString('en-IN')}</strong>
        </div>
        <div>
          <span className="text-[#5E6B63] block">Monthly Budget</span>
          <strong className="text-sm font-mono">₹{monthlyBudget.toLocaleString('en-IN')}</strong>
        </div>
        <div>
          <span className="text-[#5E6B63] block">Remaining Budget</span>
          <strong className="text-sm font-mono">
            {remaining < 0 ? '-' : ''}₹{Math.abs(remaining).toLocaleString('en-IN')}
          </strong>
        </div>
      </div>

      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="bg-[#16834A] text-white">
            <th className="p-2 border border-[#16834A] w-10">Tick</th>
            <th className="p-2 border border-[#16834A]">Category</th>
            <th className="p-2 border border-[#16834A]">Product</th>
            <th className="p-2 border border-[#16834A] w-24">Quantity</th>
            <th className="p-2 border border-[#16834A] w-20">Est. ₹</th>
            <th className="p-2 border border-[#16834A] w-24">Status</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((item) => (
            <tr key={item.id} className={item.purchased ? 'bg-[#E8F5EC]' : ''}>
              <td className="p-2 border border-[#E5EAE6] text-center font-mono text-sm">
                {item.purchased ? '☑' : '☐'}
              </td>
              <td className="p-2 border border-[#E5EAE6] text-[#5E6B63]">{item.cat}</td>
              <td className="p-2 border border-[#E5EAE6]">
                <span className={`font-semibold ${item.purchased ? 'line-through' : ''}`}>
                  {item.te || item.en}
                </span>
                {item.te && item.en && item.te !== item.en && (
                  <span className="block text-[11px] text-[#5E6B63]">{item.en}</span>
                )}
              </td>
              <td className="p-2 border border-[#E5EAE6] font-mono font-semibold">{item.qty}</td>
              <td className="p-2 border border-[#E5EAE6] font-mono">
                {item.price > 0 ? `₹${item.price.toLocaleString('en-IN')}` : '—'}
              </td>
              <td className="p-2 border border-[#E5EAE6] font-semibold">
                {item.purchased
                  ? lang === 'te'
                    ? 'కొనుగోలు చేసినవి'
                    : 'Purchased'
                  : lang === 'te'
                  ? 'కొనవలసినవి'
                  : 'Pending'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
