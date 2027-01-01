import { YouTubeStage } from 'capacitor-youtube-stage'

const API_KEY_SECRET_ID = 'llm_api_key'

/**
 * 从安全存储读取自定义大模型 API Key
 * - iOS 原生环境：读取系统 Keychain
 * - 浏览器预览环境：读取当前标签页隔离的 sessionStorage
 */
export async function loadApiKeySecret(): Promise<string> {
  try {
    const result = await YouTubeStage.getSecret({ key: API_KEY_SECRET_ID })
    return result.value ?? ''
  } catch {
    return ''
  }
}

/**
 * 保存自定义大模型 API Key 到安全存储
 */
export async function saveApiKeySecret(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    await YouTubeStage.deleteSecret({ key: API_KEY_SECRET_ID })
    return
  }
  await YouTubeStage.setSecret({ key: API_KEY_SECRET_ID, value: trimmed })
}

/**
 * 删除已保存的 API Key
 */
export async function deleteApiKeySecret(): Promise<void> {
  await YouTubeStage.deleteSecret({ key: API_KEY_SECRET_ID })
}
