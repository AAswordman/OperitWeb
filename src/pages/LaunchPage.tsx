import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownOutlined, ArrowRightOutlined, ArrowUpOutlined, PauseOutlined, CaretRightFilled, GithubOutlined, AppleFilled, AndroidFilled, DesktopOutlined } from '@ant-design/icons';
import Footer from '../components/Footer';
import { PRODUCTS, SHARED_PATHS, OPERIT_V2_TESTFLIGHT_URL, OPERIT_V2_HARMONYOS_BETA_URL, type Language } from '../config/products';
import OrbitScene from './OrbitScene';
import './LaunchPage.css';

interface LaunchPageProps { language: Language; productPage?: boolean; }

const clamp = (progress: number) => Math.min(1, Math.max(0, progress));
const simpleLayout = '(prefers-reduced-motion: reduce), (max-height: 620px)';
const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

function useLaunchScroll() {
  const page = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);
  const playhead = useRef(0);
  useEffect(() => {
    const root = page.current!;
    const shell = root.closest<HTMLElement>('.site-launch')!;
    const film = root.querySelector<HTMLElement>('.launch-film')!;
    const simple = matchMedia(simpleLayout);
    let frame = 0;
    function update() {
      frame = 0;
      const bounds = film.getBoundingClientRect();
      const position = 5 * clamp(-bounds.top / Math.max(1, bounds.height - window.innerHeight));
      shell.classList.toggle('launch-docked', bounds.top < -32);
      playhead.current = simple.matches ? 0 : position;
      if (simple.matches) return;
      const shot = Math.round(position);
      const distance = Math.abs(position - shot);
      const crossing = position > 1 && position < 2;
      const fade = crossing ? clamp((.31 - distance) * 6) : clamp((.5 - distance) * 4.5);
      const right = Math.max(0, 1 - Math.abs(position - 1), 1 - Math.abs(position - 3));
      setScene(shot);
      root.style.setProperty('--zoom', String(clamp(position)));
      root.style.setProperty('--reveal', String(shot === 1 ? fade : 0));
      root.style.setProperty('--landing', String(shot === 5 ? fade : 0));
      root.style.setProperty('--cut', String(fade));
      root.style.setProperty('--drift', String(shot - position));
      root.style.setProperty('--left-shade', String((1 - right) * fade * clamp(5 - position)));
      root.style.setProperty('--right-shade', String(right * fade));
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    simple.addEventListener('change', schedule);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      simple.removeEventListener('change', schedule);
      cancelAnimationFrame(frame);
      shell.classList.remove('launch-docked');
    };
  }, []);
  function navigate(index: number) {
    const film = page.current!.querySelector('.launch-film')!.getBoundingClientRect();
    if (!matchMedia(simpleLayout).matches) window.scrollBy({ top: film.top + (film.height - window.innerHeight) * index / 5, behavior:'smooth' });
    else if (index >= 2 && index < 5) setScene(index);
    else document.getElementById(index === 1 ? 'story-title' : 'platform-title')?.scrollIntoView({ behavior:scrollBehavior(), block:'center' });
  }
  return { page, playhead, scene, navigate };
}

export default function LaunchPage({ language, productPage = false }: LaunchPageProps) {
  const zh = language === 'zh';
  const { page, playhead, scene, navigate } = useLaunchScroll();
  const current = Math.min(2, Math.max(0, scene - 2));
  const [paused, setPaused] = useState(false);
  const chapters = zh ? [
    ['手机交代', '手机 · 已发出任务', '明早的汇报，交给 Operit。', '“把今天的走访记录和办公室电脑里的月报合起来，核对数据，按上次的模板做份简报和演示稿。” 在回程的列车上，你只说了这一句。'],
    ['电脑执行', '办公电脑 · 正在制图', '人还在路上，电脑已经开工。', 'Operit 在你授权的办公电脑上打开原始表格，核对数字、绘制图表，再把简报和演示稿写入共享工作区。手机上能看到同一段对话。'],
    ['双向同步', '手机 · 已收到演示稿', '手机上改，电脑上见。', '你在手机上补了一句“把走访前后的变化放到第一页”。Operit 改好演示稿，同步回办公电脑。明早打开，就是这一版。'],
  ] : [
    ['Ask', 'Phone · Task sent', 'Tomorrow’s briefing, in one request.', 'On the train home, you ask Operit to combine your field notes with the monthly reports on your office PC, check the figures and prepare a brief and slides.'],
    ['Run on PC', 'Office PC · Charting', 'Your PC gets to work.', 'Operit opens the spreadsheets on your authorized office PC, checks totals, makes charts and saves both files in your shared workspace. Follow the same chat on your phone.'],
    ['Sync both ways', 'Phone · Slides received', 'Edit here. Present there.', '“Move the before-and-after comparison to slide one.” Operit updates the deck from your phone and syncs it back to your office PC, ready for tomorrow.'],
  ];
  const resources = [
    [productPage ? PRODUCTS.v2.guidePath : SHARED_PATHS.guides, zh ? '使用教程' : 'User guides'],
    [SHARED_PATHS.market, zh ? '插件市场' : 'Plugin market'],
    [SHARED_PATHS.pluginGuide, zh ? '开发者文档' : 'Developer docs'],
  ];
  return <div className={`release-page${productPage ? ' release-overview' : ''}`} ref={page} data-paused={paused}>
    <main>
      <div className="launch-film"><div className="film-stage" data-scene={scene}>
      <OrbitScene playhead={playhead} paused={paused} />
      <section className="release-hero" aria-labelledby="release-title">
        <div className="launch-width">
          <div className="release-hero-content">
            <h1 id="release-title" className="release-wordmark" aria-label="Operit 2"><span>Operit</span><span className="release-two">2</span></h1>
            <h2>{productPage ? (zh ? '让 AI 直接动手。' : 'Put AI to work.') : (zh ? '让 AI 在设备间接力。' : 'One AI across your devices.')}</h2>
            <p>{productPage ? (zh ? '全平台开源 AI 助手，能读写文件、浏览网页、运行命令。' : 'An open-source AI assistant for files, browsing and terminal commands.') : (zh ? '面向手机、电脑与云端的全平台开源 AI 助手' : 'An open-source AI assistant for your phone, computer and cloud.')}</p>
            <div className="release-actions">
              <Link to={productPage ? PRODUCTS.v2.downloadPath : PRODUCTS.v2.homePath}>{productPage ? (zh ? '下载' : 'Download') : (zh ? '了解 Operit 2' : 'Explore Operit 2')}<ArrowRightOutlined /></Link>
              {productPage && <Link to={PRODUCTS.v2.guidePath}>{zh ? '使用教程' : 'Guides'}<ArrowRightOutlined /></Link>}
            </div>
          </div>
          <div className="release-controls">
            <button onClick={() => navigate(1)}>
              <ArrowDownOutlined />{productPage ? (zh ? '使用场景' : 'Use cases') : (zh ? '探索个人设备空间' : 'Discover Personal Space')}
            </button>
          </div>
        </div>
      </section>
      <div className="opening-copy">
        <h2 id="story-title">{zh ? '你的设备，共用一个 Operit。' : 'Your devices. One Operit.'}</h2>
        <p>{zh ? '手机、电脑和服务器都能动手。对话和选定的文件在设备间同步，任务可以直接在存放资料的电脑上执行。' : 'Your devices can do the work, too. Sync chats and selected files across them, and run tasks right on the computer that holds your data.'}</p>
        <small>{zh ? '个人设备空间 · 可随时接管已授权设备的远程桌面和终端' : 'Personal Space · Take over an authorized device’s desktop or terminal.'}</small>
      </div>
      <section className="device-story" aria-labelledby="story-title" data-step={current}>
        <div className="story-stage launch-width">
          <div className="relay-label" aria-hidden="true"><strong>{['17:42', '17:45', '18:06'][current]}</strong>{chapters[current][1]}</div>
          {current === 2 && <div className="sync-peer" aria-hidden="true">{zh ? '办公电脑' : 'Office PC'}</div>}
          <div className="story-panel">
            <div className="story-options" role="group" aria-labelledby="story-title">
              {chapters.map(([label], index) => <button key={label} aria-pressed={index === current} onClick={() => navigate(index + 2)}>{label}</button>)}
            </div>
            <div className="story-frame" aria-live="polite">
              <div key={current}><h3>{chapters[current][2]}</h3><p>{chapters[current][3]}</p></div>
              <small>{zh ? '跨设备协作演示 · 需设备在线并开启相应同步' : 'Illustrative workflow · Requires connected devices and sync.'}</small>
              <button aria-label={zh ? '下一幕' : 'Next scene'} onClick={() => navigate(current + 3)}><ArrowRightOutlined /></button>
            </div>
          </div>
        </div>
      </section>
      <section className="release-world launch-width" aria-labelledby="platform-title">
        <div className="release-world-copy">
          <h2 id="platform-title">{zh ? '下载 Operit 2' : 'Download Operit 2'}</h2>
          <p>{zh ? 'Operit 2 进入 RC 发布阶段。Android 和桌面平台通过 GitHub 下载，iOS 与鸿蒙保留专属安装渠道。' : 'Operit 2 enters the release candidate phase. Download Android and desktop packages from GitHub, or use the dedicated iOS and HarmonyOS channels.'}</p>
          <a href="https://github.com/AAswordman/Operit2" target="_blank" rel="noopener noreferrer"><GithubOutlined />{zh ? '在 GitHub 查看源码' : 'View source on GitHub'}</a>
        </div>
        <div className="release-platform-list">
          <a href={OPERIT_V2_HARMONYOS_BETA_URL} target="_blank" rel="noopener noreferrer"><DesktopOutlined />{zh ? '鸿蒙' : 'HarmonyOS'}<small>{zh ? 'AppGallery' : 'AppGallery'}</small><ArrowRightOutlined /></a>
          <a href={OPERIT_V2_TESTFLIGHT_URL} target="_blank" rel="noopener noreferrer"><AppleFilled />iOS<small>TestFlight</small><ArrowRightOutlined /></a>
          <Link to={PRODUCTS.v2.downloadPath}><AndroidFilled />Android<small>GitHub Release</small><ArrowRightOutlined /></Link>
          <Link to={PRODUCTS.v2.downloadPath}><DesktopOutlined />{zh ? '桌面与 CLI' : 'Desktop & CLI'}<small>GitHub Release</small><ArrowRightOutlined /></Link>
          {!productPage && <Link to={PRODUCTS.v1.homePath}><AndroidFilled />Operit 1<small>Android</small><ArrowRightOutlined /></Link>}
        </div>
      </section>
      <button className="orbit-toggle" aria-label={paused ? (zh ? '播放动画' : 'Play animation') : (zh ? '暂停动画' : 'Pause animation')} onClick={() => setPaused(!paused)}>{paused ? <CaretRightFilled /> : <PauseOutlined />}</button>
      </div></div>
      <nav className="release-resource-grid launch-width" aria-label={zh ? '资源' : 'Resources'}>
        {resources.map(([url, title]) => <Link key={url} to={url}>{title}<ArrowRightOutlined /></Link>)}
      </nav>
    </main>
    <button className="launch-top" aria-label={zh ? '返回顶部' : 'Back to top'} onClick={() => window.scrollTo({ top: 0, behavior: scrollBehavior() })}><ArrowUpOutlined /></button>
    <Footer language={language} />
  </div>;
}
