import { Platform } from 'react-native';
import { PACKAGED_API_BASE, PACKAGED_WEB_API_BASE } from './api.endpoint';

/**
 * 后端 API 根路径（含 /api）。
 * 打包前由 scripts/mobile 根据 mobile.conf 写入 api.endpoint.ts。
 * H5 发布包里是占位 http://API_BASE/api，安装时在编译文件里改成这台 Nginx 的地址。
 */
export const API_BASE =
  Platform.OS === 'web'
    ? PACKAGED_WEB_API_BASE || PACKAGED_API_BASE
    : PACKAGED_API_BASE;
