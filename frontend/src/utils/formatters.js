export function formatINR(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "N/A";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value));
}

export function formatNum(value, decimals = 2, suffix = "") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "N/A";
  return (
    new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Number(value)) + suffix
  );
}

export function formatCrores(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "N/A";
  const num = Number(value);
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L Cr`;
  }
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(num)} Cr`;
}

export function formatPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "N/A";
  const n = Number(value);
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

export function formatVolume(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "N/A";
  const n = Number(value);
  if (n >= 10000000) return `${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(2)} L`;
  return new Intl.NumberFormat("en-IN").format(n);
}
