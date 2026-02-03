export enum NodeType {
  ROOT = 'ROOT',
  SUSPECT = 'SUSPECT',
  EVIDENCE = 'EVIDENCE',
  LEAD = 'LEAD',
  LOCATION = 'LOCATION',
  NOTE = 'NOTE',
  PROCESS = 'PROCESS',
  DECISION = 'DECISION',
  DATABASE = 'DATABASE',
  START_END = 'START_END'
}

export enum NodeShape {
  ROUNDED = 'ROUNDED',
  RECTANGLE = 'RECTANGLE',
  DIAMOND = 'DIAMOND',
  CYLINDER = 'CYLINDER',
  CIRCLE = 'CIRCLE'
}

export enum LayoutMode {
  MINDMAP = 'MINDMAP',
  FREEFORM = 'FREEFORM'
}

export enum InvestigationStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  DISPROVEN = 'DISPROVEN'
}

export enum ConfidenceLevel {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW'
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64
  type: 'image' | 'pdf' | 'audio' | 'text';
}

export interface Comment {
  id: string;
  text: string;
  author: string;
  timestamp: number;
  likes: number;
}

export interface NodeData {
  id: string;
  parentId: string | null;
  text: string;
  type: NodeType;
  shape: NodeShape;
  notes?: string;
  attachments?: Attachment[];
  comments?: Comment[];
  isExpanded?: boolean;
  x?: number; // Manual X
  y?: number; // Manual Y
  
  // New Investigation Fields
  status: InvestigationStatus;
  confidence: ConfidenceLevel;
  date?: string; // ISO Date string for timeline
}

export interface Edge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface TreeLayoutNode {
  data: NodeData;
  x: number;
  y: number;
  children?: TreeLayoutNode[];
  parent?: TreeLayoutNode;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface ProjectMetadata {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  nodeCount: number;
  thumbnail?: string;
}

export interface ProjectData {
  nodes: NodeData[];
  edges: Edge[];
  layoutMode: LayoutMode;
  chatHistory: ChatMessage[];
}
