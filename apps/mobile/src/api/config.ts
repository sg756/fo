import { Platform } from 'react-native';
import { PACKAGED_API_BASE, PACKAGED_WEB_API_BASE } from './api.endpoint';

/** H5 安装脚本写在页面里。值是浏览器正在打开的这台 Nginx，加上 /api。 */
function installedWebApiBase(): string {
  if (typeof globalThis === 'undefined') return '';
  const value = (globalThis as Record<string, unknown>)['__FO_API_BASE__'];
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\/$/, '');
}

/**
 * 后端 API 根路径（含 /api）。
 * 手机包用 api.endpoint.ts。
 * H5 优先用安装时写进页面的地址，不使用公共包里打包者的地址。
 */
export const API_BASE =
  Platform.OS === 'web'
    ? installedWebApiBase() || PACKAGED_WEB_API_BASE || PACKAGED_API_BASE
    : PACKAGED_API_BASE;
