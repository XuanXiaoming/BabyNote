/* 新建宝宝时自动带上的功能模板（不是示例数据，之后可自由增删改） */
import { SOCIAL_MILESTONES } from './data';

export interface MilestoneTemplateItem {
  title: string;
  age: string;
  group: string;
}

/** 卫健委《0-6 岁儿童发育行为评估表》社交行为列 24 项 */
export const MILESTONE_TEMPLATE: MilestoneTemplateItem[] = SOCIAL_MILESTONES.map((m) => ({
  title: m.title,
  age: m.age,
  group: '社交行为',
}));

export interface VaccineTemplateItem {
  name: string;
  dose: string;
  month: number;
}

/** 《国家免疫规划疫苗儿童免疫程序》默认清单（免疫规划疫苗，共 23 剂次） */
export const VACCINE_TEMPLATE: VaccineTemplateItem[] = [
  { name: '乙肝疫苗', dose: '第 1 剂', month: 0 },
  { name: '卡介苗', dose: '第 1 剂', month: 0 },
  { name: '乙肝疫苗', dose: '第 2 剂', month: 1 },
  { name: '脊髓灰质炎疫苗', dose: '第 1 剂', month: 2 },
  { name: '脊髓灰质炎疫苗', dose: '第 2 剂', month: 3 },
  { name: '百白破疫苗', dose: '第 1 剂', month: 3 },
  { name: '脊髓灰质炎疫苗', dose: '第 3 剂', month: 4 },
  { name: '百白破疫苗', dose: '第 2 剂', month: 4 },
  { name: '百白破疫苗', dose: '第 3 剂', month: 5 },
  { name: '乙肝疫苗', dose: '第 3 剂', month: 6 },
  { name: 'A 群流脑多糖疫苗', dose: '第 1 剂', month: 6 },
  { name: '麻腮风疫苗', dose: '第 1 剂', month: 8 },
  { name: '乙脑减毒活疫苗', dose: '第 1 剂', month: 8 },
  { name: 'A 群流脑多糖疫苗', dose: '第 2 剂', month: 9 },
  { name: '百白破疫苗', dose: '第 4 剂', month: 18 },
  { name: '麻腮风疫苗', dose: '第 2 剂', month: 18 },
  { name: '甲肝减毒活疫苗', dose: '第 1 剂', month: 18 },
  { name: '乙脑减毒活疫苗', dose: '第 2 剂', month: 24 },
  { name: 'A 群 C 群流脑多糖疫苗', dose: '第 1 剂', month: 36 },
  { name: '脊髓灰质炎疫苗', dose: '第 4 剂', month: 48 },
  { name: '白破疫苗', dose: '第 1 剂', month: 60 },
  { name: 'A 群 C 群流脑多糖疫苗', dose: '第 2 剂', month: 72 },
];
