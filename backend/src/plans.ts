/**
 * Investment packages, as the backend needs them (validation + e-mail text).
 * Keep in sync with frontend/src/data/plans.ts (which also holds the UI copy).
 */
const groups = [
  {
    name: "Green Valley Capital Plan",
    packages: [
      { key: "capital-1", name: "Option 1", detail: "3 months", value: "Profit 33%–36%" },
      { key: "capital-2", name: "Option 2", detail: "6 months", value: "Profit 44%–48%" },
      { key: "capital-3", name: "Option 3", detail: "Monthly settlement", value: "24%–30%" },
    ],
  },
  {
    name: "Green Valley Monthly Plan",
    packages: [
      { key: "monthly-starter", name: "Starter", detail: "৳6,000 / month", value: "৳36,000 total in 6 months" },
      { key: "monthly-builder", name: "Builder", detail: "৳9,000 / month", value: "৳54,000 total in 6 months" },
      { key: "monthly-growth", name: "Growth", detail: "৳12,000 / month", value: "৳72,000 total in 6 months" },
    ],
  },
];

export const planKeys = [
  "capital-1", "capital-2", "capital-3", "monthly-starter", "monthly-builder", "monthly-growth",
] as const;

/** e.g. "Capital Plan — Option 1 (3 months, Profit 33%–36%)". */
export const planLabel = (key: string) => {
  for (const g of groups) {
    const p = g.packages.find((x) => x.key === key);
    if (p) return `${g.name.replace("Green Valley ", "")} — ${p.name} (${p.detail}, ${p.value})`;
  }
  return key;
};

export const locales = ["en", "bn"] as const;
export const defaultLocale = "en" as const;

/** Keep in sync with interestOptions in frontend/src/data/content.ts. */
export const interestOptions = ["Cattle", "Fisheries", "Dairy", "Poultry", "Other"] as const;
