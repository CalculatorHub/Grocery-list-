interface AppFooterProps {
  className?: string;
}

export function AppFooter({ className = '' }: AppFooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      aria-label="Copyright"
      className={`no-print w-full border-t border-[#E5EAE6] dark:border-[#344239] bg-transparent ${className}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-center text-center">
        <p className="text-xs font-medium text-[#5E6B63] dark:text-[#AAB7AE] leading-relaxed tracking-wide break-words">
          © {currentYear}{' '}
          <span className="font-semibold text-[#16834A] dark:text-[#42B875]">patelvamshi</span>. All
          Rights Reserved.
        </p>
      </div>
    </footer>
  );
}
