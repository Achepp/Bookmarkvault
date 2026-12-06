export type BookmarkType = "link" | "image" | "file";

export type UploadStatus =
  | "draft"
  | "uploading"
  | "processing"
  | "saved"
  | "failed"
  | "needs_attention";

export type ConnectionStatus = "connected" | "needs_reconnect" | "disconnected";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  accepted_privacy_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DriveConnection {
  id: string;
  user_id: string;
  google_account_email: string | null;
  root_folder_id: string | null;
  images_folder_id: string | null;
  files_folder_id: string | null;
  other_folder_id: string | null;
  connection_status: ConnectionStatus;
  connected_at: string | null;
  updated_at: string;
}

export interface DriveStorageQuota {
  usedBytes: number;
  limitBytes: number | null;
  usedInDriveBytes: number | null;
}

export interface Folder {
  id: string;
  user_id: string;
  name: string;
  color: string;
  icon: string;
  parent_id: string | null;
  drive_folder_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface UploadJob {
  id: string;
  user_id: string;
  bookmark_id: string;
  idempotency_key: string | null;
  status: UploadStatus;
  retry_count: number;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface Bookmark {
  id: string;
  user_id: string;
  folder_id: string | null;
  type: BookmarkType;
  title: string;
  description: string | null;
  notes: string | null;
  url: string | null;
  domain: string | null;
  source_url: string | null;
  drive_file_id: string | null;
  drive_web_view_link: string | null;
  thumbnail_reference: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  upload_status: UploadStatus;
  is_favorite: boolean;
  tags: Tag[];
  folder?: Folder | null;
  latest_upload_job?: UploadJob | null;
  local_blob_key?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type SortOrder = "newest" | "oldest" | "az";

export interface BookmarkFilter {
  type?: BookmarkType | "all";
  folderId?: string | "unfiled" | "all";
  tag?: string;
  favoriteOnly?: boolean;
  query?: string;
  dateRange?: "all" | "7d" | "30d";
  sort?: SortOrder;
}

export interface ExtractedMetadata {
  url: string;
  domain: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
}
