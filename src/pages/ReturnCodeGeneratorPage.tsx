import React from 'react';
import ReturnCodeGenerator from '../components/ReturnCodeGenerator';
import type { Language } from '../config/languages';

const ReturnCodeGeneratorPage: React.FC<{ language: Language }> = ({ language }) => {
  return (
    <div style={{ 
      padding: '24px',
      height: '100%',
      width: '100%'
    }}>
      <ReturnCodeGenerator language={language} />
    </div>
  );
};

export default ReturnCodeGeneratorPage;
