import type { Timestamp } from 'firebase/firestore';

/** 家長送出的一筆簽署（存在 Firestore signatures 集合） */
export interface ConsentRecord {
  id?: string;
  schoolYear: string;
  consentVersion: string;
  grade: number;
  cls: number;
  seat: number;
  studentName: string;
  parentName: string;
  relation: string;
  isAgreed: boolean;
  timestamp: Timestamp | null;
}

/** 簽名圖（存在 signatureImages 集合，文件 ID 與 signatures 相同），只有管理員讀得到 */
export interface SignatureImage {
  schoolYear: string;
  signature: string;
}

/** 一個班的名冊（存在 Firestore roster 集合，文件 ID = 年-班） */
export interface ClassRoster {
  grade: number;
  cls: number;
  students: { seat: number; name: string }[];
  updatedAt?: Timestamp | null;
}
