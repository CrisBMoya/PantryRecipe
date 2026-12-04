import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  AppSettings,
  BarcodeOriginStatus,
  ManualProductInput,
  ProductInfo,
  ScannedBarcode,
  StoredBarcodeEntry,
} from '../types/barcode';

export const SCANNED_CODES_FILENAME = 'scanned_barcodes.json';
export const APP_SETTINGS_FILENAME = 'app_settings.json';
export const DEFAULT_RECIPE_LANGUAGE = 'English';
export const PRODUCT_PHOTOS_DIR_NAME = 'product_photos';
export const THUMBNAIL_MAX_DIMENSION = 256;
export const THUMBNAIL_COMPRESSION = 0.7;

function getStorageFile(): File {
  return new File(Paths.document, SCANNED_CODES_FILENAME);
}

function getSettingsFile(): File {
  return new File(Paths.document, APP_SETTINGS_FILENAME);
}

/**
 * Loads persistent application settings (such as the target recipe language) from device storage.
 * Defaults to `{ language: 'English' }` if not yet configured.
 */
export function loadAppSettings(): AppSettings {
  try {
    const file = getSettingsFile();
    if (!file.exists) {
      const defaults: AppSettings = { language: DEFAULT_RECIPE_LANGUAGE };
      file.create({ intermediates: true, overwrite: true });
      file.write(JSON.stringify(defaults, null, 2));
      return defaults;
    }

    const rawContent = file.textSync().trim();
    if (!rawContent) {
      return { language: DEFAULT_RECIPE_LANGUAGE };
    }

    const parsed: unknown = JSON.parse(rawContent);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as AppSettings).language === 'string' &&
      (parsed as AppSettings).language.trim().length > 0
    ) {
      return {
        language: (parsed as AppSettings).language.trim(),
      };
    }

    return { language: DEFAULT_RECIPE_LANGUAGE };
  } catch {
    return { language: DEFAULT_RECIPE_LANGUAGE };
  }
}

/**
 * Persists application settings (such as the target recipe language) to device storage.
 */
export function saveAppSettings(settings: Partial<AppSettings>): AppSettings {
  const current = loadAppSettings();
  const nextLanguage =
    typeof settings.language === 'string' && settings.language.trim().length > 0
      ? settings.language.trim()
      : current.language;
  const updated: AppSettings = {
    ...current,
    language: nextLanguage,
  };

  try {
    const file = getSettingsFile();
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    file.write(JSON.stringify(updated, null, 2));
  } catch (error) {
    console.warn('Failed to write app settings to local storage file:', error);
  }

  return updated;
}

function getPhotosDirectory(): Directory {
  return new Directory(Paths.document, PRODUCT_PHOTOS_DIR_NAME);
}

function sanitizeBarcodeFilename(barcodeData: string): string {
  return barcodeData.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'unknown';
}

function writeStoredBarcodes(entries: StoredBarcodeEntry[]): string {
  const file = getStorageFile();
  try {
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    file.write(JSON.stringify(entries, null, 2));
  } catch (error) {
    console.warn('Failed to write barcode to local storage file:', error);
  }
  return file.uri;
}

function normalizeStoredEntry(item: StoredBarcodeEntry): StoredBarcodeEntry {
  const productName =
    typeof item.product_name === 'string' && item.product_name.trim()
      ? item.product_name.trim()
      : typeof item.productInfo?.product_name === 'string' &&
          item.productInfo.product_name.trim()
        ? item.productInfo.product_name.trim()
        : undefined;

  const brand =
    typeof item.brand === 'string' && item.brand.trim()
      ? item.brand.trim()
      : typeof item.productInfo?.brand === 'string' &&
          item.productInfo.brand.trim()
        ? item.productInfo.brand.trim()
        : undefined;

  const description =
    typeof item.description === 'string' && item.description.trim()
      ? item.description.trim()
      : typeof item.productInfo?.description === 'string' &&
          item.productInfo.description.trim()
        ? item.productInfo.description.trim()
        : typeof item.search_result === 'string' && item.search_result.trim()
          ? item.search_result.trim()
          : typeof item.productInfo?.search_result === 'string' &&
              item.productInfo.search_result.trim()
            ? item.productInfo.search_result.trim()
            : undefined;

  const searchResult =
    typeof item.search_result === 'string' && item.search_result.trim()
      ? item.search_result.trim()
      : typeof item.productInfo?.search_result === 'string' &&
          item.productInfo.search_result.trim()
        ? item.productInfo.search_result.trim()
        : description;

  const inExistence =
    typeof item.in_existence === 'boolean'
      ? item.in_existence
      : typeof item.productInfo?.in_existence === 'boolean'
        ? item.productInfo.in_existence
        : true;

  const productInfo: ProductInfo | undefined =
    productName !== undefined ||
    brand !== undefined ||
    description !== undefined ||
    searchResult !== undefined
      ? {
          product_name: productName ?? '',
          brand: brand ?? '',
          ...(description !== undefined ? { description } : {}),
          ...(searchResult !== undefined ? { search_result: searchResult } : {}),
          in_existence: inExistence,
        }
      : undefined;

  return {
    ...item,
    in_existence: inExistence,
    ...(productName !== undefined ? { product_name: productName } : {}),
    ...(brand !== undefined ? { brand } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(searchResult !== undefined ? { search_result: searchResult } : {}),
    ...(productInfo ? { productInfo } : {}),
  };
}

/**
 * Reads all stored barcode entries from the device's local document storage file.
 * Creates an empty storage file if one does not exist yet.
 */
export function loadStoredBarcodes(): StoredBarcodeEntry[] {
  try {
    const file = getStorageFile();
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
      file.write('[]');
      return [];
    }

    const rawContent = file.textSync().trim();
    if (!rawContent) {
      return [];
    }

    const parsed: unknown = JSON.parse(rawContent);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (item): item is StoredBarcodeEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as StoredBarcodeEntry).data === 'string'
      )
      .map(normalizeStoredEntry);
  } catch {
    return [];
  }
}

/**
 * Checks whether a scanned barcode is already present in the local file.
 * - If it already exists: marks status as 'old', sets `in_existence` to `true`, and updates scan metadata.
 * - If it does not exist: saves it to the local file with `in_existence: true` and marks status as 'new'.
 */
export function checkAndSaveBarcode(barcode: ScannedBarcode): {
  status: BarcodeOriginStatus;
  entry: StoredBarcodeEntry;
  totalSaved: number;
  fileUri: string;
} {
  const entries = loadStoredBarcodes();
  const normalizedData = barcode.data.trim();

  const existingIndex = entries.findIndex(
    (entry) => entry.data === normalizedData
  );

  let status: BarcodeOriginStatus;
  let targetEntry: StoredBarcodeEntry;

  if (existingIndex !== -1) {
    status = 'old';
    const existing = entries[existingIndex];
    const updatedProductInfo: ProductInfo | undefined = existing.productInfo
      ? {
          ...existing.productInfo,
          in_existence: true,
        }
      : undefined;
    targetEntry = {
      ...existing,
      lastScannedAt: barcode.scannedAt,
      scanCount: (existing.scanCount ?? 1) + 1,
      in_existence: true,
      ...(updatedProductInfo ? { productInfo: updatedProductInfo } : {}),
    };
    entries[existingIndex] = targetEntry;
  } else {
    status = 'new';
    targetEntry = {
      data: normalizedData,
      type: String(barcode.type),
      firstScannedAt: barcode.scannedAt,
      lastScannedAt: barcode.scannedAt,
      scanCount: 1,
      in_existence: true,
    };
    entries.push(targetEntry);
  }

  const fileUri = writeStoredBarcodes(entries);

  return {
    status,
    entry: targetEntry,
    totalSaved: entries.length,
    fileUri,
  };
}

async function generateThumbnailFileUri(sourcePhotoUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(sourcePhotoUri, {
    maxWidth: THUMBNAIL_MAX_DIMENSION,
    maxHeight: THUMBNAIL_MAX_DIMENSION,
  });
  try {
    context.resize({ width: THUMBNAIL_MAX_DIMENSION });
    const renderedImage = await context.renderAsync();
    try {
      const savedThumbnail = await renderedImage.saveAsync({
        compress: THUMBNAIL_COMPRESSION,
        format: SaveFormat.JPEG,
      });
      return savedThumbnail.uri;
    } finally {
      renderedImage.release();
    }
  } finally {
    context.release();
  }
}

/**
 * Deletes a temporary photo file (such as the full-resolution camera capture in cache)
 * once it has been analyzed by the server or is no longer needed.
 */
export function deleteTemporaryPhotoFile(photoUri?: string | null): void {
  if (!photoUri) {
    return;
  }
  try {
    const file = new File(photoUri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors for temporary photo file
  }
}

/**
 * Downsizes a captured front product photo into a small thumbnail and saves ONLY
 * the thumbnail in persistent device storage (`Paths.document/product_photos`),
 * deleting any previous stored photo for the barcode, then updates `scanned_barcodes.json`.
 * The original `sourcePhotoUri` in camera cache is kept intact until uploaded to the server
 * for product analysis and then cleaned up via `deleteTemporaryPhotoFile`.
 */
export async function saveFrontProductPhoto(
  barcodeData: string,
  sourcePhotoUri: string
): Promise<{
  savedPhotoUri: string;
  entry: StoredBarcodeEntry | null;
}> {
  const normalizedData = barcodeData.trim();
  const photosDir = getPhotosDirectory();

  if (!photosDir.exists) {
    photosDir.create({ intermediates: true, idempotent: true });
  }

  const safeCode = sanitizeBarcodeFilename(normalizedData);
  const filename = `${safeCode}_thumb_${Date.now()}.jpg`;
  const destinationFile = new File(photosDir, filename);

  let thumbnailCacheUri: string | null = null;
  try {
    thumbnailCacheUri = await generateThumbnailFileUri(sourcePhotoUri);
    const thumbnailCacheFile = new File(thumbnailCacheUri);
    if (destinationFile.exists) {
      destinationFile.delete();
    }
    await thumbnailCacheFile.copy(destinationFile);
  } finally {
    if (thumbnailCacheUri && thumbnailCacheUri !== sourcePhotoUri) {
      deleteTemporaryPhotoFile(thumbnailCacheUri);
    }
  }

  const savedPhotoUri = destinationFile.uri;
  const entries = loadStoredBarcodes();
  const existingIndex = entries.findIndex(
    (entry) => entry.data === normalizedData
  );

  let updatedEntry: StoredBarcodeEntry | null = null;
  if (existingIndex !== -1) {
    const previousPhotoUri = entries[existingIndex].frontPhotoUri;
    if (previousPhotoUri && previousPhotoUri !== savedPhotoUri) {
      deleteTemporaryPhotoFile(previousPhotoUri);
    }

    updatedEntry = {
      ...entries[existingIndex],
      frontPhotoUri: savedPhotoUri,
    };
    entries[existingIndex] = updatedEntry;
    writeStoredBarcodes(entries);
  }

  return {
    savedPhotoUri,
    entry: updatedEntry,
  };
}

/**
 * Converts any legacy full-resolution photos in `scanned_barcodes.json` into
 * small thumbnails (`_thumb_`) and deletes the original full-size files.
 */
export async function migrateStoredPhotosToThumbnails(): Promise<
  StoredBarcodeEntry[]
> {
  const entries = loadStoredBarcodes();
  let hasChanges = false;
  const photosDir = getPhotosDirectory();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const currentUri = entry.frontPhotoUri;
    if (!currentUri || currentUri.includes('_thumb_')) {
      continue;
    }

    try {
      const currentFile = new File(currentUri);
      if (!currentFile.exists) {
        continue;
      }

      if (!photosDir.exists) {
        photosDir.create({ intermediates: true, idempotent: true });
      }

      const safeCode = sanitizeBarcodeFilename(entry.data);
      const filename = `${safeCode}_thumb_${Date.now()}.jpg`;
      const destinationFile = new File(photosDir, filename);

      let thumbnailCacheUri: string | null = null;
      try {
        thumbnailCacheUri = await generateThumbnailFileUri(currentUri);
        const thumbnailCacheFile = new File(thumbnailCacheUri);
        if (destinationFile.exists) {
          destinationFile.delete();
        }
        await thumbnailCacheFile.copy(destinationFile);
      } finally {
        if (thumbnailCacheUri && thumbnailCacheUri !== currentUri) {
          deleteTemporaryPhotoFile(thumbnailCacheUri);
        }
      }

      try {
        if (currentFile.exists && currentFile.uri !== destinationFile.uri) {
          currentFile.delete();
        }
      } catch {
        // Ignore cleanup errors for legacy full-size photo
      }

      entries[i] = {
        ...entry,
        frontPhotoUri: destinationFile.uri,
      };
      hasChanges = true;
    } catch (error) {
      console.warn(
        `Failed to migrate photo for barcode ${entry.data} to thumbnail:`,
        error
      );
    }
  }

  if (hasChanges) {
    writeStoredBarcodes(entries);
  }

  return entries;
}

/**
 * Updates the stored barcode entry with extracted ProductInfo (product_name, brand, description)
 * returned by the backend server along with its existence state.
 */
export function saveProductInfoForBarcode(
  barcodeData: string,
  productInfo: ProductInfo
): StoredBarcodeEntry | null {
  const normalizedData = barcodeData.trim();
  const entries = loadStoredBarcodes();
  const existingIndex = entries.findIndex(
    (entry) => entry.data === normalizedData
  );

  if (existingIndex === -1) {
    return null;
  }

  const existing = entries[existingIndex];
  const inExistence =
    typeof productInfo.in_existence === 'boolean'
      ? productInfo.in_existence
      : typeof existing.in_existence === 'boolean'
        ? existing.in_existence
        : true;

  const normalizedSearchResult =
    typeof productInfo.search_result === 'string' &&
    productInfo.search_result.trim()
      ? productInfo.search_result.trim()
      : undefined;

  const normalizedDescription =
    typeof productInfo.description === 'string' &&
    productInfo.description.trim()
      ? productInfo.description.trim()
      : normalizedSearchResult ?? existing.description;

  const normalizedProductInfo: ProductInfo = {
    product_name: productInfo.product_name.trim(),
    brand: productInfo.brand.trim(),
    ...(normalizedDescription !== undefined
      ? { description: normalizedDescription }
      : {}),
    ...(normalizedSearchResult !== undefined
      ? { search_result: normalizedSearchResult }
      : {}),
    in_existence: inExistence,
  };

  const updatedEntry: StoredBarcodeEntry = {
    ...existing,
    in_existence: inExistence,
    product_name: normalizedProductInfo.product_name,
    brand: normalizedProductInfo.brand,
    ...(normalizedDescription !== undefined
      ? { description: normalizedDescription }
      : {}),
    ...(normalizedSearchResult !== undefined
      ? { search_result: normalizedSearchResult }
      : {}),
    productInfo: normalizedProductInfo,
  };
  entries[existingIndex] = updatedEntry;
  writeStoredBarcodes(entries);

  return updatedEntry;
}

/**
 * Updates the boolean `in_existence` status of a specific stored product entry in `scanned_barcodes.json`.
 * Returns the updated entry (if found) and the full list of stored entries.
 */
export function setStoredBarcodeExistence(
  barcodeData: string,
  inExistence: boolean
): {
  entry: StoredBarcodeEntry | null;
  entries: StoredBarcodeEntry[];
} {
  const normalizedData = barcodeData.trim();
  const entries = loadStoredBarcodes();
  const existingIndex = entries.findIndex(
    (entry) => entry.data === normalizedData
  );

  if (existingIndex === -1) {
    return {
      entry: null,
      entries,
    };
  }

  const existing = entries[existingIndex];
  const updatedProductInfo: ProductInfo | undefined = existing.productInfo
    ? {
        ...existing.productInfo,
        in_existence: inExistence,
      }
    : undefined;

  const updatedEntry: StoredBarcodeEntry = {
    ...existing,
    in_existence: inExistence,
    ...(updatedProductInfo ? { productInfo: updatedProductInfo } : {}),
  };

  entries[existingIndex] = updatedEntry;
  writeStoredBarcodes(entries);

  return {
    entry: updatedEntry,
    entries,
  };
}

/**
 * Deletes a stored product/barcode entry from `scanned_barcodes.json` and
 * cleans up its local front photo file if present.
 * Returns the remaining stored barcode entries.
 */
export function deleteStoredBarcode(barcodeData: string): StoredBarcodeEntry[] {
  const normalizedData = barcodeData.trim();
  const entries = loadStoredBarcodes();
  const targetEntry = entries.find((entry) => entry.data === normalizedData);

  if (targetEntry?.frontPhotoUri) {
    try {
      const photoFile = new File(targetEntry.frontPhotoUri);
      if (photoFile.exists) {
        photoFile.delete();
      }
    } catch (error) {
      console.warn('Failed to delete associated product photo:', error);
    }
  }

  const remainingEntries = entries.filter(
    (entry) => entry.data !== normalizedData
  );
  writeStoredBarcodes(remainingEntries);
  return remainingEntries;
}

/**
 * Adds a manually entered product (product_name, brand, description, in_existence) to `scanned_barcodes.json`.
 * Returns the newly created stored entry and the updated list of all entries.
 */
export function addManualProduct(input: ManualProductInput): {
  entry: StoredBarcodeEntry;
  entries: StoredBarcodeEntry[];
} {
  const entries = loadStoredBarcodes();
  const now = Date.now();
  const productName = input.product_name.trim();
  const brand = input.brand.trim();
  const description = input.description.trim();
  const inExistence =
    typeof input.in_existence === 'boolean' ? input.in_existence : true;

  let manualId = `MANUAL-${now}`;
  let suffix = 1;
  while (entries.some((item) => item.data === manualId)) {
    manualId = `MANUAL-${now}-${suffix}`;
    suffix += 1;
  }

  const productInfo: ProductInfo = {
    product_name: productName,
    brand,
    ...(description ? { description, search_result: description } : {}),
    in_existence: inExistence,
  };

  const newEntry: StoredBarcodeEntry = {
    data: manualId,
    type: 'manual',
    firstScannedAt: now,
    lastScannedAt: now,
    scanCount: 1,
    in_existence: inExistence,
    product_name: productName,
    brand,
    ...(description ? { description, search_result: description } : {}),
    productInfo,
  };

  entries.push(newEntry);
  writeStoredBarcodes(entries);

  return {
    entry: newEntry,
    entries,
  };
}

export interface ExportBarcodesJsonResult {
  exportedUri: string;
  filename: string;
  itemCount: number;
}

/**
 * Exports the current `scanned_barcodes.json` products database to a user-chosen
 * directory on the phone using `Directory.pickDirectoryAsync()`.
 * Returns null if the user cancels the folder picker.
 */
export async function exportStoredBarcodesJsonFile(): Promise<ExportBarcodesJsonResult | null> {
  const entries = loadStoredBarcodes();
  const jsonContent = JSON.stringify(entries, null, 2);

  // Ensure internal storage file is up to date
  writeStoredBarcodes(entries);

  let selectedDirectory: Directory;
  try {
    selectedDirectory = await Directory.pickDirectoryAsync();
  } catch (error) {
    const message =
      error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (message.includes('cancel')) {
      return null;
    }
    throw error;
  }

  let exportedFile: File;
  try {
    exportedFile = selectedDirectory.createFile(
      SCANNED_CODES_FILENAME,
      'application/json'
    );
  } catch {
    // Fallback if a file with the exact name already exists in a regular file:// directory
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const fallbackFilename = `scanned_barcodes_${timestamp}.json`;
    exportedFile = selectedDirectory.createFile(
      fallbackFilename,
      'application/json'
    );
  }

  exportedFile.write(jsonContent);

  return {
    exportedUri: exportedFile.uri,
    filename: exportedFile.name || SCANNED_CODES_FILENAME,
    itemCount: entries.length,
  };
}



