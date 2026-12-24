import type { MilestoneItem, Rec, ToothRecord, VaccineItem } from './data';

export interface ApiBabyProfile {
  id: string;
  name: string;
  gender: string;
  bloodType: string;
  birthDate: string;
  avatarArt: 'bear' | 'rabbit';
  avatarMediaId: string | null;
  avatarUrl: string | null;
  ageText: string;
}

export interface ApiMilestone extends MilestoneItem {
  photoId: string | null;
}

export interface ApiDoc {
  id: string;
  babyId: string;
  title: string;
  mediaId: string;
  url: string;
  mime: string;
  ext: string;
  size: number;
  originalName: string;
  isImage: boolean;
  createdAt: string;
}

export interface ApiBabyDetail extends ApiBabyProfile {
  createdAt: string;
  catalog: ApiMilestone[];
  teethRecords: ToothRecord[];
  vaccines: VaccineItem[];
  docs: ApiDoc[];
}

export interface ApiBackup {
  name: string;
  note: string;
  createdAt: string;
  size: number;
}

export interface AiCaps {
  chat: boolean;
  asr: boolean;
  message?: string;
  testedAt?: string;
}

export interface ApiSettings {
  deviceName: string;
  aiKeySet: boolean;
  aiKeyMasked: string;
  aiCaps: AiCaps | null;
  statsOrder?: { desktop: string[]; mobile: string[] };
}

export interface ApiState {
  today: string;
  babies: ApiBabyProfile[];
  baby: ApiBabyDetail | null;
  records: Rec[];
  backups: ApiBackup[];
  settings: ApiSettings;
}
