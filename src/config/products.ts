import type { Language } from './languages';
export type { Language } from './languages';
export type ProductGeneration = 'v1' | 'v2';
export type LocalizedText = Record<Language, string>;

export interface GitHubReleaseSource {
  kind: 'github-release';
  repository: string;
}

export const OPERIT_V2_TESTFLIGHT_URL = 'https://testflight.apple.com/join/hzq2xRrH';
export const OPERIT_V2_HARMONYOS_BETA_URL = 'https://appgallery.huawei.com/link/invite-test-wap?taskId=64c7f03baa86d8c6a4c6da2193709abf&invitationCode=8QNRtfNMcoi';
export type GitHubPlatform = 'android' | 'windows' | 'macos' | 'linux';
export type DownloadPlatform =
  | { id: GitHubPlatform; name: string; channel: 'github' }
  | { id: 'ios' | 'harmonyos'; name: string; channel: 'testflight' | 'appgallery'; url: string };

export const OPERIT_V2_DOWNLOAD_PLATFORMS: DownloadPlatform[] = [
  { id: 'android', name: 'Android', channel: 'github' },
  { id: 'ios', name: 'iOS', url: OPERIT_V2_TESTFLIGHT_URL, channel: 'testflight' },
  { id: 'windows', name: 'Windows', channel: 'github' },
  { id: 'macos', name: 'macOS', channel: 'github' },
  { id: 'linux', name: 'Linux', channel: 'github' },
  { id: 'harmonyos', name: 'HarmonyOS', url: OPERIT_V2_HARMONYOS_BETA_URL, channel: 'appgallery' },
];

export interface ReleaseAsset { name: string; browser_download_url: string; }
export interface GitHubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: ReleaseAsset[];
}

// The latest endpoint excludes RCs, so select the highest stable or RC version from releases.
export function selectOperit2Release(releases: GitHubRelease[]): GitHubRelease | undefined {
  const candidates = releases.flatMap(release => {
    const match = /^v(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(release.tag_name);
    if (!match || release.draft || release.prerelease !== Boolean(match[4])) return [];
    return [{ release, version: [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ? Number(match[4]) : Infinity] }];
  });
  candidates.sort((a, b) => {
    const difference = a.version.findIndex((part, index) => part !== b.version[index]);
    return difference === -1 ? 0 : b.version[difference] - a.version[difference];
  });
  return candidates[0]?.release;
}

export function getOperit2PlatformAssets(release: GitHubRelease, platform: GitHubPlatform) {
  const version = release.tag_name.slice(1);
  const assets = release.assets.flatMap(asset => {
    const match = /^(app|cli)-(android|windows|macos|linux)-(.+)$/.exec(asset.name.slice('operit2-'.length));
    if (!asset.name.startsWith('operit2-') || !match || match[2] !== platform) return [];
    const ext = ['tar.gz', 'apk', 'msi', 'dmg', 'pkg', 'zip'].find(extension => asset.name.endsWith(`-${version}.${extension}`));
    if (!ext) return [];
    const variant = match[3].slice(0, -(`-${version}.${ext}`.length));
    const kind = match[1] === 'cli' ? 'CLI' : 'App';
    const arch = variant.replace('arm64-v8a', 'ARM64').replace('armeabi-v7a', 'ARMv7').replace('aarch64', 'ARM64').replace('x86_64', 'x64').replace('universal', 'Universal').replace('-unsandbox', ' · Unsandboxed').replace('-sandbox', '');
    const packageType = kind === 'CLI' ? 'CLI' : ext === 'tar.gz' ? 'App' : ext.toUpperCase();
    return [{ ...asset, kind, label: `${packageType} · ${arch}` }];
  });
  return assets.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

export const OPERIT_V2_PLANNED_TAG = 'v2.0.0-rc.1';

// Canonical package names allow the download controls to be shown before the RC is published.
export function getPlannedOperit2PlatformAssets(platform: GitHubPlatform, tag = OPERIT_V2_PLANNED_TAG) {
  const targets: Record<GitHubPlatform, [string, string][]> = {
    android: [['app-android-arm64-v8a', 'apk']],
    windows: [['app-windows-x86_64', 'msi'], ['cli-windows-x86_64', 'zip']],
    linux: [['app-linux-x86_64', 'tar.gz'], ['cli-linux-x86_64', 'tar.gz'], ['cli-linux-aarch64', 'tar.gz']],
    macos: [['app-macos-universal-sandbox', 'zip']],
  };
  const assets = targets[platform].map(([target, extension]) => {
    const name = `operit2-${target}-${tag.slice(1)}.${extension}`;
    return { name, browser_download_url: `https://github.com/${PRODUCTS.v2.download.repository}/releases/download/${tag}/${name}` };
  });
  return getOperit2PlatformAssets({ tag_name: tag, draft: true, prerelease: tag.includes('-rc.'), assets }, platform);
}

export interface ProductDefinition {
  id: ProductGeneration;
  name: string;
  number: number;
  homePath: string;
  downloadPath: string;
  guidePath: string;
  markdownRoot: string;
  status: LocalizedText;
  description: LocalizedText;
  download: GitHubReleaseSource;
}

// Product generations are independent of the shared Market v2 API/schema version.
export const PRODUCTS: Record<ProductGeneration, ProductDefinition> = {
  v1: {
    id: 'v1', name: 'Operit 1', number: 1,
    homePath: '/v1', downloadPath: '/v1/download', guidePath: '/v1/guide',
    markdownRoot: 'newcontent',
    status: { zh: '当前可用', en: 'Available now' },
    description: { zh: '熟悉的 Android AI 助手，独立的一代下载与使用教程。', en: 'The familiar Android AI assistant, with its own downloads and guides.' },
    download: { kind: 'github-release', repository: 'AAswordman/Operit' },
  },
  v2: {
    id: 'v2', name: 'Operit 2', number: 2,
    homePath: '/v2', downloadPath: '/v2/download', guidePath: '/v2/guide',
    markdownRoot: 'v2content',
    status: { zh: 'RC 发布', en: 'Release candidate' },
    description: { zh: '全平台的下一代 Operit，现已进入 RC 发布阶段。桌面与 Android 安装包通过 GitHub 发布，iOS 和鸿蒙保留各自的安装渠道；两代共享插件市场。', en: 'The next-generation, cross-platform Operit is in its release candidate phase. Desktop and Android builds are published on GitHub, with dedicated iOS and HarmonyOS channels and a shared plugin market.' },
    download: { kind: 'github-release', repository: 'AAswordman/Operit2' },
  },
};

export const PRODUCT_ORDER: ProductGeneration[] = ['v2', 'v1'];
export const SHARED_PATHS = {
  home: '/', downloads: '/download', guides: '/guide',
  market: '/market', pluginGuide: '/developers/plugins', account: '/operit-submission-center',
} as const;

export function getProductFromPath(pathname: string): ProductDefinition | undefined {
  return Object.values(PRODUCTS).find(product => (
    pathname === product.homePath || pathname.startsWith(`${product.homePath}/`)
  ));
}
