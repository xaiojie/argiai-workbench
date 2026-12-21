import { type PageNavTab } from "../components/PageNav";

export type ProductStatus =
  | "registration"
  | "upcoming"
  | "ended"
  | "available"
  | "trial"
  | "planned";

export type IconKey =
  | "bot"
  | "book"
  | "briefcase"
  | "building"
  | "cpu"
  | "flame"
  | "globe"
  | "graduation"
  | "mic"
  | "radio"
  | "sparkles"
  | "target"
  | "trophy"
  | "users"
  | "zap";

export interface Activity {
  id: number;
  title: string;
  type: string;
  targetUsers: string[];
  deadline: string;
  status: ProductStatus;
  statusLabel: string;
  recommendReason: string;
  cover: string;
}

export interface Work {
  id: number;
  title: string;
  author: string;
  authorAvatar: string;
  type: string;
  tools: string[];
  relatedTag: string;
  featured: boolean;
  cover: string;
}

export interface LearningPath {
  id: number;
  title: string;
  targetUsers: string;
  goal: string;
  output: string;
  difficulty: string;
  accentColor: string;
}

export interface Capability {
  id: number;
  name: string;
  type: string;
  scenario: string;
  targetUsers: string;
  threshold: string;
  status: ProductStatus;
  statusLabel: string;
}

export interface Opportunity {
  id: number;
  title: string;
  type: string;
  publisher: string;
  targetUsers: string;
  recommendReason: string;
}

export interface EntryCard {
  iconKey: IconKey;
  title: string;
  desc: string;
  color: string;
  bg: string;
}

export interface CommunityHighlight {
  id: number;
  typeLabel: string;
  status: ProductStatus;
  statusLabel: string;
  title: string;
  desc: string;
  accent: string;
  accentBg: string;
  accentBorder: string;
}

export interface CommunityActivity {
  id: number;
  title: string;
  form: "竞赛" | "直播" | "沙龙";
  date: string;
  status: ProductStatus;
  statusLabel: string;
  cover: string;
}

export interface MediaArticle {
  id: number;
  type: string;
  title: string;
  source: string;
  date: string;
  tags: string[];
  cover: string;
}

export interface CommunityWorkFeature {
  id: number;
  title: string;
  author: string;
  type: string;
  sourceActivity: string;
  tags: string[];
  honor: string;
  opportunity: string;
  cover: string;
}

export interface TalentOpportunity {
  id: number;
  title: string;
  type: string;
  publisher: string;
  target: string;
  source: string;
  status: string;
  statusColor: string;
  desc: string;
}

export interface CommunityOperatingMetric {
  label: string;
  value: string;
  desc: string;
  color: string;
}

export interface Circle {
  id: number;
  name: string;
  iconKey: IconKey;
  topic: string;
  members: string;
  posts: string;
  color: string;
  bg: string;
}

export interface CommunityGroup {
  name: string;
  desc: string;
  iconKey: IconKey;
  color: string;
  members: string;
}

export interface KnowledgeTopic {
  id: number;
  iconKey: IconKey;
  title: string;
  desc: string;
  count: string;
  color: string;
  bg: string;
}

export interface CoCreationItem {
  id: number;
  type: string;
  title: string;
  publisher: string;
  target: string;
  status: string;
  statusColor: string;
  desc: string;
}

export interface CommunityAnchor {
  id: string;
  label: string;
  desc: string;
  iconKey: IconKey;
}

export interface DailyBriefItem {
  id: number;
  type: string;
  title: string;
  summary: string;
  source: string;
  date: string;
  readTime: string;
  tags: string[];
  cover: string;
  featured?: boolean;
}

export interface OpcProject {
  id: number;
  type: string;
  title: string;
  publisher: string;
  target: string;
  budget: string;
  status: string;
  statusColor: string;
  desc: string;
  tags: string[];
}

export interface JobPost {
  id: number;
  title: string;
  company: string;
  location: string;
  mode: string;
  salary: string;
  type: string;
  tags: string[];
  status: string;
  desc: string;
}

export interface CommunityShowcase {
  id: number;
  type: string;
  title: string;
  desc: string;
  meta: string;
  cover: string;
  tags: string[];
}

export type CommunityTab = PageNavTab;
