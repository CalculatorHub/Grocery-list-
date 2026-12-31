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
    <div className="hidden print-only bg-white text-[#111827] p-2">
      <div className="flex items-start justify-between border-b-2 border-[#16A34A] pb-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-[#157A33]">
            Mana Grocery — మన సరుకుల జాబితా
          </h1>
          <p className="text-sm text-[#5A6070] mt-0.5">
            {listTitle || (lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List')} ·{' '}
            {formatMonthLabel(monthKey, 'en')} ({formatMonthLabel(monthKey, 'te')})
          </p>
        </div>
        <div className="text-right text-xs text-[#5A6070]">
          <p>Generated: {generated}</p>
          <p>
            Purchased: {purchasedCount} · Pending: {pendingCount} (Total: {sorted.length})
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-4 p-3 rounded-lg border border-[#DCE2EC] bg-[#F2F2F7] text-xs">
        <div>
          <span className="text-[#5A6070] block">Total Items</span>
          <strong className="text-sm font-mono text-[#111827]">{sorted.length}</strong>
        </div>
        <div>
          <span className="text-[#5A6070] block">Estimated Total</span>
          <strong className="text-sm font-mono text-[#111827]">₹{totalSpend.toLocaleString('en-IN')}</strong>
        </div>
        <div>
          <span className="text-[#5A6070] block">Monthly Budget</span>
          <strong className="text-sm font-mono text-[#111827]">₹{monthlyBudget.toLocaleString('en-IN')}</strong>
        </div>
        <div>
          <span className="text-[#5A6070] block">Remaining Budget</span>
          <strong className={`text-sm font-mono ${remaining < 0 ? 'text-[#D70015]' : 'text-[#111827]'}`}>
            {remaining < 0 ? '-' : ''}₹{Math.abs(remaining).toLocaleString('en-IN')}
          </strong>
        </div>
      </div>

      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="bg-[#16A34A] text-white">
            <th className="p-2 border border-[#16A34A] w-10">Tick</th>
            <th className="p-2 border border-[#16A34A]">Category</th>
            <th className="p-2 border border-[#16A34A]">Product</th>
            <th className="p-2 border border-[#16A34A] w-24">Quantity</th>
            <th className="p-2 border border-[#16A34A] w-20">Est. ₹</th>
            <th className="p-2 border border-[#16A34A] w-24">Status</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((item) => (
            <tr key={item.id} className={item.purchased ? 'bg-[#E8F8EE]' : ''}>
              <td className="p-2 border border-[#DCE2EC] text-center font-mono text-sm">
                {item.purchased ? '☑' : '☐'}
              </td>
              <td className="p-2 border border-[#DCE2EC] text-[#5A6070]">{item.cat}</td>
              <td className="p-2 border border-[#DCE2EC]">
                <span className={`font-semibold ${item.purchased ? 'line-through text-[#5A6070]' : 'text-[#111827]'}`}>
                  {item.te || item.en}
                </span>
                {item.te && item.en && item.te !== item.en && (
                  <span className="block text-[11px] text-[#5A6070]">{item.en}</span>
                )}
              </td>
              <td className="p-2 border border-[#DCE2EC] font-mono font-semibold text-[#111827]">{item.qty}</td>
              <td className="p-2 border border-[#DCE2EC] font-mono text-[#111827]">
                {item.price > 0 ? `₹${item.price.toLocaleString('en-IN')}` : '—'}
              </td>
              <td
                className={`p-2 border border-[#DCE2EC] font-semibold ${
                  item.purchased ? 'text-[#1F7A34]' : 'text-[#9A4800]'
                }`}
              >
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
