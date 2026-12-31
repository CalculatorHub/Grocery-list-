interface AppFooterProps {
  className?: string;
}

export function AppFooter({ className = '' }: AppFooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      aria-label="Copyright"
      className={`no-print w-full border-t border-black/[0.06] dark:border-white/[0.10] bg-transparent ${className}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-center text-center">
        <p className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0] leading-relaxed tracking-[0.01em] break-words">
          © {currentYear}{' '}
          <span className="font-semibold text-[#157A33] dark:text-[#5CE087]">patelvamshi</span>. All
          Rights Reserved.
        </p>
      </div>
    </footer>
  );
}
