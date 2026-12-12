import { Link } from 'react-router-dom';
import { ArrowRightOutlined, BookOutlined, DownloadOutlined } from '@ant-design/icons';
import Footer from '../components/Footer';
import { PRODUCTS, PRODUCT_ORDER } from '../config/products';
import type { Language } from '../config/products';
import './VersionPages.css';

export default function VersionHubPage({ language, section }: { language: Language; section: 'guide' | 'download' }) {
  const zh = language === 'zh';
  const guides = section === 'guide';
  return <main className="version-hub version-page">
    <div className="version-page-inner">
      <header className="version-page-heading">
        <span className="version-eyebrow">{guides ? 'DOCUMENTATION' : 'DOWNLOAD OPERIT'}</span>
        <h1>{guides ? (zh ? '从你的 Operit 开始。' : 'Start with your Operit.') : (zh ? '选择你的 Operit。' : 'Choose your Operit.')}</h1>
        <p>{zh ? '按你正在使用的版本进入对应专区。' : 'Choose the section for the generation you use.'}</p>
      </header>
      <div className="version-card-grid">
        {PRODUCT_ORDER.map(id => {
          const product = PRODUCTS[id];
          return <article className="version-card" key={id}>
            <div className="version-card-top"><span className="version-number">{product.number}</span><span className="version-status">{product.status[language]}</span></div>
            <h2>{product.name}</h2><p>{product.description[language]}</p>
            <Link className="version-primary-link" to={guides ? product.guidePath : product.downloadPath}>{guides ? <BookOutlined /> : <DownloadOutlined />}{zh ? `进入${product.number === 1 ? '一' : '二'}代${guides ? '教程' : '下载'}` : `${product.name} ${guides ? 'guides' : 'downloads'}`}<ArrowRightOutlined /></Link>
          </article>;
        })}
      </div>
    </div>
    <Footer language={language} />
  </main>;
}
