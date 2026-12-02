import { BarcodeType } from 'expo-camera';

export type BarcodeOriginStatus = 'new' | 'old';

export interface ProductInfo {
  product_name: string;
  brand: string;
  description?: string;
  search_result?: string;
  in_existence?: boolean;
}

export interface ManualProductInput {
  product_name: string;
  brand: string;
  description: string;
  in_existence?: boolean;
}

export interface ScannedBarcode {
  type: BarcodeType | string;
  data: string;
  scannedAt: number;
  status?: BarcodeOriginStatus;
  in_existence?: boolean;
  frontPhotoUri?: string;
  product_name?: string;
  brand?: string;
  description?: string;
  search_result?: string;
  productInfo?: ProductInfo;
}

export interface StoredBarcodeEntry {
  data: string;
  type: string;
  firstScannedAt: number;
  lastScannedAt: number;
  scanCount: number;
  in_existence: boolean;
  frontPhotoUri?: string;
  product_name?: string;
  brand?: string;
  description?: string;
  search_result?: string;
  productInfo?: ProductInfo;
}

export interface ScannedBarcodesSyncResponse {
  status: string;
  received_count: number;
  items: StoredBarcodeEntry[];
  user_instructions?: string | null;
  language?: string | null;
  recipe_suggestion?: string;
  recipe_suggestions?: string[];
}

export const SUPPORTED_RECIPE_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Italian',
  'Portuguese',
  'Japanese',
  'Chinese',
] as const;

export type RecipeLanguage = (typeof SUPPORTED_RECIPE_LANGUAGES)[number] | string;

export interface AppSettings {
  language: string;
}

export interface BarcodeScannerConfig {
  /**
   * Number of identical consecutive frames required to confirm a scan.
   * Defaults to 3.
   */
  requiredConsecutiveReads?: number;
  /**
   * Maximum time window (in ms) allowed between consecutive reads.
   * Defaults to 1200ms.
   */
  consensusTimeoutMs?: number;
  /**
   * Barcode types to scan. Defaults to SUPPORTED_BARCODE_TYPES.
   */
  barcodeTypes?: BarcodeType[];
  /**
   * Optional override for the backend server base URL (e.g. "http://192.168.1.50:8000").
   */
  serverBaseUrl?: string;
}
