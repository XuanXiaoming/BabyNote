import type { BabyCommon, VaccineItem } from '@/lib/data';

/** 手机端宝宝：体重 / 身高为展示字符串（来自最近一次身高体重记录），附带档案与疫苗字段 */
export interface MobileBaby extends BabyCommon {
  weight: string;
  height: string;
  birthDate: string;
  bloodType: string;
  gender: string;
  avatarUrl: string | null;
  vaccines: VaccineItem[];
  /** 服务器当天日期 YYYY-MM-DD */
  today: string;
}
