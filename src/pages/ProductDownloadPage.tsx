import { useState } from 'react';
import { Alert, Button, Modal, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { AppleOutlined, DesktopOutlined, AndroidOutlined, ArrowRightOutlined, BookOutlined, DownloadOutlined, GithubOutlined, WindowsOutlined } from '@ant-design/icons';
import DownloadLatestButton from '../components/DownloadLatestButton';
import Footer from '../components/Footer';
import { PRODUCTS, SHARED_PATHS, getExternalDownloadUrl, OPERIT_V2_DOWNLOAD_PLATFORMS, OPERIT_V2_BETA_INVITE_CODE, OPERIT_V2_BETA_GROUP_URL } from '../config/products';
import type { DownloadPlatform, Language, ProductGeneration } from '../config/products';
import './VersionPages.css';

export default function ProductDownloadPage({ generation, language }: { generation: ProductGeneration; language: Language }) {
  const [betaPlatform, setBetaPlatform] = useState<DownloadPlatform | null>(null);
  const product = PRODUCTS[generation];
  const zh = language === 'zh';
  const source = product.download;
  const externalUrl = source.kind === 'external' ? getExternalDownloadUrl(import.meta.env[source.urlEnvironmentKey]) : undefined;
  return <main className="product-download-page version-page">
    <div className="version-page-inner download-page-inner">
      <header className="version-page-heading"><span className="version-eyebrow">{product.name.toUpperCase()} / DOWNLOAD</span><h1>{zh ? `下载 ${product.name}` : `Download ${product.name}`}</h1><p>{zh ? '选择你的设备，开始使用。' : 'Choose your device. Make it yours.'}</p></header>
      <section className="version-download-panel" aria-label={zh ? `${product.name} 下载入口` : `${product.name} downloads`}>
        {source.kind === 'github-release' && <h2><AndroidOutlined />{product.name} for Android</h2>}
        {source.kind === 'github-release' ? <>
          <p>{zh ? '此入口仅下载 Operit 1。自动获取一代 GitHub Release 中的最新 APK，并保留原有的下载线路选择。' : 'This entry downloads Operit 1 only. It fetches the latest APK from the generation-one GitHub releases, with download-source selection.'}</p>
          <div className="version-download-actions"><DownloadLatestButton releaseSource={source} downloadText={zh ? '下载 Operit 1 APK' : 'Download Operit 1 APK'} language={language} withMotion={false} /><a href={`https://github.com/${source.repository}/releases`} target="_blank" rel="noopener noreferrer"><GithubOutlined />{zh ? '历史版本与发布说明' : 'Release history'}</a></div>
        </> : <>
          <p className="version-download-intro">{zh ? 'Operit 2 全平台公测渠道' : 'Operit 2 cross-platform beta channels'}</p>
          <div className="version-platform-downloads">
            {OPERIT_V2_DOWNLOAD_PLATFORMS.map(platform => <article className="version-platform-download" key={platform.id}>
              <div className="version-platform-heading"><span className="version-platform-download-icon">{platform.id === 'android' ? <AndroidOutlined /> : platform.id === 'ios' ? <AppleOutlined /> : platform.id === 'windows' ? <WindowsOutlined /> : <DesktopOutlined />}</span><div><h3>{platform.id === 'harmonyos' ? (zh ? '鸿蒙' : 'HarmonyOS') : platform.name}</h3><span className="version-platform-caption">Operit 2 · {platform.channel === 'testflight' ? (zh ? '公测已开放' : 'Public beta available') : platform.channel === 'appgallery' ? (zh ? '内测已开放' : 'Private beta available') : (zh ? '公测渠道' : 'Beta access')}</span></div></div>
              {platform.channel !== 'qq' ? <a className="version-primary-link" href={platform.url} target="_blank" rel="noopener noreferrer" data-platform={platform.id}><DownloadOutlined />{platform.channel === 'appgallery' ? (zh ? '加入鸿蒙内测' : 'Join HarmonyOS beta') : (zh ? `加入 ${platform.name} 公测` : `Join ${platform.name} beta`)}<ArrowRightOutlined /></a> : <button type="button" className="version-primary-link" data-platform={platform.id} aria-haspopup="dialog" onClick={() => setBetaPlatform(platform)}><DownloadOutlined />{zh ? `加入 ${platform.name} 公测` : `Join ${platform.name} beta`}<ArrowRightOutlined /></button>}
            </article>)}
          </div>
          <Alert type="info" showIcon message={zh ? '公测说明' : 'Beta information'} description={zh ? '公测版本不代表正式发布。各平台测试范围与安装说明，以对应公测入口中的公告为准。请勿将 Operit 1 的安装包作为二代安装包。' : 'Beta builds are not a general release. Check the selected platform’s beta channel for availability and installation instructions. Operit 1 packages are not Operit 2 installers.'} />
          {externalUrl && <a className="version-primary-link version-additional-download" href={externalUrl} target="_blank" rel="noopener noreferrer"><DownloadOutlined />{zh ? '其他官方二代发布入口' : 'Additional official Operit 2 releases'}<ArrowRightOutlined /></a>}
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
    <Modal className="version-beta-modal" title={zh ? `加入 ${betaPlatform?.name ?? ''} 公测` : `Join ${betaPlatform?.name ?? ''} beta`} open={generation === 'v2' && betaPlatform !== null} onCancel={() => setBetaPlatform(null)} centered width={440} footer={null} destroyOnHidden>
      <div className="version-beta-dialog">
        <p>{zh ? '加入公测群，获取测试版本、安装说明和最新公告。' : 'Join the beta group for test builds, installation instructions and announcements.'}</p>
        <div className="version-beta-qrcode">
          <img src={OPERIT_V2_BETA_GROUP_URL} alt={zh ? 'Operit 2 公测一群二维码' : 'Operit 2 beta group 1 QR code'} />
        </div>
        <span className="version-beta-scan-hint">{zh ? '使用 QQ 扫描二维码加入公测一群，入群时填写邀请码' : 'Scan with QQ to join beta group 1 and enter the invitation code'}</span>
        <div className="version-beta-number">
          <span>{zh ? '入群邀请码' : 'Invitation code'}</span>
          <Typography.Text copyable={{ text: OPERIT_V2_BETA_INVITE_CODE, tooltips: [zh ? '复制邀请码' : 'Copy invitation code', zh ? '已复制' : 'Copied'] }}>{OPERIT_V2_BETA_INVITE_CODE}</Typography.Text>
        </div>
        <Button block onClick={() => setBetaPlatform(null)}>{zh ? '关闭' : 'Close'}</Button>
      </div>
    </Modal>
    <Footer language={language} />
  </main>;
}
