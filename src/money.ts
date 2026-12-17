// Desktop's native runtime has no Intl. Keep fractional rates intact for calculations.
export function price(value: number) {
  const rounded = Math.round(Math.abs(value))
  if (value !== 0 && !rounded) return value < 0 ? ">-1" : "<1"
  return (value < 0 ? "-" : "") + String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}
export const money = (value: number) => price(value) + " Toman"
