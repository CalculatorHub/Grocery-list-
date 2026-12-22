interface AppFooterProps {
  className?: string;
}

export function AppFooter({ className = '' }: AppFooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      aria-label="Copyright"
      className={`no-print w-full border-t border-black/[0.06] dark:border-white/[0.08] bg-transparent ${className}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-center text-center">
        <p className="text-xs font-medium text-[#5A6070] dark:text-[#A1A7B5] leading-relaxed tracking-wide break-words">
          © {currentYear}{' '}
          <span className="font-semibold text-[#005EC4] dark:text-[#5CB0FF]">patelvamshi</span>. All
          Rights Reserved.
        </p>
      </div>
    </footer>
  );
}
