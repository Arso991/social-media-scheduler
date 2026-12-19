export type Account = {
  _id: string;
  platform: string;
  handle: string;
  status: "connected" | string;
};

export type Activity = {
  actionType: "POST_PUBLISHED" | "POST_FAILED" | "AI_REPLY" | string;
  description: string;
  createdAt: string;
};

export type Post = {
  _id: string;
  user: string;
  prompt: string;
  platforms?: string[] | [];
  mediaType?: string | null;
  mediaUrl: string;
  tone: string;
  scheduledFor?: Date | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  content: string;
  // One text per network; `content` is what a network without one publishes
  variants?: Record<string, string>;
  status?: "draft" | "scheduled" | "publishing" | "published" | "failed" | string | null;
  publishedAt?: Date | string;
  error?: string;
  campaign?: string;
  // AI generations: suggestions for the image picker, and why the image failed
  imagePrompt?: string;
  imageKeywords?: string;
  imageError?: string;
  // AI generations: the posts scheduled from it, one per network when each
  // has its own date (deleted ones are left out)
  posts?: PostSummary[];
  // AI generations: an image imported for a single network
  mediaByPlatform?: Record<string, string>;
  campaignPhase?: "teasing" | "value" | "proof" | "cta" | string;
};

export type PostSummary = Pick<
  Post,
  "_id" | "content" | "variants" | "platforms" | "status" | "scheduledFor" | "publishedAt" | "mediaUrl" | "mediaType"
>;

export type Campaign = {
  _id: string;
  title: string;
  topic: string;
  tone?: string;
  platforms: string[];
  startDate: string;
  endDate: string;
  createdAt: string;
  // Number of posts at each status (list only)
  counts?: Record<string, number>;
};

// Today's AI quota, from GET /api/usage
export type AIUsage = {
  resetsAt: string;
  text: { used: number; limit: number };
  image: { used: number; limit: number };
};

// Statistics: a post's figures on one network (null: not known yet)
export type PostMetrics = {
  views: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type StatsNetwork = "facebook" | "instagram";

export type StatsPost = {
  _id: string;
  content: string;
  mediaUrl?: string;
  mediaType?: string;
  publishedAt: string;
  tone?: string;
  networks: { platform: StatsNetwork; metrics: PostMetrics | null; metricsAt?: string }[];
};

export type WebItem = { title: string; url: string; source: string; why: string };

// The week's veille, as GET /api/veille returns it when ready
export type Veille = {
  status: "ready";
  week: string;
  webMissing: boolean;
  summary: string;
  tips: string[];
  webItems: WebItem[];
  ideas: string[];
  style: string;
  sources: { title: string; url: string }[];
};
