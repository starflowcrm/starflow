import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** "1 Star", "250 Stars": an amount of Telegram Stars with the right word after it. */
export function starsText(n: number | string) {
  return `${n} ${Number(n) === 1 ? "Star" : "Stars"}`
}
