import { useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  ClipboardCopy,
  FileDown,
  Link2,
  LogIn,
  MessageCircle,
  Printer,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  GroceryItem,
  LanguageCode,
  SharedListDoc,
  SharedListMemberDoc,
} from '../types/grocery';
import {
  generateGroceryPdf,
  PdfExportMode,
  triggerBlobDownload,
} from '../utils/pdfExport';
import {
  buildWhatsAppShareUrl,
  formatShareableGroceryText,
} from '../utils/shareFormatters';
import { recordUserActivity } from '../services/apiClient';
import { appLogger } from '../utils/logger';
import { formatMonthLabel, parseImportedGroceryText } from '../utils/storage';

interface ShareListModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  monthKey: string;
  monthlyBudget: number;
  items: GroceryItem[];
  user: User | null;
  activeSharedList: SharedListDoc | null;
  sharedMembers: SharedListMemberDoc[];
  isBusySync: boolean;
  onClose: () => void;
  onNotify: (message: string) => void;
  onImportItems: (imported: GroceryItem[]) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateLiveList: (expiresInDays: number | null) => Promise<void>;
  onToggleLiveShare: (enabled: boolean) => Promise<void>;
  onUpdateLiveExpiry: (expiresInDays: number) => Promise<void>;
  onRegenerateInvite: () => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onJoinByLinkInput: (rawUrlOrId: string, inviteCode?: string) => Promise<void>;
}

type ModalTab = 'share' | 'live' | 'import';

export function ShareListModal({
  isOpen,
  lang,
  monthKey,
  monthlyBudget,
  items,
  user,
  activeSharedList,
  sharedMembers,
  isBusySync,
  onClose,
  onNotify,
  onImportItems,
  onSignInGoogle,
  onSignOut,
  onCreateLiveList,
  onToggleLiveShare,
  onUpdateLiveExpiry,
  onRegenerateInvite,
  onRemoveMember,
  onJoinByLinkInput,
}: ShareListModalProps) {
  const [tab, setTab] = useState<ModalTab>('share');
  const [shareLang, setShareLang] = useState<LanguageCode>(lang);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<PdfExportMode | null>(null);
  const [importText, setImportText] = useState('');
  const [expiresDays, setExpiresDays] = useState<string>('7');
  const [joinLinkInput, setJoinLinkInput] = useState('');

  if (!isOpen) return null;

  const isOwner = Boolean(user && activeSharedList && activeSharedList.ownerId === user.uid);
  const shareUrl =
    activeSharedList && activeSharedList.shareEnabled
      ? `${window.location.origin}?shareList=${activeSharedList.id}&code=${activeSharedList.inviteCode}`
      : undefined;

  const shareText = formatShareableGroceryText(
    items,
    monthKey,
    shareLang,
    monthlyBudget,
    shareUrl
  );

  const handleDownloadPdf = async (mode: PdfExportMode) => {
    setIsGeneratingPdf(mode);
    try {
      const result = await generateGroceryPdf({
        mode,
        items,
        monthKey,
        monthlyBudget,
        lang: shareLang,
        listTitle: activeSharedList?.title,
      });
      triggerBlobDownload(result.blob, result.fileName);
      void recordUserActivity({
        type: 'pdf_exported',
        action: 'PDF exported',
        details: `Exported ${mode === 'status' ? 'Purchase Status' : 'Shopping Checklist'} PDF (${result.fileName})`,
        monthKey,
      }).catch(() => {});
      onNotify(
        lang === 'te'
          ? `PDF డౌన్‌లోడ్ అయింది: ${result.fileName}`
          : `Downloaded ${result.fileName}`
      );
    } catch (error) {
      appLogger.error('ShareListModal', 'PDF generation failed', { error });
      onNotify(lang === 'te' ? 'PDF రూపొందించలేకపోయాము' : 'Failed to generate PDF');
    } finally {
      setIsGeneratingPdf(null);
    }
  };

  const whatsappHref = buildWhatsAppShareUrl(shareText);

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      try {
        await navigator.clipboard.writeText(shareText);
        onNotify(
          lang === 'te'
            ? 'జాబితా టెక్స్ట్ కాపీ చేయబడింది!'
            : 'List text copied to clipboard!'
        );
      } catch {
        onNotify(lang === 'te' ? 'షేర్ చేయడం సాధ్యం కాలేదు' : 'Unable to share');
      }
      return;
    }

    try {
      const pdfResult = await generateGroceryPdf({
        mode: 'checklist',
        items,
        monthKey,
        monthlyBudget,
        lang: shareLang,
        listTitle: activeSharedList?.title,
      });

      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdfResult.file] })
      ) {
        await navigator.share({
          title: `Mana Grocery — ${formatMonthLabel(monthKey, shareLang)}`,
          text: shareText,
          files: [pdfResult.file],
        });
        void recordUserActivity({
          type: 'list_shared',
          action: 'List shared',
          details: `Shared ${monthKey} list with PDF via mobile share sheet`,
          monthKey,
        }).catch(() => {});
      } else {
        await navigator.share({
          title: `Mana Grocery — ${formatMonthLabel(monthKey, shareLang)}`,
          text: shareText,
          url: shareUrl,
        });
        void recordUserActivity({
          type: 'list_shared',
          action: 'List shared',
          details: `Shared ${monthKey} grocery list via mobile share sheet`,
          monthKey,
        }).catch(() => {});
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(shareText);
        onNotify(lang === 'te' ? 'జాబితా కాపీ చేయబడింది!' : 'List copied to clipboard!');
      } catch {
        // ignore
      }
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      void recordUserActivity({
        type: 'list_shared',
        action: 'List copied to share',
        details: `Copied ${monthKey} grocery list text (${items.length} item(s))`,
        monthKey,
      }).catch(() => {});
      onNotify(
        lang === 'te'
          ? 'జాబితా క్లిప్‌బోర్డ్‌కు కాపీ చేయబడింది!'
          : 'Grocery list copied to clipboard!'
      );
    } catch {
      onNotify(lang === 'te' ? 'కాపీ చేయలేకపోయాము' : 'Unable to copy');
    }
  };

  const handlePrint = () => {
    onClose();
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleImportSubmit = () => {
    const parsed = parseImportedGroceryText(importText);
    if (parsed.length === 0) {
      onNotify(
        lang === 'te'
          ? 'సరైన సరుకుల జాబితా టెక్స్ట్ పేస్ట్ చేయండి'
          : 'No recognizable grocery items found in pasted text.'
      );
      return;
    }
    onImportItems(parsed);
    setImportText('');
    onClose();
  };

  const handleCopyLiveLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify(
        lang === 'te'
          ? 'లైవ్ ఫ్యామిలీ లింక్ కాపీ చేయబడింది!'
          : 'Live family invite link copied!'
      );
    } catch {
      onNotify(lang === 'te' ? 'లింక్ కాపీ కాలేదు' : 'Unable to copy link');
    }
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="w-full sm:max-w-xl rounded-t-[30px] sm:animate-glass-sheet rounded-[28px] ios-glass-strong p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <h2
            id="share-modal-title"
            className="text-lg font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]"
          >
            {lang === 'te' ? 'జాబితాను షేర్ చేయండి' : 'Share List'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close'}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full ios-btn-glass text-[#465066] dark:text-[#B4BDD0]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-full ios-segmented mb-5">
          {(
            [
              { id: 'share', en: 'PDF & Share', te: 'షేర్ & PDF' },
              { id: 'live', en: 'Live Family Sync', te: 'లైవ్ ఫ్యామిలీ' },
              { id: 'import', en: 'Import Text', te: 'దిగుమతి' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-white/20 text-[#157A33] dark:text-white shadow-sm'
                  : 'text-[#465066] dark:text-[#B4BDD0] hover:text-[#0E1525] dark:hover:text-white'
              }`}
            >
              {lang === 'te' ? t.te : t.en}
            </button>
          ))}
        </div>

        {tab === 'share' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 rounded-[18px] ios-glass px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                {lang === 'te' ? 'షేర్ భాష:' : 'Message & PDF Language:'}
              </span>
              <div className="inline-flex rounded-full ios-segmented p-0.5">
                <button
                  type="button"
                  onClick={() => setShareLang('te')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                    shareLang === 'te'
                      ? 'ios-btn-primary text-white'
                      : 'text-[#465066] dark:text-[#B4BDD0]'
                  }`}
                >
                  తెలుగు + EN
                </button>
                <button
                  type="button"
                  onClick={() => setShareLang('en')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                    shareLang === 'en'
                      ? 'ios-btn-primary text-white'
                      : 'text-[#465066] dark:text-[#B4BDD0]'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isGeneratingPdf !== null}
                onClick={() => void handleDownloadPdf('checklist')}
                className="min-h-[56px] p-3.5 rounded-[20px] ios-btn-primary text-white text-left flex items-center gap-3 disabled:opacity-60 transition-all"
              >
                <FileDown className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">
                    {isGeneratingPdf === 'checklist'
                      ? 'Generating...'
                      : lang === 'te'
                      ? 'చెక్‌లిస్ట్ PDF'
                      : 'Shopping Checklist PDF'}
                  </span>
                  <span className="block text-xs opacity-90">
                    {lang === 'te' ? 'ఖాళీ బాక్సులతో A4 PDF' : 'Empty checkboxes for ticking'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={isGeneratingPdf !== null}
                onClick={() => void handleDownloadPdf('status')}
                className="min-h-[56px] p-3.5 rounded-[20px] ios-glass-tint text-[#157A33] dark:text-[#5CE087] text-left flex items-center gap-3 disabled:opacity-60 transition-all"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">
                    {isGeneratingPdf === 'status'
                      ? 'Generating...'
                      : lang === 'te'
                      ? 'కొనుగోలు స్థితి PDF'
                      : 'Purchase Status PDF'}
                  </span>
                  <span className="block text-xs opacity-85">
                    {lang === 'te'
                      ? 'కొనుగోలు చేసినవి & కొనవలసినవి చూపుతుంది'
                      : 'Includes Purchased & Pending status'}
                  </span>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareText).catch(() => {});
                  void recordUserActivity({
                    type: 'list_shared',
                    action: 'List shared',
                    details: `Shared ${monthKey} grocery list via WhatsApp`,
                    monthKey,
                  }).catch(() => {});
                }}
                className="min-h-[46px] px-4 rounded-full bg-[#22A745] hover:bg-[#1C8F3B] dark:bg-[#30D158] dark:text-[#051B0C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[46px] px-4 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
                <span>{lang === 'te' ? 'మొబైల్ షేర్' : 'Mobile Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="min-h-[46px] px-4 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <ClipboardCopy className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
                <span>{lang === 'te' ? 'టెక్స్ట్ కాపీ' : 'Copy as Text'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[46px] px-4 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
                <span>{lang === 'te' ? 'ప్రింట్ చేయండి' : 'Print List'}</span>
              </button>
            </div>

            <div className="rounded-[20px] ios-glass p-3.5">
              <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] mb-1.5">
                {lang === 'te' ? 'మెసేజ్ ప్రివ్యూ:' : 'Message Preview:'}
              </p>
              <pre className="text-xs font-sans whitespace-pre-wrap text-[#0E1525] dark:text-[#F6F8FC] max-h-40 overflow-y-auto leading-relaxed">
                {shareText}
              </pre>
            </div>
          </div>
        )}

        {tab === 'live' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-[20px] ios-glass p-3.5 text-xs text-[#465066] dark:text-[#B4BDD0] leading-relaxed space-y-1">
              <p>
                {lang === 'te'
                  ? 'ఇతర కుటుంబ సభ్యుల ఫోన్లతో రియల్-టైమ్‌లో జాబితాను సింక్ చేయడానికి లైవ్ ఫ్యామిలీ లిస్ట్ ఉపయోగించండి.'
                  : 'Share a real-time family checklist link so family members can collaborate live on updates.'}
              </p>
              <p className="font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                {lang === 'te'
                  ? `ప్రస్తుత జాబితా: ${items.length} వస్తువులు · అంచనా మొత్తం ₹${items
                      .reduce((s, i) => s + (Number(i.price) || 0), 0)
                      .toLocaleString('en-IN')}`
                  : `Current snapshot: ${items.length} item(s) · Est. ₹${items
                      .reduce((s, i) => s + (Number(i.price) || 0), 0)
                      .toLocaleString('en-IN')}`}
              </p>
            </div>

            {!user ? (
              <div className="rounded-[22px] ios-glass p-5 text-center flex flex-col items-center gap-3">
                <Users className="w-8 h-8 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                  {lang === 'te'
                    ? 'లైవ్ ఫ్యామిలీ లిస్ట్ కోసం Google తో సైన్ ఇన్ చేయండి'
                    : 'Sign in with Google to create or join a live family list'}
                </p>
                <button
                  type="button"
                  disabled={isBusySync}
                  onClick={() => void onSignInGoogle()}
                  className="min-h-[44px] px-5 rounded-full ios-btn-primary text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'te' ? 'Google తో సైన్ ఇన్' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-xs text-[#465066] dark:text-[#B4BDD0] px-1">
                  <span className="truncate">
                    {lang === 'te' ? 'ఖాతా:' : 'Signed in as:'}{' '}
                    <strong className="text-[#0E1525] dark:text-[#F6F8FC]">
                      {user.displayName || user.email}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="font-semibold text-[#157A33] dark:text-[#5CE087] hover:underline shrink-0"
                  >
                    {lang === 'te' ? 'సైన్ అవుట్' : 'Sign out'}
                  </button>
                </div>

                {!activeSharedList ? (
                  <div className="rounded-[22px] ios-glass p-4 flex flex-col gap-3">
                    <h3 className="text-sm font-bold text-[#0E1525] dark:text-[#F6F8FC]">
                      {lang === 'te'
                        ? 'ఈ నెల జాబితాను లైవ్ ఫ్యామిలీ లిస్ట్‌గా మార్చండి'
                        : 'Publish Current Month as Live Family List'}
                    </h3>
                    <label className="flex items-center justify-between gap-3 text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                      <span>{lang === 'te' ? 'లింక్ గడువు:' : 'Link Expiration:'}</span>
                      <select
                        value={expiresDays}
                        onChange={(e) => setExpiresDays(e.target.value)}
                        className="min-h-[40px] rounded-[12px] ios-glass-input px-3 text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]"
                      >
                        <option value="1">24 Hours</option>
                        <option value="7">7 Days</option>
                        <option value="30">30 Days</option>
                        <option value="0">No Expiration</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={isBusySync}
                      onClick={() =>
                        void onCreateLiveList(Number(expiresDays) > 0 ? Number(expiresDays) : null)
                      }
                      className="min-h-[44px] px-4 rounded-full ios-btn-primary text-white text-sm font-semibold disabled:opacity-60"
                    >
                      {isBusySync
                        ? lang === 'te'
                          ? 'రూపొందిస్తోంది...'
                          : 'Creating...'
                        : lang === 'te'
                        ? 'లైవ్ షేరింగ్ లింక్ సృష్టించండి'
                        : 'Create Live Share Link'}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-[22px] ios-glass-tint p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#157A33] dark:text-[#5CE087]">
                          {isOwner ? 'Owner Access' : 'Family Editor Access'}
                        </p>
                        <p className="text-sm font-bold text-[#0E1525] dark:text-[#F6F8FC] break-words">
                          {activeSharedList.title}
                        </p>
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          disabled={isBusySync}
                          onClick={() => void onToggleLiveShare(!activeSharedList.shareEnabled)}
                          className={`min-h-[36px] px-3 rounded-full text-xs font-bold transition-all ${
                            activeSharedList.shareEnabled
                              ? 'bg-[#22A745] text-white dark:bg-[#30D158] dark:text-[#051B0C]'
                              : 'ios-btn-glass text-[#465066] dark:text-[#B4BDD0]'
                          }`}
                        >
                          {activeSharedList.shareEnabled ? 'Link Active' : 'Link Paused'}
                        </button>
                      )}
                    </div>

                    {shareUrl && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={shareUrl}
                          aria-label="Live family share URL"
                          className="flex-1 min-h-[42px] rounded-[12px] ios-glass-input px-3 font-mono text-xs text-[#0E1525] dark:text-[#F6F8FC]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyLiveLink()}
                          className="min-h-[42px] px-3.5 rounded-full ios-btn-primary text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lang === 'te' ? 'కాపీ' : 'Copy'}</span>
                        </button>
                      </div>
                    )}

                    {activeSharedList.expiresAt && (
                      <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                        Expires: {activeSharedList.expiresAt.toLocaleDateString('en-IN')}
                      </p>
                    )}

                    {isOwner && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusySync}
                          onClick={() => void onRegenerateInvite()}
                          className="min-h-[38px] px-3.5 rounded-full ios-btn-glass text-xs font-semibold text-[#157A33] dark:text-[#5CE087]"
                        >
                          Reset Invite Code
                        </button>
                        <button
                          type="button"
                          disabled={isBusySync}
                          onClick={() => void onUpdateLiveExpiry(7)}
                          className="min-h-[38px] px-3.5 rounded-full ios-btn-glass text-xs font-semibold text-[#157A33] dark:text-[#5CE087]"
                        >
                          Extend 7 Days
                        </button>
                      </div>
                    )}

                    {isOwner && sharedMembers.length > 0 && (
                      <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-1.5">
                        <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0]">
                          Members ({sharedMembers.length}):
                        </p>
                        {sharedMembers.map((m) => (
                          <div key={m.uid} className="flex items-center justify-between text-xs py-1">
                            <span className="font-medium text-[#0E1525] dark:text-[#F6F8FC]">
                              {m.displayName} ({m.role})
                            </span>
                            {m.role !== 'owner' && (
                              <button
                                type="button"
                                onClick={() => void onRemoveMember(m.uid)}
                                className="text-[#B80F1E] dark:text-[#FF8A82] hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-[22px] ios-glass p-4 flex flex-col gap-2.5">
                  <label className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te'
                      ? 'ఇన్వైట్ లింక్‌తో చేరండి:'
                      : 'Join a Family Checklist via Invite Link:'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinLinkInput}
                      onChange={(e) => setJoinLinkInput(e.target.value)}
                      placeholder="https://...?shareList=...&code=..."
                      className="flex-1 min-h-[42px] rounded-[12px] ios-glass-input px-3 text-xs text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                    <button
                      type="button"
                      disabled={isBusySync || !joinLinkInput.trim()}
                      onClick={() => {
                        void onJoinByLinkInput(joinLinkInput.trim());
                        setJoinLinkInput('');
                      }}
                      className="min-h-[42px] px-4 rounded-full ios-btn-primary text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {lang === 'te' ? 'చేరండి' : 'Join'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'import' && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-[#465066] dark:text-[#B4BDD0] leading-relaxed">
              {lang === 'te'
                ? 'WhatsApp లేదా టెక్స్ట్ ద్వారా వచ్చిన సరుకుల జాబితాను ఇక్కడ పేస్ట్ చేసి మీ జాబితాలో చేర్చుకోండి.'
                : 'Paste a shared WhatsApp or text grocery list below to import items directly.'}
            </p>
            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={'☐ Tomatoes – 1 kg\n☐ Toor Dal – 2 kg\n☑ Sugar – 1 kg'}
              className="w-full rounded-[16px] ios-glass-input p-3.5 text-xs font-mono text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
            />
            <button
              type="button"
              disabled={!importText.trim()}
              onClick={handleImportSubmit}
              className="min-h-[46px] px-4 rounded-full ios-btn-primary text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'te' ? 'జాబితాను దిగుమతి చేయండి' : 'Import Items'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
