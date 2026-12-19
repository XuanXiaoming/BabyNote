import os from 'node:os';

/**
 * 开发服务器默认拦截跨站请求的 /_next 资源。真机通过局域网 IP 访问调试时，
 * 需要把本机网卡地址（以及常见家庭局域网网段）加入 allowedDevOrigins。
 */
const lanIPv4 = Object.values(os.networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => n.address);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 供 Docker 部署：产出 .next/standalone 独立服务
  output: 'standalone',
  // 关闭响应头 X-Powered-By，减少指纹暴露
  poweredByHeader: false,
  // 关闭 Next 16.5 在开发时自动写入的 AGENTS.md（原型目录保持干净）
  agentRules: false,
  // 关闭开发模式左下角的 Next 浮标，避免真机上挡住底部 Tab
  devIndicators: false,
  experimental: { agentUpgrade: false },
  allowedDevOrigins: [
    ...lanIPv4,
    '10.*.*.*',
    '192.168.*.*',
    '172.16.*.*',
    '172.17.*.*',
    '172.18.*.*',
    '172.19.*.*',
    '172.20.*.*',
    '172.21.*.*',
    '172.22.*.*',
    '172.23.*.*',
    '172.24.*.*',
    '172.25.*.*',
    '172.26.*.*',
    '172.27.*.*',
    '172.28.*.*',
    '172.29.*.*',
    '172.30.*.*',
    '172.31.*.*',
    '*.local',
  ],
};

export default nextConfig;
