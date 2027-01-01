export interface TextToken {
  text: string
  isWord: boolean
  normalized: string
}

// 匹配英文单词（保留内部撇号缩写如 We're / don't 和连字符词如 real-world）
const WORD_TOKEN_REGEX = /[A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g

/**
 * 规范化查询单词：去除首尾标点并转为小写
 */
export function normalizeLookupWord(raw: string): string {
  return raw
    .trim()
    .replace(/^[^A-Za-zÀ-ÖØ-öø-ÿ]+|[^A-Za-zÀ-ÖØ-öø-ÿ]+$/g, '')
    .toLowerCase()
}

/**
 * 将英文字幕拆分为可长按查询的单词 token 与原样保留的标点/空白 token
 * NOTE: 逐词渲染后仍保留完整空格与标点，视觉排版与纯文本几乎完全一致。
 */
export function tokenizeEnglishText(text: string): TextToken[] {
  if (!text) return []

  const tokens: TextToken[] = []
  let lastIndex = 0
  WORD_TOKEN_REGEX.lastIndex = 0

  let match = WORD_TOKEN_REGEX.exec(text)
  while (match !== null) {
    if (match.index > lastIndex) {
      const separator = text.slice(lastIndex, match.index)
      tokens.push({ text: separator, isWord: false, normalized: '' })
    }
    const wordText = match[0]
    tokens.push({
      text: wordText,
      isWord: true,
      normalized: normalizeLookupWord(wordText),
    })
    lastIndex = match.index + wordText.length
    match = WORD_TOKEN_REGEX.exec(text)
  }

  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex), isWord: false, normalized: '' })
  }

  return tokens
}
