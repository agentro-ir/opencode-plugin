export interface Model {
  id: string
  addedAt?: number
  usageRank?: number
  requests24h?: number
  intelligence?: number
  trend?: number
  name: string
  creator: string
  modality: string
  selectable: boolean
  features: string[]
  parameters: string[]
  context?: number
  output?: number
  startingPrice?: boolean
  unitPrice?: number
  unit?: string
  inputPrice?: number
  outputPrice?: number
  cachePrice?: number
  cacheWritePrice?: number
  discounts?: number[]
  cacheHit?: number
  endpoint?: string
  async?: boolean
  playground?: boolean
  imageAction?: "edit" | "generate"
  operations?: string[]
  ratios?: string[]
  resolutions?: string[]
  durations?: number[]
  tiers?: { label: string; price: number; unit: string }[]
  discount?: number
  uptime?: number
  ttft?: number
  tps?: number
  offers?: number
  zdr?: boolean
}
export interface UsageDay {
  date: string
  spend: number
  requests: number
  tokens: number
}
export interface Wallet {
  usage?: UsageDay[]
  keyID?: number
  routing?: string
  zdr?: boolean
  minDiscount?: number
  accountZdr?: boolean
  accountDiscount?: number
  availableUSD?: number
  available: number
  balance: number
  reserved: number
  spent: number
  limit: number
  daily?: number
  monthly?: number
  rpm?: number
}
export interface State {
  preferences?: import("./options").Options
  models: Model[]
  updatedAt?: string
  catalogError?: string
  auth: "connected" | "disconnected" | "rejected" | "unavailable"
  wallet?: Wallet
  walletError?: string
  minDiscount: number
}
