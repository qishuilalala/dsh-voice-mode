/**
 * Issue #15 批 3：实时转写回填草稿的组成逻辑（纯函数，便于单测）。
 *
 * 背景（用户反馈问题③）：实时 partial 只显示在状态条/字幕，输入框要等定稿后才一次性
 * 出现文字。修复：partial 实时写入草稿——宿主 setDraft 是整篇替换纯文本，故草稿
 * 组成 = 「已定稿前缀 + 当前 partial 尾」；定稿时用定稿文本**替换** partial 尾
 * （不是追加——否则 partial 会被重复计入，主会话预审定位的 double-append 风险）。
 *
 * 引用与附件不允许整篇替换。此时 partial 只在字幕显示，定稿插入编辑器。
 */

/**
 * 组成新草稿：把 current 末尾的 tail（上次写入的 partial 尾）剥掉，拼上 addition。
 *  - tail 匹配 current 末尾才剥（宿主草稿可能已被提交清空/用户改写——不匹配时按
 *    current 原样为基，自愈：提交后草稿为空 → base 为空 → 从 addition 新起）；
 *  - addition 为空（纯 partial 场景不会发生，防御）时返回 base。
 */
export function composeDraft(current: string, tail: string, addition: string): string {
  const cur = String(current ?? '')
  const t = String(tail ?? '')
  const base = t && cur.endsWith(t) ? cur.slice(0, cur.length - t.length).replace(/\s+$/, '') : cur.trim()
  const add = String(addition ?? '').trim()
  if (!add) return base
  return base ? `${base} ${add}` : add
}

/**
 * partial 是否应写草稿：wake 待机态的 partial 是「它听到了什么」的诊断反馈
 * （含唤醒词、未进入识别），不得写草稿（asr.ts wake 分支同款语义的客户端侧，审查 M-2 行号漂移已修）。
 */
export function shouldWritePartial(state: string): boolean {
  return state !== 'wake'
}

interface Insertion {
  start: number
  end: number
  draftRev: number
}

export interface DraftActions {
  submit?(): void | Promise<unknown>
  setDraft?(text: string): void
  captureInsertion?(): Insertion
  insertText?(text: string, span: Insertion): boolean
}

/** 0.2.2–0.4 的 InputState 不暴露 quotes。QuoteNode 在 draft 中投影为
 *  "> " 加原文，且允许行内插入。字面量含同样标记时也保守地保留原文。 */
export function needsInsert(input: {
  draft?: string
  quotes?: readonly unknown[]
  occurrences?: readonly unknown[]
  claim?: unknown
} | undefined): boolean {
  return !!(input?.quotes?.length || input?.occurrences?.length || input?.claim || input?.draft?.includes('> '))
}

export interface InsertedDraft {
  text: string
  revision: number | undefined
  attachments: string
}

export function draftRevision(actions?: DraftActions): number | undefined {
  try {
    return actions?.captureInsertion?.().draftRev
  } catch {
    return undefined
  }
}

/** 编辑器坐标里芯片只占一位，不能用 draft.length 计算插入点。
 *  即使选区横跨引用也只在末端插入，不删除选区。拒写时保留文本供手动恢复。 */
export function insertFinal(actions: DraftActions | undefined, text: string, attachments: string): InsertedDraft | null {
  if (!actions?.captureInsertion || !actions.insertText) return null
  try {
    const span = actions.captureInsertion()
    if (!actions.insertText(text, { ...span, start: span.end })) return null
    return { text, revision: draftRevision(actions), attachments }
  } catch {
    return null
  }
}
