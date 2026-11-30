export const formatRupees = (value: number): string =>
  `Rs. ${Math.round(value).toLocaleString("en-IN")}`;
