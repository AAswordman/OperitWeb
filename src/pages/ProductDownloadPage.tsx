import { useEffect, useState } from 'react';
import { Alert } from 'antd';
import { Link } from 'react-router-dom';
import { AppleOutlined, DesktopOutlined, AndroidOutlined, ArrowRightOutlined, BookOutlined, DownloadOutlined, GithubOutlined, WindowsOutlined } from '@ant-design/icons';
import DownloadLatestButton from '../components/DownloadLatestButton';
import Footer from '../components/Footer';
import { PRODUCTS, SHARED_PATHS, OPERIT_V2_DOWNLOAD_PLATFORMS, selectOperit2Release, getOperit2PlatformAssets, getPlannedOperit2PlatformAssets, OPERIT_V2_PLANNED_TAG } from '../config/products';
import type { GitHubRelease, Language, ProductGeneration } from '../config/products';
import './VersionPages.css';

export default function ProductDownloadPage({ generation, language }: { generation: ProductGeneration; language: Language }) {
  const [release, setRelease] = useState<GitHubRelease>();
  const [releaseLoading, setReleaseLoading] = useState(generation === 'v2');
  const [releaseError, setReleaseError] = useState(false);
  const product = PRODUCTS[generation];
  const zh = language === 'zh';
  const source = product.download;
  const releasePage = `https://github.com/${source.repository}/releases`;
  useEffect(() => {
    if (generation !== 'v2') return;
    const controller = new AbortController();
    setReleaseLoading(true);
    setReleaseError(false);
    setRelease(undefined);
    fetch(`https://api.github.com/repos/${source.repository}/releases?per_page=100`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`GitHub API: ${response.status}`);
        return response.json() as Promise<GitHubRelease[]>;
      })
      .then(releases => { if (!controller.signal.aborted) setRelease(selectOperit2Release(releases)); })
      .catch(() => { if (!controller.signal.aborted) setReleaseError(true); })
      .finally(() => { if (!controller.signal.aborted) setReleaseLoading(false); });
    return () => controller.abort();
  }, [generation, source.repository]);
  return <main className="product-download-page version-page">
    <div className="version-page-inner download-page-inner">
      <header className="version-page-heading"><span className="version-eyebrow">{product.name.toUpperCase()} / DOWNLOAD</span><h1>{zh ? `下载 ${product.name}` : `Download ${product.name}`}</h1><p>{zh ? '选择你的设备，开始使用。' : 'Choose your device. Make it yours.'}</p></header>
      <section className="version-download-panel" aria-label={zh ? `${product.name} 下载入口` : `${product.name} downloads`}>
        {generation === 'v1' && <h2><AndroidOutlined />{product.name} for Android</h2>}
        {generation === 'v1' ? <>
          <p>{zh ? '此入口仅下载 Operit 1。自动获取一代 GitHub Release 中的最新 APK，并保留原有的下载线路选择。' : 'This entry downloads Operit 1 only. It fetches the latest APK from the generation-one GitHub releases, with download-source selection.'}</p>
          <div className="version-download-actions"><DownloadLatestButton releaseSource={source} downloadText={zh ? '下载 Operit 1 APK' : 'Download Operit 1 APK'} language={language} withMotion={false} /><a href={`https://github.com/${source.repository}/releases`} target="_blank" rel="noopener noreferrer"><GithubOutlined />{zh ? '历史版本与发布说明' : 'Release history'}</a></div>
        </> : <>
          <div className="version-download-release">
            <div><p>{zh ? 'Operit 2 RC 发布' : 'Operit 2 release candidate'}{` · ${(release?.tag_name ?? OPERIT_V2_PLANNED_TAG).slice(1)}`}</p>
              {!release && <span className="version-release-status" role="status">{releaseLoading ? (zh ? '正在获取发布信息…' : 'Loading releases…') : releaseError ? (zh ? '发布信息暂时无法确认' : 'Release information could not be confirmed') : (zh ? '安装包发布后即可下载' : 'Downloads available upon publication')}</span>}</div>
            <a href={releasePage} target="_blank" rel="noopener noreferrer"><GithubOutlined />{zh ? '历史版本与发布说明' : 'Release history'}</a>
          </div>
          <div className="version-platform-downloads">
            {OPERIT_V2_DOWNLOAD_PLATFORMS.map(platform => {
              const publishedAssets = platform.channel === 'github' && release ? getOperit2PlatformAssets(release, platform.id) : [];
              const assets = platform.channel === 'github' && !publishedAssets.length ? getPlannedOperit2PlatformAssets(platform.id, release?.tag_name) : publishedAssets;
              return <article className="version-platform-download" key={platform.id} data-platform={platform.id}>
                <div className="version-platform-heading">
                  <span className="version-platform-download-icon">{platform.id === 'android' ? <AndroidOutlined /> : platform.id === 'ios' || platform.id === 'macos' ? <AppleOutlined /> : platform.id === 'windows' ? <WindowsOutlined /> : <DesktopOutlined />}</span>
                  <div><h3>{platform.id === 'harmonyos' ? (zh ? '鸿蒙' : 'HarmonyOS') : platform.name}</h3><span className="version-platform-caption">{platform.channel === 'github' ? (release?.tag_name ?? OPERIT_V2_PLANNED_TAG).slice(1) : platform.channel === 'testflight' ? 'TestFlight' : 'AppGallery'}</span></div>
                </div>
                {platform.channel === 'github' ? <div className="version-platform-assets">
                  {assets.map(asset => <DownloadLatestButton key={asset.name} releaseSource={source} resolvedAssetUrl={asset.browser_download_url} downloadText={`${zh ? '下载' : 'Download'} ${asset.label}`} language={language} withMotion={false} buttonSize="middle" buttonType="default" className={`version-primary-link${asset.kind === 'CLI' ? ' version-cli-link' : ''}`} endIcon={<ArrowRightOutlined />} />)}
                  {release && !publishedAssets.length && <span className="version-platform-caption" role="status">{zh ? '该平台安装包待发布' : 'Package pending publication'}</span>}
                </div> : <a className="version-primary-link" href={platform.url} target="_blank" rel="noopener noreferrer"><DownloadOutlined />{platform.channel === 'appgallery' ? (zh ? '通过 AppGallery 安装' : 'Install via AppGallery') : (zh ? '通过 TestFlight 安装' : 'Install via TestFlight')}<ArrowRightOutlined /></a>}
              </article>;
            })}
          </div>
          <Alert type="info" showIcon message={zh ? 'RC 版本' : 'Release candidate'} description={zh ? 'RC 是正式发布前的候选版本。各平台安装包与发布说明以 GitHub 为准。' : 'RC is a release candidate. See GitHub for platform packages and release notes.'} />
        </>}
      </section>
      <section className="version-next-steps" aria-labelledby="version-next-title">
        <h2 id="version-next-title">{zh ? '接下来' : 'Next'}</h2>
        <nav aria-label={zh ? '继续探索' : 'Continue exploring'}>
          <Link className="version-next-primary" to={product.guidePath}><BookOutlined /><span>{zh ? `${product.name} 使用教程` : `${product.name} guides`}</span><ArrowRightOutlined /></Link>
          <Link to={SHARED_PATHS.downloads}>{zh ? '切换版本' : 'Switch version'}<ArrowRightOutlined /></Link>
          <Link to={SHARED_PATHS.market}>{zh ? '插件市场' : 'Plugin market'}<ArrowRightOutlined /></Link>
        </nav>
      </section>
    </div>
    <Footer language={language} />
  </main>;
}
