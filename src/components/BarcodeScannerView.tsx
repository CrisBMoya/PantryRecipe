import { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  Image,
  ActivityIndicator,
  Modal,
  FlatList,
  ScrollView,
  BackHandler,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import {
  BarcodeScannerConfig,
  ScannedBarcode,
  StoredBarcodeEntry,
  SUPPORTED_RECIPE_LANGUAGES,
} from '../types/barcode';
import { SUPPORTED_BARCODE_TYPES } from '../utils/barcodeValidator';
import {
  DEFAULT_RECIPE_LANGUAGE,
  exportStoredBarcodesJsonFile,
  loadAppSettings,
  saveAppSettings,
  SCANNED_CODES_FILENAME,
} from '../utils/barcodeStorage';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { MarkdownText } from './MarkdownText';

export interface BarcodeScannerViewProps {
  /**
   * Optional callback fired as soon as a barcode passes checksum and multi-frame consensus,
   * and again when a front product photo is captured and saved.
   */
  onScanned?: (barcode: ScannedBarcode) => void;
  /**
   * Optional scanner precision & symbology configuration.
   */
  config?: BarcodeScannerConfig;
}

export function BarcodeScannerView({
  onScanned,
  config,
}: BarcodeScannerViewProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [isTakingPhoto, setIsTakingPhoto] = useState<boolean>(false);
  const [isRetakingPhoto, setIsRetakingPhoto] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isSavedModalVisible, setIsSavedModalVisible] =
    useState<boolean>(false);
  const [isRecipeModalVisible, setIsRecipeModalVisible] =
    useState<boolean>(false);
  const [isSendOptionsModalVisible, setIsSendOptionsModalVisible] =
    useState<boolean>(false);
  const [isSelectProductsModalVisible, setIsSelectProductsModalVisible] =
    useState<boolean>(false);
  const [isAddManualModalVisible, setIsAddManualModalVisible] =
    useState<boolean>(false);
  const [isSettingsModalVisible, setIsSettingsModalVisible] =
    useState<boolean>(false);
  const [recipeLanguage, setRecipeLanguage] = useState<string>(
    () => loadAppSettings().language || DEFAULT_RECIPE_LANGUAGE
  );
  const [customLanguageInput, setCustomLanguageInput] = useState<string>('');
  const [isExportingJson, setIsExportingJson] = useState<boolean>(false);
  const [exportJsonSuccess, setExportJsonSuccess] = useState<string | null>(
    null
  );
  const [exportJsonError, setExportJsonError] = useState<string | null>(null);
  const [manualProductName, setManualProductName] = useState<string>('');
  const [manualProductBrand, setManualProductBrand] = useState<string>('');
  const [manualProductDescription, setManualProductDescription] =
    useState<string>('');
  const [manualFormError, setManualFormError] = useState<string | null>(null);
  const [recipeInstructions, setRecipeInstructions] = useState<string>('');
  const [lastSentInstructions, setLastSentInstructions] = useState<
    string | null
  >(null);
  const [lastSentLanguage, setLastSentLanguage] = useState<string | null>(null);
  const [selectedBarcodeIds, setSelectedBarcodeIds] = useState<string[]>([]);
  const [lastSentCount, setLastSentCount] = useState<number | null>(null);
  const [activeRecipeIndex, setActiveRecipeIndex] = useState<number>(0);
  const [copiedRecipeIndex, setCopiedRecipeIndex] = useState<number | null>(
    null
  );
  const [previewCardWidth, setPreviewCardWidth] = useState<number>(0);
  const { width: windowWidth } = useWindowDimensions();
  const modalRecipeListRef = useRef<FlatList<string>>(null);
  const previewRecipeListRef = useRef<FlatList<string>>(null);
  const copyFeedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const {
    isScanning,
    scannedResult,
    verifyingProgress,
    requiredReads,
    isUploadingPhoto,
    uploadError,
    isSendingBarcodes,
    sendBarcodesError,
    sendBarcodesSuccessMessage,
    recipeSuggestion,
    recipeSuggestions,
    storedBarcodes,
    handleBarcodeScanned,
    startScanning,
    resetScanner,
    attachFrontPhoto,
    uploadFrontPhoto,
    sendStoredBarcodesToServer,
    refreshStoredBarcodes,
    removeStoredBarcode,
    setBarcodeExistence,
    createManualProduct,
  } = useBarcodeScanner(config, onScanned);

  const displayedRecipes =
    recipeSuggestions.length > 0
      ? recipeSuggestions
      : recipeSuggestion
        ? [recipeSuggestion]
        : [];

  const barcodeTypes = (
    config?.barcodeTypes ?? SUPPORTED_BARCODE_TYPES
  ).filter((type) => type !== 'qr');

  const isAwaitingFrontPhoto =
    scannedResult !== null &&
    ((scannedResult.status === 'new' && !scannedResult.frontPhotoUri) ||
      isRetakingPhoto);

  const isCameraActive =
    (isScanning && !scannedResult) || isAwaitingFrontPhoto;

  const scannedProductName =
    scannedResult?.product_name ?? scannedResult?.productInfo?.product_name;
  const scannedProductBrand =
    scannedResult?.brand ?? scannedResult?.productInfo?.brand;
  const scannedSearchResult =
    scannedResult?.search_result ?? scannedResult?.productInfo?.search_result;
  const hasScannedProductInfo = Boolean(
    scannedProductName || scannedProductBrand || scannedSearchResult
  );

  const handleStartScanning = async () => {
    setPhotoError(null);
    setIsRetakingPhoto(false);
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        return;
      }
    }
    startScanning();
  };

  const handleBackToHome = () => {
    setPhotoError(null);
    setIsRetakingPhoto(false);
    resetScanner();
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (isSettingsModalVisible) {
          setIsSettingsModalVisible(false);
          return true;
        }
        if (isAddManualModalVisible) {
          setIsAddManualModalVisible(false);
          return true;
        }
        if (isRecipeModalVisible) {
          setIsRecipeModalVisible(false);
          return true;
        }
        if (isSelectProductsModalVisible) {
          setIsSelectProductsModalVisible(false);
          return true;
        }
        if (isSendOptionsModalVisible) {
          setIsSendOptionsModalVisible(false);
          return true;
        }
        if (isSavedModalVisible) {
          setIsSavedModalVisible(false);
          return true;
        }
        if (isRetakingPhoto) {
          setIsRetakingPhoto(false);
          return true;
        }
        if (scannedResult || isScanning) {
          setPhotoError(null);
          setIsRetakingPhoto(false);
          resetScanner();
          return true;
        }
        return false;
      }
    );
    return () => subscription.remove();
  }, [
    isSettingsModalVisible,
    isAddManualModalVisible,
    isRecipeModalVisible,
    isSelectProductsModalVisible,
    isSendOptionsModalVisible,
    isSavedModalVisible,
    isRetakingPhoto,
    scannedResult,
    isScanning,
    resetScanner,
  ]);

  const handleOpenSettingsModal = () => {
    refreshStoredBarcodes();
    const latestSettings = loadAppSettings();
    const currentLang = latestSettings.language || DEFAULT_RECIPE_LANGUAGE;
    setRecipeLanguage(currentLang);
    const isPreset = (SUPPORTED_RECIPE_LANGUAGES as readonly string[]).some(
      (lang) => lang.toLowerCase() === currentLang.toLowerCase()
    );
    setCustomLanguageInput(isPreset ? '' : currentLang);
    setExportJsonSuccess(null);
    setExportJsonError(null);
    setIsSettingsModalVisible(true);
  };

  const handleExportProductsJson = async () => {
    if (isExportingJson) {
      return;
    }
    setIsExportingJson(true);
    setExportJsonSuccess(null);
    setExportJsonError(null);
    try {
      const result = await exportStoredBarcodesJsonFile();
      if (result) {
        setExportJsonSuccess(
          `Saved ${result.filename} (${result.itemCount} ${
            result.itemCount === 1 ? 'product' : 'products'
          }) to phone.`
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : `Failed to export ${SCANNED_CODES_FILENAME} to phone.`;
      setExportJsonError(message);
    } finally {
      setIsExportingJson(false);
    }
  };

  const handleSelectLanguage = (language: string) => {
    const trimmed = language.trim();
    if (!trimmed) {
      return;
    }
    const updated = saveAppSettings({ language: trimmed });
    setRecipeLanguage(updated.language);
  };

  const handleSaveCustomLanguage = () => {
    const trimmed = customLanguageInput.trim();
    if (!trimmed) {
      return;
    }
    const updated = saveAppSettings({ language: trimmed });
    setRecipeLanguage(updated.language);
  };

  const handleOpenAddManualModal = () => {
    setManualProductName('');
    setManualProductBrand('');
    setManualProductDescription('');
    setManualFormError(null);
    setIsAddManualModalVisible(true);
  };

  const handleCloseAddManualModal = () => {
    setManualFormError(null);
    setIsAddManualModalVisible(false);
  };

  const handleSaveManualProduct = () => {
    const trimmedName = manualProductName.trim();
    const trimmedBrand = manualProductBrand.trim();
    const trimmedDescription = manualProductDescription.trim();

    if (!trimmedName) {
      setManualFormError('Please enter a product name.');
      return;
    }

    if (!trimmedBrand) {
      setManualFormError('Please enter a product brand.');
      return;
    }

    if (!trimmedDescription) {
      setManualFormError('Please enter a product description.');
      return;
    }

    const newEntry = createManualProduct({
      product_name: trimmedName,
      brand: trimmedBrand,
      description: trimmedDescription,
    });
    setSelectedBarcodeIds((prev) =>
      prev.includes(newEntry.data) ? prev : [...prev, newEntry.data]
    );
    setManualProductName('');
    setManualProductBrand('');
    setManualProductDescription('');
    setManualFormError(null);
    setIsAddManualModalVisible(false);
  };

  const handlePressSendBarcodesButton = () => {
    const latest = refreshStoredBarcodes();
    if (latest.length === 0) {
      void handleSendBarcodesForRecipe();
      return;
    }
    setIsSendOptionsModalVisible(true);
  };

  const handleSendAllProducts = async () => {
    setIsSendOptionsModalVisible(false);
    await handleSendBarcodesForRecipe();
  };

  const handleOpenSelectProductsModal = () => {
    const latest = refreshStoredBarcodes();
    const inExistenceIds = latest
      .filter((entry) => entry.in_existence !== false)
      .map((entry) => entry.data);
    setSelectedBarcodeIds((prev) => {
      const validPrev = prev.filter((id) =>
        latest.some((entry) => entry.data === id)
      );
      return validPrev.length > 0
        ? validPrev
        : inExistenceIds.length > 0
          ? inExistenceIds
          : latest.map((entry) => entry.data);
    });
    setIsSendOptionsModalVisible(false);
    setIsSelectProductsModalVisible(true);
  };

  const handleToggleProductSelection = (barcodeData: string) => {
    setSelectedBarcodeIds((prev) =>
      prev.includes(barcodeData)
        ? prev.filter((id) => id !== barcodeData)
        : [...prev, barcodeData]
    );
  };

  const handleSelectAllProducts = () => {
    setSelectedBarcodeIds(storedBarcodes.map((entry) => entry.data));
  };

  const handleSelectInExistenceProducts = () => {
    setSelectedBarcodeIds(
      storedBarcodes
        .filter((entry) => entry.in_existence !== false)
        .map((entry) => entry.data)
    );
  };

  const handleClearProductSelection = () => {
    setSelectedBarcodeIds([]);
  };

  const handleToggleBarcodeExistence = (
    barcodeData: string,
    currentInExistence: boolean
  ) => {
    setBarcodeExistence(barcodeData, !currentInExistence);
  };

  const handleSendSelectedProducts = async () => {
    const selectedEntries = storedBarcodes.filter((entry) =>
      selectedBarcodeIds.includes(entry.data)
    );
    if (selectedEntries.length === 0) {
      return;
    }
    setIsSelectProductsModalVisible(false);
    await handleSendBarcodesForRecipe(selectedEntries);
  };

  const handleSendBarcodesForRecipe = async (
    selectedEntries?: StoredBarcodeEntry[]
  ) => {
    const normalizedInstructions =
      recipeInstructions.trim().length > 0 ? recipeInstructions.trim() : null;
    const activeLanguage =
      recipeLanguage.trim() ||
      loadAppSettings().language ||
      DEFAULT_RECIPE_LANGUAGE;
    const response = await sendStoredBarcodesToServer(
      selectedEntries,
      normalizedInstructions,
      activeLanguage
    );
    if (response) {
      setLastSentCount(response.received_count);
      setLastSentInstructions(
        response.user_instructions ?? normalizedInstructions
      );
      setLastSentLanguage(response.language ?? activeLanguage);
      setActiveRecipeIndex(0);
    }
    if (
      (response?.recipe_suggestions &&
        response.recipe_suggestions.length > 0) ||
      response?.recipe_suggestion
    ) {
      setIsRecipeModalVisible(true);
    }
  };

  useEffect(() => {
    return () => {
      if (copyFeedbackTimeoutRef.current) {
        clearTimeout(copyFeedbackTimeoutRef.current);
      }
    };
  }, []);

  const handleCopyRecipeToClipboard = async (
    recipeContent: string,
    index: number
  ) => {
    if (!recipeContent) {
      return;
    }
    try {
      await Clipboard.setStringAsync(recipeContent);
      setCopiedRecipeIndex(index);
      if (copyFeedbackTimeoutRef.current) {
        clearTimeout(copyFeedbackTimeoutRef.current);
      }
      copyFeedbackTimeoutRef.current = setTimeout(() => {
        setCopiedRecipeIndex((prev) => (prev === index ? null : prev));
      }, 2200);
    } catch (error) {
      console.warn('Failed to copy recipe to clipboard:', error);
    }
  };

  const handleGoToRecipeIndex = (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= displayedRecipes.length) {
      return;
    }
    setActiveRecipeIndex(targetIndex);
    modalRecipeListRef.current?.scrollToIndex({
      index: targetIndex,
      animated: true,
    });
    if (previewCardWidth > 0) {
      previewRecipeListRef.current?.scrollToIndex({
        index: targetIndex,
        animated: true,
      });
    }
  };

  const handleModalRecipeScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const layoutWidth = event.nativeEvent.layoutMeasurement.width || windowWidth;
    if (layoutWidth <= 0) return;
    const nextIndex = Math.round(
      event.nativeEvent.contentOffset.x / layoutWidth
    );
    const clampedIndex = Math.max(
      0,
      Math.min(displayedRecipes.length - 1, nextIndex)
    );
    if (clampedIndex !== activeRecipeIndex) {
      setActiveRecipeIndex(clampedIndex);
      if (previewCardWidth > 0) {
        previewRecipeListRef.current?.scrollToIndex({
          index: clampedIndex,
          animated: false,
        });
      }
    }
  };

  const handlePreviewRecipeScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const layoutWidth =
      event.nativeEvent.layoutMeasurement.width || previewCardWidth;
    if (layoutWidth <= 0) return;
    const nextIndex = Math.round(
      event.nativeEvent.contentOffset.x / layoutWidth
    );
    const clampedIndex = Math.max(
      0,
      Math.min(displayedRecipes.length - 1, nextIndex)
    );
    if (clampedIndex !== activeRecipeIndex) {
      setActiveRecipeIndex(clampedIndex);
    }
  };

  const handleOpenSavedModal = () => {
    refreshStoredBarcodes();
    setIsSavedModalVisible(true);
  };

  const handleDeleteBarcode = (barcodeData: string) => {
    removeStoredBarcode(barcodeData);
    setSelectedBarcodeIds((prev) => prev.filter((id) => id !== barcodeData));
  };

  const handleCaptureFrontPhoto = async () => {
    if (!cameraRef.current || isTakingPhoto || !scannedResult) {
      return;
    }

    setPhotoError(null);
    setIsTakingPhoto(true);
    try {
      const captured = await cameraRef.current.takePictureAsync({
        quality: 0.85,
      });

      if (!captured?.uri) {
        setPhotoError('Could not capture photo. Please try again.');
        return;
      }

      const savedUri = await attachFrontPhoto(captured.uri);
      if (!savedUri) {
        setPhotoError('Failed to save photo thumbnail to device storage.');
        return;
      }

      setIsRetakingPhoto(false);
    } catch (error) {
      console.warn('Error capturing front product photo:', error);
      setPhotoError('Error taking photo. Please hold steady and try again.');
    } finally {
      setIsTakingPhoto(false);
    }
  };

  const renderSavedItem = ({ item }: { item: StoredBarcodeEntry }) => {
    const productName =
      item.product_name ?? item.productInfo?.product_name ?? 'Not extracted yet';
    const brandName =
      item.brand ?? item.productInfo?.brand ?? 'Not extracted yet';
    const descriptionOrSearch =
      item.description ??
      item.productInfo?.description ??
      item.search_result ??
      item.productInfo?.search_result;
    const isManual = item.type === 'manual';
    const inExistence = item.in_existence !== false;

    return (
      <View
        style={[
          styles.savedItemCard,
          !inExistence ? styles.savedItemCardOutOfExistence : null,
        ]}
      >
        <View style={styles.savedItemTopRow}>
          {item.frontPhotoUri ? (
            <Image
              source={{ uri: item.frontPhotoUri }}
              style={styles.savedItemThumbnail}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.savedItemPlaceholderThumb}>
              <Text style={styles.savedItemPlaceholderText}>
                {isManual ? 'MANUAL' : 'NO PHOTO'}
              </Text>
            </View>
          )}

          <View style={styles.savedItemDetails}>
            <Text style={styles.savedItemProductName} numberOfLines={2}>
              {productName}
            </Text>
            <Text style={styles.savedItemBrand} numberOfLines={1}>
              Brand: {brandName}
            </Text>
            <View style={styles.savedItemBarcodeRow}>
              <Text style={styles.savedItemBarcodeData} selectable>
                {item.data}
              </Text>
              <View style={styles.savedItemTypeBadge}>
                <Text style={styles.savedItemTypeText}>
                  {item.type.toUpperCase()}
                </Text>
              </View>
              <View
                style={[
                  styles.existenceBadge,
                  inExistence
                    ? styles.existenceBadgeTrue
                    : styles.existenceBadgeFalse,
                ]}
              >
                <Text
                  style={[
                    styles.existenceBadgeText,
                    inExistence
                      ? styles.existenceBadgeTextTrue
                      : styles.existenceBadgeTextFalse,
                  ]}
                >
                  {inExistence
                    ? 'IN EXISTENCE'
                    : 'NO EXISTENCE'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {descriptionOrSearch ? (
          <View style={styles.savedItemSearchSection}>
            <Text style={styles.savedItemSearchLabel}>
              {isManual ? 'PRODUCT DESCRIPTION' : 'DESCRIPTION / WEB DETAILS'}
            </Text>
            <Text style={styles.savedItemSearchText} numberOfLines={4}>
              {descriptionOrSearch}
            </Text>
          </View>
        ) : null}

        <View style={styles.savedItemFooterRow}>
          <Text style={styles.savedItemMetaText}>
            {isManual ? 'Added manually' : `Scanned ${item.scanCount ?? 1}x`}
          </Text>
          <View style={styles.savedItemActionsRow}>
            <TouchableOpacity
              style={[
                styles.existenceToggleButton,
                inExistence
                  ? styles.existenceToggleSetFalseButton
                  : styles.existenceToggleSetTrueButton,
              ]}
              onPress={() => handleToggleBarcodeExistence(item.data, inExistence)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.existenceToggleButtonText,
                  inExistence
                    ? styles.existenceToggleSetFalseText
                    : styles.existenceToggleSetTrueText,
                ]}
              >
                {inExistence
                  ? 'Mark No Existence'
                  : 'Mark In Existence'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.deleteItemButton}
              onPress={() => handleDeleteBarcode(item.data)}
              activeOpacity={0.8}
            >
              <Text style={styles.deleteItemButtonText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const renderSelectableItem = ({ item }: { item: StoredBarcodeEntry }) => {
    const productName =
      item.product_name ?? item.productInfo?.product_name ?? 'Not extracted yet';
    const brandName =
      item.brand ?? item.productInfo?.brand ?? 'Not extracted yet';
    const descriptionText =
      item.description ??
      item.productInfo?.description ??
      item.search_result ??
      item.productInfo?.search_result;
    const isManual = item.type === 'manual';
    const isSelected = selectedBarcodeIds.includes(item.data);
    const inExistence = item.in_existence !== false;

    return (
      <TouchableOpacity
        style={[
          styles.selectableItemCard,
          isSelected ? styles.selectableItemCardSelected : null,
        ]}
        onPress={() => handleToggleProductSelection(item.data)}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.checkboxBox,
            isSelected ? styles.checkboxBoxSelected : null,
          ]}
        >
          {isSelected && <Text style={styles.checkboxCheckmark}>✓</Text>}
        </View>

        {item.frontPhotoUri ? (
          <Image
            source={{ uri: item.frontPhotoUri }}
            style={styles.selectableItemThumbnail}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.selectableItemPlaceholderThumb}>
            <Text style={styles.savedItemPlaceholderText}>
              {isManual ? 'MANUAL' : 'NO PHOTO'}
            </Text>
          </View>
        )}

        <View style={styles.savedItemDetails}>
          <Text style={styles.savedItemProductName} numberOfLines={2}>
            {productName}
          </Text>
          <Text style={styles.savedItemBrand} numberOfLines={1}>
            Brand: {brandName}
          </Text>
          {descriptionText ? (
            <Text style={styles.selectableItemDescription} numberOfLines={1}>
              {descriptionText}
            </Text>
          ) : null}
          <View style={styles.savedItemBarcodeRow}>
            <Text style={styles.savedItemBarcodeData}>{item.data}</Text>
            <View style={styles.savedItemTypeBadge}>
              <Text style={styles.savedItemTypeText}>
                {item.type.toUpperCase()}
              </Text>
            </View>
            <View
              style={[
                styles.existenceBadge,
                inExistence
                  ? styles.existenceBadgeTrue
                  : styles.existenceBadgeFalse,
              ]}
            >
              <Text
                style={[
                  styles.existenceBadgeText,
                  inExistence
                    ? styles.existenceBadgeTextTrue
                    : styles.existenceBadgeTextFalse,
                ]}
              >
                {inExistence ? 'IN EXISTENCE' : 'NO EXISTENCE'}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (isCameraActive && !permission) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.infoText}>Checking camera permissions...</Text>
      </View>
    );
  }

  if (isCameraActive && !permission?.granted) {
    return (
      <SafeAreaView style={styles.centeredContainer}>
        <View style={styles.permissionCard}>
          <Text style={styles.title}>Camera Access Needed</Text>
          <Text style={styles.subtitle}>
            We need permission to use your camera to scan barcodes and take product photos.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={requestPermission}
            activeOpacity={0.8}
          >
            <Text style={styles.primaryButtonText}>Grant Camera Permission</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.secondaryButton, { marginTop: 10 }]}
            onPress={handleBackToHome}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonText}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {isCameraActive && (
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="back"
          autofocus="on"
          onBarcodeScanned={
            isScanning && !scannedResult ? handleBarcodeScanned : undefined
          }
          barcodeScannerSettings={{
            barcodeTypes,
          }}
        />
      )}

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerSpacer} />
            <Text style={styles.headerTitle}>
              {isAwaitingFrontPhoto ? 'Front Product Photo' : 'Barcode Scanner'}
            </Text>
            <TouchableOpacity
              style={styles.settingsGearButton}
              onPress={handleOpenSettingsModal}
              activeOpacity={0.75}
              accessibilityLabel="Configuration and Settings"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.settingsGearIcon}>⚙️</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.headerSubtitle}>
            {isAwaitingFrontPhoto
              ? 'New barcode detected — frame the front of the product and take a photo'
              : scannedResult
                ? 'Barcode verified!'
                : !isScanning
                  ? 'Press the button below to scan a barcode'
                  : verifyingProgress > 0
                    ? `Verifying barcode (${verifyingProgress}/${requiredReads})...`
                    : 'Hold steady over a barcode'}
          </Text>
        </View>

        {isCameraActive && (
          <View style={styles.reticleContainer} pointerEvents="none">
            <View
              style={[
                styles.reticle,
                isAwaitingFrontPhoto ? styles.reticlePhotoFrame : null,
                isScanning && verifyingProgress > 0 && !scannedResult
                  ? styles.reticleVerifying
                  : null,
              ]}
            />
          </View>
        )}

        <View style={styles.footer}>
          {scannedResult ? (
            <View style={styles.resultCard}>
              <View style={styles.resultHeaderRow}>
                <Text style={styles.resultLabel}>
                  VERIFIED BARCODE ({scannedResult.type.toUpperCase()})
                </Text>
                <View style={styles.resultHeaderBadgesRow}>
                  {scannedResult.status && (
                    <View
                      style={[
                        styles.statusBadge,
                        scannedResult.status === 'new'
                          ? styles.statusBadgeNew
                          : styles.statusBadgeOld,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          scannedResult.status === 'new'
                            ? styles.statusBadgeTextNew
                            : styles.statusBadgeTextOld,
                        ]}
                      >
                        {scannedResult.status === 'new'
                          ? 'NEW CODE'
                          : 'OLD CODE'}
                      </Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.existenceBadge,
                      scannedResult.in_existence !== false
                        ? styles.existenceBadgeTrue
                        : styles.existenceBadgeFalse,
                    ]}
                  >
                    <Text
                      style={[
                        styles.existenceBadgeText,
                        scannedResult.in_existence !== false
                          ? styles.existenceBadgeTextTrue
                          : styles.existenceBadgeTextFalse,
                      ]}
                    >
                      {scannedResult.in_existence !== false
                        ? 'EXISTENCE: TRUE'
                        : 'EXISTENCE: FALSE'}
                    </Text>
                  </View>
                </View>
              </View>
              <Text style={styles.resultData} selectable>
                {scannedResult.data}
              </Text>

              {isAwaitingFrontPhoto ? (
                <View style={styles.photoPromptSection}>
                  <View style={styles.photoPromptBanner}>
                    <Text style={styles.photoPromptTitle}>
                      Front product photo required
                    </Text>
                    <Text style={styles.photoPromptSubtitle}>
                      Please take a clear photo of the front of the product. It will be saved on your device and sent to the server for product extraction.
                    </Text>
                  </View>

                  {photoError && (
                    <Text style={styles.errorText}>{photoError}</Text>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.photoCaptureButton,
                      isTakingPhoto ? styles.buttonDisabled : null,
                    ]}
                    onPress={handleCaptureFrontPhoto}
                    disabled={isTakingPhoto}
                    activeOpacity={0.8}
                  >
                    {isTakingPhoto ? (
                      <View style={styles.buttonLoadingRow}>
                        <ActivityIndicator color="#FFFFFF" size="small" />
                        <Text style={styles.primaryButtonText}>
                          Saving Photo...
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.primaryButtonText}>
                        Take Front Product Photo
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={
                      isRetakingPhoto
                        ? () => setIsRetakingPhoto(false)
                        : handleBackToHome
                    }
                    disabled={isTakingPhoto}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.secondaryButtonText}>
                      {isRetakingPhoto ? 'Cancel' : 'Back'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {scannedResult.status && (
                    <Text style={styles.storageMessage}>
                      {scannedResult.status === 'new'
                        ? isUploadingPhoto
                          ? 'New code — sending front product photo to server...'
                          : hasScannedProductInfo
                            ? 'New code — product details extracted from server (Existence: True).'
                            : 'New code — barcode and front product photo saved (Existence: True).'
                        : 'Old code — registered with existence True in local file.'}
                    </Text>
                  )}

                  {scannedResult.frontPhotoUri && (
                    <View style={styles.savedPhotoContainer}>
                      <Image
                        source={{ uri: scannedResult.frontPhotoUri }}
                        style={styles.savedPhotoThumbnail}
                        resizeMode="cover"
                      />
                      <View style={styles.savedPhotoInfo}>
                        <Text style={styles.savedPhotoTitle}>
                          Front Product Photo Saved
                        </Text>
                        <Text
                          style={styles.savedPhotoUri}
                          numberOfLines={1}
                          ellipsizeMode="middle"
                        >
                          {scannedResult.frontPhotoUri}
                        </Text>
                        <View style={styles.photoActionLinksRow}>
                          <TouchableOpacity
                            onPress={() => {
                              setPhotoError(null);
                              setIsRetakingPhoto(true);
                            }}
                            disabled={isUploadingPhoto}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.retakeLinkText}>
                              Retake Front Photo
                            </Text>
                          </TouchableOpacity>
                          {!isUploadingPhoto && !hasScannedProductInfo && (
                            <TouchableOpacity
                              onPress={() => void uploadFrontPhoto()}
                              activeOpacity={0.8}
                            >
                              <Text style={styles.retryUploadLinkText}>
                                {uploadError ? 'Retry Upload' : 'Send to Server'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  )}

                  {isUploadingPhoto && (
                    <View style={styles.uploadingBanner}>
                      <ActivityIndicator color="#38BDF8" size="small" />
                      <Text style={styles.uploadingBannerText}>
                        Analyzing product photo on server...
                      </Text>
                    </View>
                  )}

                  {uploadError && !isUploadingPhoto && (
                    <View style={styles.uploadErrorContainer}>
                      <Text style={styles.errorText}>
                        Server upload failed: {uploadError}
                      </Text>
                    </View>
                  )}

                  {hasScannedProductInfo && (
                    <View style={styles.productInfoCard}>
                      <Text style={styles.productInfoLabel}>
                        EXTRACTED PRODUCT INFO
                      </Text>
                      <Text style={styles.productInfoName}>
                        {scannedProductName || 'Unknown Product'}
                      </Text>
                      <Text style={styles.productInfoBrand}>
                        Brand: {scannedProductBrand || 'Unknown Brand'}
                      </Text>
                      {scannedSearchResult ? (
                        <Text
                          style={styles.productInfoSearchResult}
                          numberOfLines={4}
                        >
                          {scannedSearchResult}
                        </Text>
                      ) : null}
                    </View>
                  )}

                  <View style={styles.resultActionButtons}>
                    <TouchableOpacity
                      style={[
                        styles.primaryButton,
                        isUploadingPhoto ? styles.buttonDisabled : null,
                      ]}
                      onPress={handleBackToHome}
                      disabled={isUploadingPhoto}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.primaryButtonText}>Back</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.resultExistenceButton,
                        scannedResult.in_existence !== false
                          ? styles.existenceToggleSetFalseButton
                          : styles.existenceToggleSetTrueButton,
                        isUploadingPhoto ? styles.buttonDisabled : null,
                      ]}
                      onPress={() =>
                        handleToggleBarcodeExistence(
                          scannedResult.data,
                          scannedResult.in_existence !== false
                        )
                      }
                      disabled={isUploadingPhoto}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.resultExistenceButtonText,
                          scannedResult.in_existence !== false
                            ? styles.existenceToggleSetFalseText
                            : styles.existenceToggleSetTrueText,
                        ]}
                      >
                        {scannedResult.in_existence !== false
                          ? 'Mark Product as No Existence (False)'
                          : 'Mark Product as In Existence (True)'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.deleteResultButton,
                        isUploadingPhoto ? styles.buttonDisabled : null,
                      ]}
                      onPress={() => handleDeleteBarcode(scannedResult.data)}
                      disabled={isUploadingPhoto}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.deleteResultButtonText}>
                        Delete Product from JSON
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          ) : isScanning ? (
            <>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  {verifyingProgress > 0
                    ? `Confirming read (${verifyingProgress}/${requiredReads})...`
                    : 'Scanning for barcodes...'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handleBackToHome}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryButtonText}>Back</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {sendBarcodesSuccessMessage && !isSendingBarcodes && (
                <View style={styles.syncSuccessBanner}>
                  <Text style={styles.syncSuccessText}>
                    {sendBarcodesSuccessMessage}
                  </Text>
                </View>
              )}

              {sendBarcodesError && !isSendingBarcodes && (
                <View style={styles.syncErrorBanner}>
                  <Text style={styles.errorText}>
                    Send failed: {sendBarcodesError}
                  </Text>
                </View>
              )}

              {displayedRecipes.length > 0 && !isSendingBarcodes && (
                <View
                  style={styles.recipePreviewCard}
                  onLayout={(event) => {
                    const measuredWidth =
                      event.nativeEvent.layout.width - 28;
                    if (
                      measuredWidth > 0 &&
                      Math.abs(measuredWidth - previewCardWidth) > 1
                    ) {
                      setPreviewCardWidth(measuredWidth);
                    }
                  }}
                >
                  <View style={styles.recipePreviewHeader}>
                    <Text style={styles.recipePreviewLabel}>
                      SUGGESTED RECIPE {activeRecipeIndex + 1} OF{' '}
                      {displayedRecipes.length} (SWIPE ◀ ▶)
                    </Text>
                    <TouchableOpacity
                      onPress={() => setIsRecipeModalVisible(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.recipeExpandLink}>
                        View All ({displayedRecipes.length})
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {previewCardWidth > 0 ? (
                    <FlatList
                      ref={previewRecipeListRef}
                      data={displayedRecipes}
                      keyExtractor={(_, idx) => `preview-recipe-${idx}`}
                      horizontal
                      pagingEnabled
                      showsHorizontalScrollIndicator={false}
                      onMomentumScrollEnd={handlePreviewRecipeScrollEnd}
                      getItemLayout={(_, index) => ({
                        length: previewCardWidth,
                        offset: previewCardWidth * index,
                        index,
                      })}
                      renderItem={({ item, index }) => {
                        const isCopied = copiedRecipeIndex === index;
                        return (
                          <ScrollView
                            style={[
                              styles.recipePreviewScroll,
                              { width: previewCardWidth },
                            ]}
                            nestedScrollEnabled={true}
                          >
                            <MarkdownText
                              content={item}
                              variant="compact"
                              selectable
                            />
                            <TouchableOpacity
                              style={[
                                styles.copyRecipeButtonCompact,
                                isCopied ? styles.copyRecipeButtonCopied : null,
                              ]}
                              onPress={() =>
                                void handleCopyRecipeToClipboard(item, index)
                              }
                              activeOpacity={0.8}
                            >
                              <Text
                                style={[
                                  styles.copyRecipeButtonTextCompact,
                                  isCopied
                                    ? styles.copyRecipeButtonTextCopied
                                    : null,
                                ]}
                              >
                                {isCopied
                                  ? '✓ Copied to Clipboard'
                                  : 'Copy Recipe to Clipboard'}
                              </Text>
                            </TouchableOpacity>
                          </ScrollView>
                        );
                      }}
                    />
                  ) : (
                    <ScrollView
                      style={styles.recipePreviewScroll}
                      nestedScrollEnabled={true}
                    >
                      <MarkdownText
                        content={displayedRecipes[activeRecipeIndex] ?? ''}
                        variant="compact"
                        selectable
                      />
                      <TouchableOpacity
                        style={[
                          styles.copyRecipeButtonCompact,
                          copiedRecipeIndex === activeRecipeIndex
                            ? styles.copyRecipeButtonCopied
                            : null,
                        ]}
                        onPress={() =>
                          void handleCopyRecipeToClipboard(
                            displayedRecipes[activeRecipeIndex] ?? '',
                            activeRecipeIndex
                          )
                        }
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.copyRecipeButtonTextCompact,
                            copiedRecipeIndex === activeRecipeIndex
                              ? styles.copyRecipeButtonTextCopied
                              : null,
                          ]}
                        >
                          {copiedRecipeIndex === activeRecipeIndex
                            ? '✓ Copied to Clipboard'
                            : 'Copy Recipe to Clipboard'}
                        </Text>
                      </TouchableOpacity>
                    </ScrollView>
                  )}

                  {displayedRecipes.length > 1 && (
                    <View style={styles.recipeDotsRow}>
                      {displayedRecipes.map((_, idx) => (
                        <TouchableOpacity
                          key={`preview-dot-${idx}`}
                          onPress={() => handleGoToRecipeIndex(idx)}
                          activeOpacity={0.8}
                          style={styles.recipeDotHitbox}
                        >
                          <View
                            style={[
                              styles.recipeDot,
                              idx === activeRecipeIndex
                                ? styles.recipeDotActive
                                : null,
                            ]}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              )}

              <TouchableOpacity
                style={styles.scanActionButton}
                onPress={handleStartScanning}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryButtonText}>Scan Barcode</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.addManualProductButton}
                onPress={handleOpenAddManualModal}
                activeOpacity={0.8}
              >
                <Text style={styles.addManualProductButtonText}>
                  + Add Product Manually
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.sendBarcodesButton,
                  isSendingBarcodes ? styles.buttonDisabled : null,
                ]}
                onPress={handlePressSendBarcodesButton}
                disabled={isSendingBarcodes}
                activeOpacity={0.8}
              >
                {isSendingBarcodes ? (
                  <View style={styles.buttonLoadingRow}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.sendBarcodesButtonText}>
                      Generating Recipe from {SCANNED_CODES_FILENAME}...
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.sendBarcodesButtonText}>
                    Suggest Recipes ({storedBarcodes.length})
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.savedProductsButton}
                onPress={handleOpenSavedModal}
                activeOpacity={0.8}
              >
                <Text style={styles.savedProductsButtonText}>
                  Saved Products ({storedBarcodes.length})
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>

      <Modal
        visible={isSavedModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsSavedModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitles}>
                <Text style={styles.modalTitle}>Saved Products</Text>
                <Text style={styles.modalSubtitle}>
                  {SCANNED_CODES_FILENAME} ({storedBarcodes.length}{' '}
                  {storedBarcodes.length === 1 ? 'item' : 'items'})
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setIsSavedModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCloseButtonText}>Close</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalActionBar}>
              <TouchableOpacity
                style={styles.addManualProductButton}
                onPress={handleOpenAddManualModal}
                activeOpacity={0.8}
              >
                <Text style={styles.addManualProductButtonText}>
                  + Add Product Manually
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.sendBarcodesButton,
                  isSendingBarcodes ? styles.buttonDisabled : null,
                ]}
                onPress={handlePressSendBarcodesButton}
                disabled={isSendingBarcodes}
                activeOpacity={0.8}
              >
                {isSendingBarcodes ? (
                  <View style={styles.buttonLoadingRow}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.sendBarcodesButtonText}>
                      Generating Recipe from {SCANNED_CODES_FILENAME}...
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.sendBarcodesButtonText}>
                    Suggest Recipes ({storedBarcodes.length})
                  </Text>
                )}
              </TouchableOpacity>

              {sendBarcodesSuccessMessage && !isSendingBarcodes && (
                <Text style={styles.syncSuccessText}>
                  {sendBarcodesSuccessMessage}
                </Text>
              )}

              {sendBarcodesError && !isSendingBarcodes && (
                <Text style={styles.errorText}>
                  Send failed: {sendBarcodesError}
                </Text>
              )}

              {displayedRecipes.length > 0 && !isSendingBarcodes && (
                <TouchableOpacity
                  style={styles.viewRecipeBannerButton}
                  onPress={() => setIsRecipeModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.viewRecipeBannerText}>
                    View Suggested Cooking Recipes ({displayedRecipes.length})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {storedBarcodes.length === 0 ? (
              <View style={styles.emptyListContainer}>
                <Text style={styles.emptyListTitle}>No saved products yet</Text>
                <Text style={styles.emptyListSubtitle}>
                  Scan a product barcode and take a front photo to save its
                  barcode, product name, and brand in {SCANNED_CODES_FILENAME}.
                </Text>
              </View>
            ) : (
              <FlatList
                data={[...storedBarcodes].reverse()}
                keyExtractor={(item) => item.data}
                renderItem={renderSavedItem}
                contentContainerStyle={styles.savedListContent}
                showsVerticalScrollIndicator={false}
              />
            )}
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={isSendOptionsModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsSendOptionsModalVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>
              Send {SCANNED_CODES_FILENAME}
            </Text>
            <Text style={styles.dialogSubtitle}>
              Would you like to send all saved products or choose a specific
              selection of products for the recipe suggestion?
            </Text>

            <View style={styles.recipeInstructionsFieldGroup}>
              <Text style={styles.formFieldLabel}>
                RECIPE INSTRUCTIONS FOR AGENT (OPTIONAL)
              </Text>
              <TextInput
                style={[
                  styles.formTextInput,
                  styles.recipeInstructionsTextInput,
                ]}
                value={recipeInstructions}
                onChangeText={setRecipeInstructions}
                placeholder='e.g. "give me a sweet recipe" or "avoid spicy sauces"'
                placeholderTextColor="#64748B"
                multiline={true}
                numberOfLines={2}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.sendBarcodesButton}
                onPress={() => void handleSendAllProducts()}
                activeOpacity={0.8}
              >
                <Text style={styles.sendBarcodesButtonText}>
                  Send All Products ({storedBarcodes.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.selectSubsetOptionButton}
                onPress={handleOpenSelectProductsModal}
                activeOpacity={0.8}
              >
                <Text style={styles.selectSubsetOptionButtonText}>
                  Select Products to Send...
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => setIsSendOptionsModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isSelectProductsModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsSelectProductsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitles}>
                <Text style={styles.modalTitle}>Select Products to Send</Text>
                <Text style={styles.modalSubtitle}>
                  {selectedBarcodeIds.length} of {storedBarcodes.length}{' '}
                  selected from {SCANNED_CODES_FILENAME}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setIsSelectProductsModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCloseButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.selectionControlsBar}>
              <View style={styles.selectionQuickButtonsRow}>
                <TouchableOpacity
                  style={styles.selectionQuickButton}
                  onPress={handleSelectInExistenceProducts}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectionQuickButtonText}>
                    In Existence (
                    {
                      storedBarcodes.filter(
                        (entry) => entry.in_existence !== false
                      ).length
                    }
                    )
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.selectionQuickButton}
                  onPress={handleSelectAllProducts}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectionQuickButtonText}>
                    Select All ({storedBarcodes.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.selectionQuickButton}
                  onPress={handleClearProductSelection}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectionQuickButtonText}>
                    Clear
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.recipeInstructionsFieldGroupCompact}>
                <Text style={styles.formFieldLabel}>
                  RECIPE INSTRUCTIONS FOR AGENT (OPTIONAL)
                </Text>
                <TextInput
                  style={[
                    styles.formTextInput,
                    styles.recipeInstructionsTextInput,
                  ]}
                  value={recipeInstructions}
                  onChangeText={setRecipeInstructions}
                  placeholder='e.g. "give me a sweet recipe" or "avoid spicy sauces"'
                  placeholderTextColor="#64748B"
                  multiline={true}
                  numberOfLines={2}
                  textAlignVertical="top"
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.sendBarcodesButton,
                  selectedBarcodeIds.length === 0 || isSendingBarcodes
                    ? styles.buttonDisabled
                    : null,
                ]}
                onPress={() => void handleSendSelectedProducts()}
                disabled={selectedBarcodeIds.length === 0 || isSendingBarcodes}
                activeOpacity={0.8}
              >
                <Text style={styles.sendBarcodesButtonText}>
                  Send Selected & Suggest Recipe ({selectedBarcodeIds.length})
                </Text>
              </TouchableOpacity>
            </View>

            {storedBarcodes.length === 0 ? (
              <View style={styles.emptyListContainer}>
                <Text style={styles.emptyListTitle}>No saved products yet</Text>
                <Text style={styles.emptyListSubtitle}>
                  Scan a product barcode first to select and send products.
                </Text>
              </View>
            ) : (
              <FlatList
                data={[...storedBarcodes].reverse()}
                keyExtractor={(item) => item.data}
                renderItem={renderSelectableItem}
                contentContainerStyle={styles.savedListContent}
                showsVerticalScrollIndicator={false}
              />
            )}
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={isRecipeModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsRecipeModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitles}>
                <Text style={styles.modalTitle}>
                  Suggested Cooking Recipes
                </Text>
                <Text style={styles.modalSubtitle}>
                  Recipe {activeRecipeIndex + 1} of{' '}
                  {Math.max(1, displayedRecipes.length)} • Swipe left or right
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setIsRecipeModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCloseButtonText}>Close</Text>
              </TouchableOpacity>
            </View>

            {displayedRecipes.length > 1 && (
              <View style={styles.recipePagerBar}>
                <View style={styles.recipeTabsRow}>
                  {displayedRecipes.map((_, idx) => {
                    const isActive = idx === activeRecipeIndex;
                    return (
                      <TouchableOpacity
                        key={`recipe-tab-${idx}`}
                        style={[
                          styles.recipeTabChip,
                          isActive ? styles.recipeTabChipActive : null,
                        ]}
                        onPress={() => handleGoToRecipeIndex(idx)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.recipeTabChipText,
                            isActive ? styles.recipeTabChipTextActive : null,
                          ]}
                        >
                          Recipe {idx + 1}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.recipeSwipeHintText}>
                  ◀ Swipe left or right to switch recipes ▶
                </Text>
              </View>
            )}

            {displayedRecipes.length > 0 ? (
              <FlatList
                ref={modalRecipeListRef}
                data={displayedRecipes}
                keyExtractor={(_, idx) => `modal-recipe-${idx}`}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                initialScrollIndex={
                  activeRecipeIndex < displayedRecipes.length
                    ? activeRecipeIndex
                    : 0
                }
                getItemLayout={(_, index) => ({
                  length: windowWidth,
                  offset: windowWidth * index,
                  index,
                })}
                onMomentumScrollEnd={handleModalRecipeScrollEnd}
                renderItem={({ item, index }) => (
                  <View style={{ width: windowWidth, flex: 1 }}>
                    <ScrollView
                      contentContainerStyle={styles.recipeModalScrollContent}
                      showsVerticalScrollIndicator={true}
                    >
                      {lastSentInstructions ? (
                        <View style={styles.appliedInstructionsBanner}>
                          <Text style={styles.appliedInstructionsLabel}>
                            APPLIED INSTRUCTIONS
                          </Text>
                          <Text style={styles.appliedInstructionsText}>
                            {lastSentInstructions}
                          </Text>
                        </View>
                      ) : null}
                      <View style={styles.recipeFullCard}>
                        <View style={styles.recipeCardBadgeRow}>
                          <View style={styles.recipeIndexBadge}>
                            <Text style={styles.recipeIndexBadgeText}>
                              RECIPE {index + 1} OF {displayedRecipes.length}
                            </Text>
                          </View>
                          <Text style={styles.recipeBasedOnCountText}>
                            Based on {lastSentCount ?? storedBarcodes.length}{' '}
                            {(lastSentCount ?? storedBarcodes.length) === 1
                              ? 'product'
                              : 'products'}
                            {lastSentLanguage ? ` • ${lastSentLanguage}` : ''}
                          </Text>
                        </View>
                        <MarkdownText content={item} selectable />
                        <View style={styles.copyRecipeFooter}>
                          <TouchableOpacity
                            style={[
                              styles.copyRecipeButton,
                              copiedRecipeIndex === index
                                ? styles.copyRecipeButtonCopied
                                : null,
                            ]}
                            onPress={() =>
                              void handleCopyRecipeToClipboard(item, index)
                            }
                            activeOpacity={0.8}
                          >
                            <Text
                              style={[
                                styles.copyRecipeButtonText,
                                copiedRecipeIndex === index
                                  ? styles.copyRecipeButtonTextCopied
                                  : null,
                              ]}
                            >
                              {copiedRecipeIndex === index
                                ? '✓ Recipe Copied to Clipboard'
                                : 'Copy Recipe to Clipboard'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </ScrollView>
                  </View>
                )}
              />
            ) : (
              <ScrollView
                contentContainerStyle={styles.recipeModalScrollContent}
                showsVerticalScrollIndicator={true}
              >
                <View style={styles.recipeFullCard}>
                  <MarkdownText
                    content="No recipe suggestion available yet."
                    selectable
                  />
                </View>
              </ScrollView>
            )}
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={isAddManualModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={handleCloseAddManualModal}
      >
        <View style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalContainer}>
            <KeyboardAvoidingView
              style={styles.keyboardAvoidingContainer}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderTitles}>
                  <Text style={styles.modalTitle}>Add Product Manually</Text>
                  <Text style={styles.modalSubtitle}>
                    Enter product name, brand, and description to save to{' '}
                    {SCANNED_CODES_FILENAME}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseButton}
                  onPress={handleCloseAddManualModal}
                  activeOpacity={0.8}
                >
                  <Text style={styles.modalCloseButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                contentContainerStyle={styles.manualFormScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.manualFormCard}>
                  <View style={styles.formFieldGroup}>
                    <Text style={styles.formFieldLabel}>PRODUCT NAME *</Text>
                    <TextInput
                      style={styles.formTextInput}
                      value={manualProductName}
                      onChangeText={(text) => {
                        setManualProductName(text);
                        if (manualFormError) setManualFormError(null);
                      }}
                      placeholder="e.g. Granulated White Sugar"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                      returnKeyType="next"
                    />
                  </View>

                  <View style={styles.formFieldGroup}>
                    <Text style={styles.formFieldLabel}>PRODUCT BRAND *</Text>
                    <TextInput
                      style={styles.formTextInput}
                      value={manualProductBrand}
                      onChangeText={(text) => {
                        setManualProductBrand(text);
                        if (manualFormError) setManualFormError(null);
                      }}
                      placeholder="e.g. Domino"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                      returnKeyType="next"
                    />
                  </View>

                  <View style={styles.formFieldGroup}>
                    <Text style={styles.formFieldLabel}>DESCRIPTION *</Text>
                    <TextInput
                      style={[
                        styles.formTextInput,
                        styles.formTextAreaInput,
                      ]}
                      value={manualProductDescription}
                      onChangeText={(text) => {
                        setManualProductDescription(text);
                        if (manualFormError) setManualFormError(null);
                      }}
                      placeholder="Describe the product, ingredients, flavor, or how it is used in cooking..."
                      placeholderTextColor="#64748B"
                      multiline={true}
                      numberOfLines={4}
                      textAlignVertical="top"
                    />
                  </View>

                  {manualFormError && (
                    <Text style={styles.errorText}>{manualFormError}</Text>
                  )}

                  <View style={styles.manualFormActions}>
                    <TouchableOpacity
                      style={styles.primaryButton}
                      onPress={handleSaveManualProduct}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.primaryButtonText}>
                        Save Product
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={handleCloseAddManualModal}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.secondaryButtonText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={isSettingsModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsSettingsModalVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.settingsDialogCard}>
            <View style={styles.settingsModalHeader}>
              <View style={styles.modalHeaderTitles}>
                <Text style={styles.dialogTitle}>Configuration & Settings</Text>
                <Text style={styles.settingsSubtitle}>
                  General application preferences saved automatically on device.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setIsSettingsModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCloseButtonText}>Done</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.settingsSectionsScroll}
              contentContainerStyle={styles.settingsSectionsScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.settingsSectionCard}>
                <View style={styles.settingsSectionHeaderRow}>
                  <Text style={styles.settingsSectionLabel}>
                    RECIPE OUTPUT LANGUAGE
                  </Text>
                  <View style={styles.currentLanguageBadge}>
                    <Text style={styles.currentLanguageBadgeText}>
                      {recipeLanguage}
                    </Text>
                  </View>
                </View>
                <Text style={styles.settingsSectionDescription}>
                  Recipes returned when using &quot;Send All Products&quot; or
                  &quot;Send Selected &amp; Suggest Recipe&quot; will be written
                  in this language.
                </Text>

                <View style={styles.languageOptionsGrid}>
                  {SUPPORTED_RECIPE_LANGUAGES.map((lang) => {
                    const isSelected =
                      recipeLanguage.trim().toLowerCase() === lang.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={lang}
                        style={[
                          styles.languageOptionChip,
                          isSelected ? styles.languageOptionChipSelected : null,
                        ]}
                        onPress={() => {
                          setCustomLanguageInput('');
                          handleSelectLanguage(lang);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.languageOptionChipText,
                            isSelected
                              ? styles.languageOptionChipTextSelected
                              : null,
                          ]}
                        >
                          {isSelected ? `✓ ${lang}` : lang}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.customLanguageRow}>
                  <TextInput
                    style={[
                      styles.formTextInput,
                      styles.customLanguageTextInput,
                    ]}
                    value={customLanguageInput}
                    onChangeText={setCustomLanguageInput}
                    placeholder="Or enter another language..."
                    placeholderTextColor="#64748B"
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleSaveCustomLanguage}
                  />
                  {customLanguageInput.trim().length > 0 && (
                    <TouchableOpacity
                      style={styles.applyCustomLanguageButton}
                      onPress={handleSaveCustomLanguage}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.applyCustomLanguageButtonText}>
                        Set
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View style={styles.settingsSectionCard}>
                <View style={styles.settingsSectionHeaderRow}>
                  <Text style={styles.settingsSectionLabel}>
                    PRODUCTS DATABASE ({SCANNED_CODES_FILENAME})
                  </Text>
                  <View style={styles.currentLanguageBadge}>
                    <Text style={styles.currentLanguageBadgeText}>
                      {storedBarcodes.length}{' '}
                      {storedBarcodes.length === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.settingsSectionDescription}>
                  Export the JSON file holding all your saved products and choose
                  a folder on your phone to save it.
                </Text>

                <TouchableOpacity
                  style={[
                    styles.exportJsonButton,
                    isExportingJson ? styles.buttonDisabled : null,
                  ]}
                  onPress={() => void handleExportProductsJson()}
                  disabled={isExportingJson}
                  activeOpacity={0.8}
                >
                  {isExportingJson ? (
                    <View style={styles.buttonLoadingRow}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.exportJsonButtonText}>
                        Saving {SCANNED_CODES_FILENAME}...
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.exportJsonButtonText}>
                      Export &amp; Save {SCANNED_CODES_FILENAME} to Phone
                    </Text>
                  )}
                </TouchableOpacity>

                {exportJsonSuccess && (
                  <View style={styles.exportSuccessBanner}>
                    <Text style={styles.syncSuccessText}>
                      {exportJsonSuccess}
                    </Text>
                  </View>
                )}

                {exportJsonError && (
                  <View style={styles.exportErrorBanner}>
                    <Text style={styles.errorText}>{exportJsonError}</Text>
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  centeredContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  camera: {
    ...StyleSheet.absoluteFill,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  headerTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSpacer: {
    width: 32,
    height: 32,
  },
  settingsGearButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsGearIcon: {
    fontSize: 15,
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    flex: 1,
  },
  headerSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    marginTop: 4,
    textAlign: 'center',
  },
  reticleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: 260,
    height: 160,
    borderWidth: 2.5,
    borderColor: '#38BDF8',
    borderRadius: 20,
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
  },
  reticlePhotoFrame: {
    width: 260,
    height: 260,
    borderColor: '#A855F7',
    backgroundColor: 'rgba(168, 85, 247, 0.08)',
  },
  reticleIdle: {
    borderColor: 'rgba(148, 163, 184, 0.5)',
    backgroundColor: 'rgba(15, 23, 42, 0.15)',
  },
  reticleVerifying: {
    borderColor: '#FACC15',
    backgroundColor: 'rgba(250, 204, 21, 0.10)',
  },
  reticleActive: {
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  footer: {
    minHeight: 150,
    justifyContent: 'flex-end',
    gap: 12,
  },
  scanActionButton: {
    backgroundColor: '#0284C7',
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  statusPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
  },
  statusPillText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  resultCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  resultHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  resultHeaderBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  resultLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeNew: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderColor: '#22C55E',
  },
  statusBadgeOld: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#F59E0B',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  statusBadgeTextNew: {
    color: '#4ADE80',
  },
  statusBadgeTextOld: {
    color: '#FBBF24',
  },
  resultData: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  storageMessage: {
    color: '#CBD5E1',
    fontSize: 14,
    marginBottom: 14,
  },
  photoPromptSection: {
    marginTop: 4,
    gap: 12,
  },
  photoPromptBanner: {
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.45)',
    borderRadius: 12,
    padding: 12,
  },
  photoPromptTitle: {
    color: '#E9D5FF',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  photoPromptSubtitle: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 18,
  },
  photoCaptureButton: {
    backgroundColor: '#9333EA',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryButton: {
    backgroundColor: '#334155',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    color: '#F87171',
    fontSize: 13,
    fontWeight: '600',
  },
  savedPhotoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  savedPhotoThumbnail: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  savedPhotoInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  savedPhotoTitle: {
    color: '#4ADE80',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  savedPhotoUri: {
    color: '#94A3B8',
    fontSize: 11,
    marginBottom: 6,
  },
  retakeLinkText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '600',
  },
  photoActionLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  retryUploadLinkText: {
    color: '#A855F7',
    fontSize: 13,
    fontWeight: '700',
  },
  uploadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
    gap: 10,
  },
  uploadingBannerText: {
    color: '#E0F2FE',
    fontSize: 13,
    fontWeight: '600',
  },
  uploadErrorContainer: {
    marginBottom: 14,
  },
  productInfoCard: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#22C55E',
  },
  productInfoLabel: {
    color: '#4ADE80',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  productInfoName: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  productInfoBrand: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  productInfoSearchResult: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  permissionCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  title: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  infoText: {
    color: '#94A3B8',
    fontSize: 16,
  },
  primaryButton: {
    backgroundColor: '#0284C7',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  resultActionButtons: {
    gap: 10,
  },
  deleteResultButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  deleteResultButtonText: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '700',
  },
  savedProductsButton: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  savedProductsButtonText: {
    color: '#38BDF8',
    fontSize: 15,
    fontWeight: '700',
  },
  sendBarcodesButton: {
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  sendBarcodesButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  syncSuccessBanner: {
    backgroundColor: 'rgba(22, 163, 74, 0.2)',
    borderWidth: 1,
    borderColor: '#22C55E',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  syncSuccessText: {
    color: '#4ADE80',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  syncErrorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  modalActionBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  recipePreviewCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#22C55E',
    maxHeight: 220,
    gap: 8,
  },
  recipePreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recipePreviewLabel: {
    color: '#4ADE80',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  recipeExpandLink: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '700',
  },
  recipePreviewScroll: {
    maxHeight: 165,
  },
  recipePreviewText: {
    color: '#F8FAFC',
    fontSize: 13,
    lineHeight: 19,
  },
  viewRecipeBannerButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  viewRecipeBannerText: {
    color: '#38BDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  recipeModalScrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  recipeFullCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#334155',
  },
  recipeFullText: {
    color: '#F8FAFC',
    fontSize: 15,
    lineHeight: 22,
  },
  recipePagerBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    backgroundColor: '#0F172A',
    gap: 6,
  },
  recipeTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  recipeTabChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  recipeTabChipActive: {
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    borderColor: '#22C55E',
  },
  recipeTabChipText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '700',
  },
  recipeTabChipTextActive: {
    color: '#4ADE80',
  },
  recipeSwipeHintText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  recipeCardBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  recipeIndexBadge: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderWidth: 1,
    borderColor: '#22C55E',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  recipeIndexBadgeText: {
    color: '#4ADE80',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  recipeBasedOnCountText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  copyRecipeFooter: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  copyRecipeButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyRecipeButtonCompact: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  copyRecipeButtonCopied: {
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    borderColor: '#22C55E',
  },
  copyRecipeButtonText: {
    color: '#38BDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  copyRecipeButtonTextCompact: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  copyRecipeButtonTextCopied: {
    color: '#4ADE80',
  },
  recipeDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  recipeDotHitbox: {
    padding: 4,
  },
  recipeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#334155',
  },
  recipeDotActive: {
    width: 20,
    backgroundColor: '#22C55E',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    paddingTop: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  modalHeaderTitles: {
    flex: 1,
    marginRight: 12,
  },
  modalTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 2,
  },
  modalCloseButton: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  modalCloseButtonText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyListContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyListTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyListSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  savedListContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 36,
  },
  savedItemCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  savedItemCardOutOfExistence: {
    borderColor: '#64748B',
    opacity: 0.85,
  },
  savedItemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  savedItemThumbnail: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: '#0F172A',
  },
  savedItemPlaceholderThumb: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  savedItemPlaceholderText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  savedItemDetails: {
    flex: 1,
    gap: 3,
  },
  savedItemProductName: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
  },
  savedItemBrand: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '600',
  },
  savedItemBarcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  savedItemBarcodeData: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '600',
  },
  savedItemTypeBadge: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#475569',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  savedItemTypeText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  existenceBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  existenceBadgeTrue: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderColor: '#22C55E',
  },
  existenceBadgeFalse: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderColor: '#EF4444',
  },
  existenceBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  existenceBadgeTextTrue: {
    color: '#4ADE80',
  },
  existenceBadgeTextFalse: {
    color: '#FCA5A5',
  },
  savedItemSearchSection: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 4,
  },
  savedItemSearchLabel: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  savedItemSearchText: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
  savedItemFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 10,
  },
  savedItemMetaText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '500',
  },
  savedItemActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  existenceToggleButton: {
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  existenceToggleSetFalseButton: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: '#F59E0B',
  },
  existenceToggleSetTrueButton: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderColor: '#22C55E',
  },
  existenceToggleButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  existenceToggleSetFalseText: {
    color: '#FCD34D',
  },
  existenceToggleSetTrueText: {
    color: '#4ADE80',
  },
  resultExistenceButton: {
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  resultExistenceButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  deleteItemButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  deleteItemButtonText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '700',
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialogCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  dialogTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  dialogSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  dialogActions: {
    gap: 10,
  },
  selectSubsetOptionButton: {
    backgroundColor: '#0284C7',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  selectSubsetOptionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  selectionControlsBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  selectionQuickButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  selectionQuickButton: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  selectionQuickButtonText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '700',
  },
  selectableItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#334155',
    gap: 12,
  },
  selectableItemCardSelected: {
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#64748B',
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxSelected: {
    borderColor: '#22C55E',
    backgroundColor: '#22C55E',
  },
  checkboxCheckmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  selectableItemThumbnail: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#0F172A',
  },
  selectableItemPlaceholderThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  selectableItemDescription: {
    color: '#94A3B8',
    fontSize: 12,
  },
  addManualProductButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  addManualProductButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  keyboardAvoidingContainer: {
    flex: 1,
  },
  manualFormScrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  manualFormCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 16,
  },
  formFieldGroup: {
    gap: 6,
  },
  formFieldLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  formTextInput: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    color: '#F8FAFC',
    fontSize: 15,
  },
  formTextAreaInput: {
    minHeight: 110,
    paddingTop: 12,
  },
  recipeInstructionsFieldGroup: {
    gap: 6,
    marginBottom: 16,
  },
  recipeInstructionsFieldGroupCompact: {
    gap: 6,
  },
  recipeInstructionsTextInput: {
    minHeight: 68,
    paddingTop: 10,
    fontSize: 14,
  },
  appliedInstructionsBanner: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  appliedInstructionsLabel: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  appliedInstructionsText: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 18,
  },
  manualFormActions: {
    gap: 10,
    marginTop: 4,
  },
  settingsDialogCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
    gap: 16,
  },
  settingsSectionsScroll: {
    flexGrow: 0,
  },
  settingsSectionsScrollContent: {
    gap: 14,
  },
  settingsModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  settingsSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 17,
  },
  settingsSectionCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  settingsSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  settingsSectionLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  currentLanguageBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  currentLanguageBadgeText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsSectionDescription: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 18,
  },
  languageOptionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  languageOptionChip: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  languageOptionChipSelected: {
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    borderColor: '#22C55E',
  },
  languageOptionChipText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  languageOptionChipTextSelected: {
    color: '#4ADE80',
    fontWeight: '700',
  },
  customLanguageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  customLanguageTextInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#1E293B',
  },
  applyCustomLanguageButton: {
    backgroundColor: '#0284C7',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyCustomLanguageButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  exportJsonButton: {
    backgroundColor: '#0284C7',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportJsonButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  exportSuccessBanner: {
    backgroundColor: 'rgba(22, 163, 74, 0.16)',
    borderWidth: 1,
    borderColor: '#22C55E',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  exportErrorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
});
