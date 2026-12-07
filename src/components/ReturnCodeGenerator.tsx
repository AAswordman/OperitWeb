import React, { useState, useEffect } from 'react';
import { Card, Input, Button, Space, message, Typography } from 'antd';
import { CopyOutlined, ReloadOutlined } from '@ant-design/icons';
import type { Language } from '../config/languages';

const { Paragraph, Text } = Typography;

const ReturnCodeGenerator: React.FC<{ language: Language }> = ({ language }) => {
  const zh = language === 'zh';
  const [invitationCode, setInvitationCode] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');

  const generateRandomDeviceId = (): string => {
    const array = new Uint8Array(8);
    window.crypto.getRandomValues(array);
    return Array.from(array, byte => ('0' + byte.toString(16)).slice(-2)).join('');
  };

  useEffect(() => {
    setDeviceId(generateRandomDeviceId());
  }, []);

  const handleInvitationCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setInvitationCode(text);
    
    // 正则表达式匹配分享语中的 "邀请码:设备哈希" 部分
    const regex = /\[OperitAI邀请码:([^\]]+)\]/;
    const match = text.match(regex);
    
    if (match && match[1]) {
      // 使用微小的延迟来确保输入操作完成
      setTimeout(() => {
        setInvitationCode(match[1]);
      }, 10);
    }
  };

  const hmacSha256 = async (message: string, secret: string): Promise<string> => {
    // 将字符串显式地使用 UTF-8 编码转换为 ArrayBuffer
    const encoder = new TextEncoder();
    const messageBuffer = encoder.encode(message);
    const secretBuffer = encoder.encode(secret);
    
    // 从密钥创建一个 CryptoKey
    const key = await window.crypto.subtle.importKey(
      'raw',
      secretBuffer,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    
    // 计算签名
    const signature = await window.crypto.subtle.sign(
      'HMAC',
      key,
      messageBuffer
    );
    
    // 将签名转换为 Base64
    return arrayBufferToBase64(signature);
  };

  const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const generateConfirmationCode = async (invitationCode: string, deviceId: string): Promise<string> => {
    // 使用 SubtleCrypto API 计算 HMAC-SHA256
    const base64Signature = await hmacSha256(deviceId, invitationCode);
    // 拼接最终的返回码
    return `${deviceId}:${base64Signature}`;
  };

  const handleGenerateCode = async () => {
    const rawCode = invitationCode.trim();
    // 真正的邀请码（密钥）是冒号前的部分
    const cleanInvitationCode = rawCode.split(':')[0];
    const cleanDeviceId = deviceId.trim();
    
    if (!cleanInvitationCode || !cleanDeviceId) {
      message.error(zh ? '请输入有效的分享语或邀请码' : 'Enter a valid invitation message or code');
      return;
    }
    
    try {
      const confirmationCode = await generateConfirmationCode(cleanInvitationCode, cleanDeviceId);
      setGeneratedCode(confirmationCode);
      message.success(zh ? '返回码生成成功！' : 'Return code generated');
    } catch (error) {
      message.error(zh ? '生成返回码失败' : 'Unable to generate the return code');
      console.error(error);
    }
  };

  const copyToClipboard = async () => {
    if (!generatedCode) return;
    
    try {
      await navigator.clipboard.writeText(generatedCode);
      message.success(zh ? '复制成功！' : 'Copied');
    } catch {
      message.error(zh ? '复制失败，请手动复制' : 'Unable to copy. Select and copy the code manually.');
    }
  };

  return (
    <Card 
      title={zh ? '邀请返回码生成工具' : 'Invitation return code generator'}
      style={{ width: '100%' }}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div>
          <Paragraph>
            {zh ? '粘贴邀请信息或输入邀请码，生成可分享的返回码。' : 'Paste an invitation message or enter an invitation code to generate a shareable return code.'}
          </Paragraph>
        </div>

        <div>
          <Text strong>{zh ? '分享语或邀请码' : 'Invitation message or code'}</Text>
          <Input
            placeholder={zh ? '请粘贴分享语，将自动提取邀请信息' : 'Paste the invitation message to extract its code'}
            value={invitationCode}
            onChange={handleInvitationCodeChange}
            style={{ marginTop: 8 }}
          />
        </div>

        <div>
          <Text strong>{zh ? '随机生成的设备 ID' : 'Randomly generated device ID'}</Text>
          <Input.Group compact style={{ marginTop: 8 }}>
            <Input
              value={deviceId}
              readOnly
              style={{ width: 'calc(100% - 40px)' }}
            />
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setDeviceId(generateRandomDeviceId())}
              title={zh ? '重新生成随机设备 ID' : 'Generate a new device ID'}
            />
          </Input.Group>
        </div>

        <Button 
          type="primary" 
          onClick={handleGenerateCode}
          style={{ width: '100%' }}
        >
          {zh ? '生成返回码' : 'Generate return code'}
        </Button>

        {generatedCode && (
          <div>
            <Text strong>{zh ? '返回码' : 'Return code'}</Text>
            <Input.Group compact style={{ marginTop: 8 }}>
              <Input
                value={generatedCode}
                readOnly
                style={{ width: 'calc(100% - 40px)' }}
              />
              <Button
                icon={<CopyOutlined />}
                onClick={copyToClipboard}
                title={zh ? '复制到剪贴板' : 'Copy to clipboard'}
              />
            </Input.Group>
            <Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
              {zh ? '返回码格式为设备 ID:签名' : 'Return code format is device ID:signature'}
            </Paragraph>
          </div>
        )}
      </Space>
    </Card>
  );
};

export default ReturnCodeGenerator;
