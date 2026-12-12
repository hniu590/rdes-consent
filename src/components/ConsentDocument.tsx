import {
  CONSENT_PARAGRAPHS,
  PRIVACY_ITEMS,
  SCHOOL_FULL_NAME,
  CONSENT_VERSION,
} from '../config';

export interface ConsentDocumentData {
  grade: number;
  cls: number;
  seat: number;
  studentName: string;
  parentName: string;
  relation: string;
  isAgreed: boolean;
  signature: string;
  signedAt: Date;
  consentVersion?: string;
  recordId?: string;
}

const cell: React.CSSProperties = { border: '1px solid #9ca3af', padding: '10px 14px', fontSize: '16px' };
const head: React.CSSProperties = { ...cell, backgroundColor: '#f3f4f6', fontWeight: 700, width: '110px' };

/** A4 同意書版面（用來產生 PDF，畫面上不顯示） */
export default function ConsentDocument({ data }: { data: ConsentDocumentData }) {
  const d = data.signedAt;
  const rocDate = `中華民國 ${d.getFullYear() - 1911} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  const time = d.toLocaleTimeString('zh-TW', { hour12: false, timeZone: 'Asia/Taipei' });

  return (
    <div
      style={{
        width: '794px',
        minHeight: '1123px',
        padding: '44px 52px',
        boxSizing: 'border-box',
        background: '#fff',
        color: '#111827',
        fontFamily: '"Noto Sans TC","Microsoft JhengHei","PingFang TC","Heiti TC",sans-serif',
        position: 'relative',
      }}
    >
      <div style={{ textAlign: 'center', borderBottom: '2px solid #111827', paddingBottom: '16px', marginBottom: '22px' }}>
        <div style={{ fontSize: '18px', color: '#374151', marginBottom: '6px' }}>{SCHOOL_FULL_NAME}</div>
        <div style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '0.08em' }}>學生活動肖像使用授權同意書</div>
      </div>

      <div style={{ fontSize: '15.5px', lineHeight: 1.75 }}>
        <p style={{ margin: '0 0 8px' }}>親愛的家長您好：</p>
        {CONSENT_PARAGRAPHS.map((p) => (
          <p key={p} style={{ margin: '0 0 8px', textIndent: '2em' }}>{p}</p>
        ))}
      </div>

      <div
        style={{
          margin: '18px 0',
          border: '2px solid #111827',
          borderRadius: '8px',
          padding: '12px',
          textAlign: 'center',
          fontSize: '22px',
          fontWeight: 800,
          letterSpacing: '2px',
          background: data.isAgreed ? '#f0fdf4' : '#fef2f2',
          color: data.isAgreed ? '#166534' : '#991b1b',
        }}
      >
        簽署意願：{data.isAgreed ? '【 我同意授權 】' : '【 我不同意授權 】'}
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '18px' }}>
        <tbody>
          <tr>
            <td style={head}>班級座號</td>
            <td style={cell}>{data.grade} 年 {data.cls} 班 {data.seat} 號</td>
            <td style={head}>學生姓名</td>
            <td style={cell}>{data.studentName}</td>
          </tr>
          <tr>
            <td style={head}>立同意書人</td>
            <td style={cell}>{data.parentName}</td>
            <td style={head}>與學生關係</td>
            <td style={cell}>{data.relation}</td>
          </tr>
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch' }}>
        <div style={{ flex: 1, border: '1px solid #d1d5db', borderRadius: '8px', padding: '10px', height: '150px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fafafa' }}>
          {data.signature ? (
            <img src={data.signature} alt="家長簽名" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
          ) : (
            <span style={{ color: '#9ca3af' }}>（簽名處）</span>
          )}
        </div>
        <div style={{ width: '230px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', fontSize: '15px', color: '#374151' }}>
          <div>{rocDate}</div>
          <div style={{ color: '#6b7280', fontSize: '13px' }}>簽署時間 {time}</div>
        </div>
      </div>

      <div style={{ marginTop: '22px', border: '1px dashed #9ca3af', borderRadius: '8px', padding: '10px 14px', fontSize: '12.5px', lineHeight: 1.6, color: '#374151' }}>
        <div style={{ fontWeight: 700, marginBottom: '4px' }}>個人資料蒐集告知事項</div>
        {PRIVACY_ITEMS.map((item) => (
          <div key={item.title}>
            <b>{item.title}：</b>
            {item.body}
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', bottom: '26px', left: 0, width: '100%', textAlign: 'center', fontSize: '11.5px', color: '#9ca3af' }}>
        本文件由{SCHOOL_FULL_NAME}線上簽署系統產生｜同意書版本 {data.consentVersion ?? CONSENT_VERSION}
        {data.recordId ? `｜紀錄編號 ${data.recordId}` : ''}
      </div>
    </div>
  );
}
