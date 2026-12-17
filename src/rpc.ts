import { marketSorts } from "./market"
import { Rpc } from "@opencode/plugin/rpc"

const string = { type: "string" } as const
const number = { type: "number" } as const
const strings = { type: "array", items: string } as const
const empty = { type: "object", properties: {}, additionalProperties: false } as const
const state = {
  type: "object",
  properties: {
    models: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: string,
          addedAt: number,
          usageRank: number,
          requests24h: number,
          trend: number,
          intelligence: number,
          name: string,
          creator: string,
          modality: string,
          selectable: { type: "boolean" },
          features: strings,
          parameters: strings,
          context: number,
          output: number,
          inputPrice: number,
          startingPrice: { type: "boolean" },
          unitPrice: number,
          unit: string,
          outputPrice: number,
          cachePrice: number,
          cacheWritePrice: number,
          discounts: { type: "array", items: number },
          cacheHit: number,
          endpoint: string,
          async: { type: "boolean" },
          playground: { type: "boolean" },
          imageAction: string,
          operations: strings,
          ratios: strings,
          resolutions: strings,
          durations: { type: "array", items: number },
          tiers: {
            type: "array",
            items: {
              type: "object",
              properties: { label: string, price: number, unit: string },
              required: ["label", "price", "unit"],
              additionalProperties: false,
            },
          },
          discount: number,
          uptime: number,
          ttft: number,
          tps: number,
          offers: number,
          zdr: { type: "boolean" },
        },
        required: ["id", "name", "creator", "modality", "selectable", "features", "parameters"],
        additionalProperties: false,
      },
    },
    auth: { type: "string", enum: ["connected", "disconnected", "rejected", "unavailable"] },
    updatedAt: string,
    catalogError: string,
    walletError: string,
    minDiscount: number,
    preferences: {
      type: "object",
      properties: {
        minDiscount: number,
        zdr: { type: "boolean" },
        imageTools: { type: "boolean" },
        mcp: { type: "boolean" },
        routing: string,
        maskSecrets: { type: "boolean" },
        mediaMaxCostToman: number,
        defaultModel: string,
        dailyLimitToman: number,
        monthlyLimitToman: number,
      },
      additionalProperties: false,
    },
    wallet: {
      type: "object",
      properties: {
        usage: {
          type: "array",
          items: {
            type: "object",
            properties: { date: string, spend: number, requests: number, tokens: number },
            required: ["date", "spend", "requests", "tokens"],
            additionalProperties: false,
          },
        },
        keyID: number,
        routing: string,
        zdr: { type: "boolean" },
        minDiscount: number,
        accountZdr: { type: "boolean" },
        accountDiscount: number,
        availableUSD: number,
        available: number,
        balance: number,
        reserved: number,
        spent: number,
        limit: number,
        daily: number,
        monthly: number,
        rpm: number,
      },
      required: ["available", "balance", "reserved", "spent", "limit"],
      additionalProperties: false,
    },
  },
  required: ["models", "auth", "minDiscount"],
  additionalProperties: false,
} as const

const read = { input: empty, output: state }
export const AgentRo = Rpc.define({
  id: "agentro",
  methods: {
    list: read,
    notices: {
      input: empty,
      output: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: string,
                kind: string,
                text: string,
                date: string,
                url: string,
                label: string,
              },
              required: ["title", "kind", "text", "date", "url", "label"],
              additionalProperties: false,
            },
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
    refresh: read,
    sort: {
      input: {
        type: "object",
        properties: { sort: { type: "string", enum: Object.values(marketSorts) } },
        required: ["sort"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { models: state.properties.models },
        required: ["models"],
        additionalProperties: false,
      },
    },
  },
  events: { updated: { schema: state } },
})
