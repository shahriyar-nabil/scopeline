export const CURRENCIES = {
  USD: "US dollar", EUR: "Euro", GBP: "British pound", AED: "UAE dirham", SAR: "Saudi riyal", QAR: "Qatari riyal",
  BDT: "Bangladeshi taka", INR: "Indian rupee", PKR: "Pakistani rupee", CAD: "Canadian dollar", AUD: "Australian dollar",
  SGD: "Singapore dollar", MYR: "Malaysian ringgit", ZAR: "South African rand", CHF: "Swiss franc",
} as const;

export type Money = { currency: string; /** Without cents. */ whole: (n: number) => string; /** With cents. */ exact: (n: number) => string };

const made = new Map<string, Money>();

/** Formatters for a currency. Each is made once, so they are safe to use in effect dependencies. */
export function moneyIn(currency: string): Money {
  let money = made.get(currency);
  if (!money) {
    // US English writes "$" for dollars and "AED 100" for currencies without a well-known sign.
    const whole = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
    const exact = new Intl.NumberFormat("en-US", { style: "currency", currency });
    made.set(currency, (money = { currency, whole: (n) => whole.format(n), exact: (n) => exact.format(n) }));
  }
  return money;
}
