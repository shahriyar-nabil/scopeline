/** One line from first contact to launch, drawn as an S. The dot is where it ends. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="8.5" fill="#0b6b63" />
      <path d={LINE} fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="22.5" cy="9.5" r="3" fill="#7fe0d2" />
    </svg>
  );
}
const LINE = "M9.5 22.5h9.75a3.25 3.25 0 0 0 0-6.5h-6.5a3.25 3.25 0 0 1 0-6.5H17";

export function Logo() {
  return <span className="flex items-center gap-2.5 text-lg font-semibold"><LogoMark className="size-7" />Scopeline</span>;
}
