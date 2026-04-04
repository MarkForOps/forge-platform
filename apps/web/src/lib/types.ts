export interface User {
  id: string;
  email: string;
  plan: "FREE" | "CREATOR" | "PRO" | "STUDIO";
  creditsRemaining: number;
  createdAt: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  status: "PENDING" | "BUILDING" | "READY" | "PUBLISHING" | "PUBLISHED" | "FAILED" | "ARCHIVED";
  currentStage: number;
  genre?: string;
  platform: string[];
  publishStatus: "UNPUBLISHED" | "PENDING_REVIEW" | "IN_REVIEW" | "APPROVED" | "REJECTED" | "LIVE";
  assets?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStage {
  id: number;
  name: string;
  status: "pending" | "running" | "complete" | "error";
}

export interface PipelineStatus {
  stage: string;
  currentStage: number;
  totalStages: number;
  status: string;
}
