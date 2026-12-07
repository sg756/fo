import { Platform } from 'react-native';
import { PACKAGED_API_BASE, PACKAGED_WEB_API_BASE } from './api.endpoint';

/**
 * 后端 API 根路径（含 /api）。
 * Android 与 H5 走同一个地址：http://这台Nginx的IP:端口/api。
 * H5 发布包里是占位 http://API_BASE/api，安装时在编译文件里改成这个地址。
 * Android 打包时用 -ApiBase 写成同一个地址。
 */
export const API_BASE =
  Platform.OS === 'web'
    ? PACKAGED_WEB_API_BASE || PACKAGED_API_BASE
    : PACKAGED_API_BASE;
