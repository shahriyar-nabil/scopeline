import { LoginForm } from "@/components/login-form";
import { Logo } from "@/components/logo";

export const metadata = { title: "Log in" };

const STEPS = [
  { label: "Lead", x: 110, y: 510 }, { label: "Proposal", x: 350, y: 510 }, { label: "Project", x: 300, y: 310 }, { label: "Invoice", x: 235, y: 110 }, { label: "Paid", x: 480, y: 110 },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; signup?: string }> }) {
  const { error, signup } = await searchParams;
  return (
    <main className="grid min-h-dvh bg-panel max-lg:grid-rows-[auto_1fr] lg:grid-cols-2">
      <div className="flex flex-col p-6 lg:p-10">
        <Logo />
        <div className="grid flex-1 place-items-center py-10"><LoginForm linkFailed={error === "link"} startWithSignUp={!!signup} /></div>
      </div>
      {/* The logo's line, enlarged, with the steps a customer goes through */}
      <div aria-hidden className="relative grid place-items-center overflow-hidden bg-[#0f2022] max-lg:hidden">
        <svg viewBox="0 0 600 620" className="w-full max-w-2xl px-12" fill="none">
          <path className="trace" pathLength="1" d="M90 510h310a100 100 0 0 0 0-200H200a100 100 0 0 1 0-200h280" stroke="#0b6b63" strokeWidth="34" strokeLinecap="round" />
          {STEPS.map(({ label, x, y }, i) => (
            <g key={label} className="step" style={{ animationDelay: `${0.25 + i * 0.3}s` }}>
              <circle cx={x} cy={y} r={i === STEPS.length - 1 ? 30 : 9} fill="#7fe0d2" />
              <text x={x} y={y - 44} textAnchor="middle" fill="#fff" fontSize="25" fontWeight="600">{label}</text>
            </g>
          ))}
        </svg>
      </div>
    </main>
  );
}
