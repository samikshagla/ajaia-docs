export type ShareRole = 'viewer' | 'editor';
export type DocumentRole = 'owner' | ShareRole;
export type SourceType = 'created' | 'txt' | 'md' | 'docx';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  contentHtml: string;
  ownerId: string;
  ownerName: string;
  sourceType: SourceType;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentListItem extends DocumentRecord {
  role: DocumentRole;
}

export interface DocumentShareItem {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: ShareRole;
  createdAt: string;
}

export interface DocumentDetailResponse {
  document: DocumentRecord;
  role: DocumentRole;
  shares?: DocumentShareItem[];
}

export interface DocumentsListResponse {
  owned: DocumentListItem[];
  shared: DocumentListItem[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  message: string;
}
