/**
 * Simple line icons for categories, pots, accounts and income sources.
 * Records store a short icon key (e.g. "cart"); this maps keys to icons.
 */
import {
  Baby, Banknote, Bike, BookOpen, Briefcase, Car, Coffee, Coins, Dog, Dumbbell, Fuel, Users, CreditCard, Film, Gamepad2, Gift, GraduationCap,
  Heart, Home, Landmark, Laptop, Lightbulb, Music, Package, Palette, PiggyBank, Pill, Plane, Receipt, Repeat, Scissors,
  Shield, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sofa, Sparkles, Sprout, Star, Stethoscope, TrendingUp, Umbrella,
  Undo2, UtensilsCrossed, Wallet, Wrench, Zap, type LucideIcon,
} from 'lucide-react'

export const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  home: { icon: Home, label: 'Home' },
  zap: { icon: Zap, label: 'Utilities' },
  cart: { icon: ShoppingCart, label: 'Groceries' },
  food: { icon: UtensilsCrossed, label: 'Food' },
  coffee: { icon: Coffee, label: 'Coffee' },
  car: { icon: Car, label: 'Car' },
  fuel: { icon: Fuel, label: 'Gas' },
  bike: { icon: Bike, label: 'Bike' },
  plane: { icon: Plane, label: 'Travel' },
  bag: { icon: ShoppingBag, label: 'Shopping' },
  shirt: { icon: Shirt, label: 'Clothes' },
  receipt: { icon: Receipt, label: 'Bills' },
  repeat: { icon: Repeat, label: 'Subscriptions' },
  film: { icon: Film, label: 'Entertainment' },
  game: { icon: Gamepad2, label: 'Games' },
  music: { icon: Music, label: 'Music' },
  health: { icon: Stethoscope, label: 'Health' },
  pill: { icon: Pill, label: 'Pharmacy' },
  gym: { icon: Dumbbell, label: 'Gym' },
  scissors: { icon: Scissors, label: 'Personal care' },
  gift: { icon: Gift, label: 'Gifts' },
  book: { icon: BookOpen, label: 'Books' },
  school: { icon: GraduationCap, label: 'Education' },
  baby: { icon: Baby, label: 'Kids' },
  pet: { icon: Dog, label: 'Pets' },
  phone: { icon: Smartphone, label: 'Phone' },
  laptop: { icon: Laptop, label: 'Laptop' },
  sofa: { icon: Sofa, label: 'Furniture' },
  tools: { icon: Wrench, label: 'Repairs' },
  idea: { icon: Lightbulb, label: 'Ideas' },
  shield: { icon: Shield, label: 'Emergency' },
  umbrella: { icon: Umbrella, label: 'Rainy day' },
  growth: { icon: TrendingUp, label: 'Investments' },
  piggy: { icon: PiggyBank, label: 'Savings' },
  wallet: { icon: Wallet, label: 'Wallet' },
  bank: { icon: Landmark, label: 'Bank' },
  cash: { icon: Banknote, label: 'Cash' },
  coins: { icon: Coins, label: 'Coins' },
  work: { icon: Briefcase, label: 'Work' },
  art: { icon: Palette, label: 'Creative' },
  sparkles: { icon: Sparkles, label: 'Treats' },
  heart: { icon: Heart, label: 'Love' },
  family: { icon: Users, label: 'Family' },
  card: { icon: CreditCard, label: 'Card' },
  plant: { icon: Sprout, label: 'Growth' },
  star: { icon: Star, label: 'Goal' },
  refund: { icon: Undo2, label: 'Refund' },
  other: { icon: Package, label: 'Other' },
}

export const ICON_KEYS = Object.keys(ICONS)

export function iconFor(key: string | undefined): LucideIcon {
  return (key && ICONS[key]?.icon) || Package
}

/** Used once to convert data saved by older versions (which stored emojis). */
const FROM_EMOJI: Record<string, string> = {
  '🏠': 'home', '⚡': 'zap', '🛒': 'cart', '🛟': 'shield', '📈': 'growth', '✈️': 'plane', '🗾': 'plane', '💻': 'laptop',
  '🎉': 'sparkles', '🚗': 'car', '🎁': 'gift', '💍': 'heart', '👶': 'baby', '🎓': 'school', '🏥': 'health', '🐶': 'pet',
  '🏖️': 'umbrella', '🏔️': 'plane', '📱': 'phone', '🎮': 'game', '🎸': 'music', '📚': 'book', '🏋️': 'gym', '💊': 'pill',
  '🍜': 'food', '☕': 'coffee', '🛍️': 'bag', '🎬': 'film', '🔁': 'repeat', '🧾': 'receipt', '💡': 'idea', '🧰': 'tools',
  '🚲': 'bike', '🏍️': 'bike', '🪴': 'plant', '🛋️': 'sofa', '👗': 'shirt', '💇': 'scissors', '🎨': 'art', '💼': 'work',
  '💰': 'piggy', '🏦': 'bank', '💵': 'cash', '🪙': 'coins', '📦': 'other', '🌱': 'plant', '❤️': 'heart', '⭐': 'star',
  '↩️': 'refund', '🎯': 'star',
}

export function iconFromLegacy(value: string | undefined, fallback = 'other'): string {
  if (!value) return fallback
  if (ICONS[value]) return value
  return FROM_EMOJI[value] ?? fallback
}
