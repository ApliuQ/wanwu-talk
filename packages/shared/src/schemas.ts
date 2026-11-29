import { z } from 'zod';

export const limits = {
  maxImageBytes: 5 * 1024 * 1024,
  maxImageEdgePx: 1280,
  timeoutMs: 30000,
  acceptedMime: ['image/jpeg', 'image/png', 'image/webp'],
} as const;
export const safetyWarning = '不能仅凭照片判断能否食用，请勿直接采食或作为医疗依据。';
export const categories = { plant: '植物', animal: '动物', food: '食物', daily: '物品', other: '其他' } as const;
export const categorySchema = z.enum(['plant', 'animal', 'food', 'daily', 'other']);
const text = z.string().trim().min(1).max(1000);
const label = text.max(120);
const strings = z.array(label).max(10);

export const identitySchema = z.object({
  name: label,
  alias: label.nullish(),
  scientificName: label.nullish(),
  category: categorySchema,
  categoryPath: strings,
  confidenceLevel: z.enum(['high', 'medium', 'low', 'broad']),
  confidenceSource: z.enum(['calibrated', 'model_self', 'user_selected']),
  evidence: strings,
  confusableWith: strings,
});
export const candidateSchema = z.object({
  name: label,
  scientificName: label.nullish(),
  category: categorySchema,
  distinguishingPoint: text,
});
export const identifySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('matched'), primary: identitySchema, candidates: z.array(candidateSchema).max(3) }),
  z.object({ status: z.literal('unrecognized'), primary: z.null().optional(), candidates: z.array(candidateSchema).max(0).optional() }),
]);
export const sourceSchema = z.object({
  institution: label,
  title: label,
  url: z.url({ protocol: /^https?$/ }),
  claim: text,
  checkedAt: z.iso.datetime().nullable(),
  uncertainty: text.nullable(),
});
export const namingOriginSchema = z.object({
  chineseOrigin: text.nullable(),
  scientificOrigin: text.nullable(),
  sources: z.array(sourceSchema).max(8),
  certainty: z.enum(['documented', 'folklore', 'unknown']),
});
export const sectionStateSchema = z.enum(['idle', 'loading', 'ready', 'partial', 'unavailable', 'error', 'interrupted']);
export const profileSchema = z.object({
  summary: text.nullable(),
  namingOrigin: namingOriginSchema.nullable(),
  traits: z.array(z.object({ label, value: text })).max(3),
  extraNote: text.nullable(),
  safetyNotice: text.nullable(),
  sections: z.object({ summary: sectionStateSchema, namingOrigin: sectionStateSchema, traits: sectionStateSchema }),
});
export const profileRequestSchema = identitySchema.pick({
  name: true, scientificName: true, category: true, categoryPath: true, evidence: true,
}).extend({
  locale: z.string().max(20).default('zh-CN'),
  broad: z.boolean().default(false),
  section: z.enum(['summary', 'namingOrigin', 'traits']).optional(),
});
export const errorInfo = {
  INVALID_IMAGE: [400, '图片格式不支持或文件已损坏，请换一张图片', false],
  INVALID_REQUEST: [400, '提交的识别信息无效，请重新操作', false],
  IMAGE_TOO_LARGE: [413, '图片体积过大，请重新选择后再试', false],
  RATE_LIMITED: [429, '请求过于频繁或今日额度已用完，请稍后再试', true],
  UPSTREAM_TIMEOUT: [504, '识别服务响应超时，你的照片已保留，可直接重试', true],
  UPSTREAM_ERROR: [500, '识别服务暂时不可用，请稍后重试', true],
} as const;
export const errorSchema = z.object({
  code: z.enum(Object.keys(errorInfo) as (keyof typeof errorInfo)[]), message: text, retryable: z.boolean(),
});
export const eventSchemas = {
  stage: z.object({ step: z.enum(['identifying', 'writing_profile']) }),
  identity: identifySchema,
  profile: profileSchema,
  done: z.object({ requestId: z.string(), latencyMs: z.number().nonnegative() }),
  error: errorSchema,
};
export type IdentifyEvent = {
  [K in keyof typeof eventSchemas]: { event: K; data: z.infer<(typeof eventSchemas)[K]> }
}[keyof typeof eventSchemas];
export type Category = z.infer<typeof categorySchema>;
export type Identity = z.infer<typeof identitySchema>;
export type Candidate = z.infer<typeof candidateSchema>;
export type IdentifyResult = z.infer<typeof identifySchema>;
export type ObjectProfile = z.infer<typeof profileSchema>;
export type ProfileRequest = z.input<typeof profileRequestSchema>;
export type SourceSnapshot = z.infer<typeof sourceSchema>;
export type ProfileSection = keyof ObjectProfile['sections'];
export type ErrorCode = keyof typeof errorInfo;
export type ApiError = z.infer<typeof errorSchema>;
