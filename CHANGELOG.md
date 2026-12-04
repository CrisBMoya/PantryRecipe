# Changelog

All notable changes to this project are documented in this file.

## [0.25.0] - 2026-12-04

### Added
- **Export Products JSON to Phone Storage (`src/utils/barcodeStorage.ts`, `src/components/BarcodeScannerView.tsx`):** Added an option in the **`⚙️` Configuration & Settings** modal allowing users to export the products database (`scanned_barcodes.json`) and save it to any directory on their phone. Implemented `exportStoredBarcodesJsonFile` using `expo-file-system` (`Directory.pickDirectoryAsync`), which prompts the user with the native system folder picker and writes the formatted JSON database with visual progress and confirmation feedback.

## [0.24.0] - 2026-12-04

### Added
- **Copy Recipe to Clipboard Button (`package.json`, `src/components/BarcodeScannerView.tsx`):** Installed `expo-clipboard` (`Clipboard.setStringAsync`) and added a **Copy Recipe to Clipboard** button at the bottom of each suggested recipe in both the home screen recipe preview card and the **Suggested Cooking Recipes** modal, with visual confirmation (`✓ Recipe Copied to Clipboard` / `✓ Copied to Clipboard`).

## [0.23.0] - 2026-12-02

### Added
- **Persistent Recipe Language Configuration & Server Translation Instruction (`src/components/BarcodeScannerView.tsx`, `src/utils/barcodeStorage.ts`, `src/utils/productApi.ts`, `src/hooks/useBarcodeScanner.ts`, `src/types/barcode.ts`, `server/main.py`, `server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/app/agents/graph.py`):** Added a discreet **`⚙️` Configuration & Settings** modal accessible from the top-right header where users can configure and persist their preferred recipe output language in `Paths.document/app_settings.json` (`loadAppSettings` / `saveAppSettings`). When sending products via **"Send All Products"** or **"Send Selected & Suggest Recipe"**, the client sends `language` alongside `items` and `user_instructions` to `POST /products/scanned-barcodes`. Updated `ScannedBarcodesSyncRequest`, `ScannedBarcodesSyncResponse`, `RecipeAgentState`, `format_pantry_items_prompt`, and `suggest_recipe_node` to append an instruction translating the final 3 recipe suggestions into the requested language while keeping existing prompts unchanged.

## [0.22.0] - 2026-12-01

### Changed
- **Thumbnail-Only Product Photo Storage & Original Capture Cleanup (`package.json`, `src/utils/barcodeStorage.ts`, `src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`):** Installed `expo-image-manipulator` and updated `saveFrontProductPhoto` to downsample and resize captured product photos into small JPEG thumbnails (`THUMBNAIL_MAX_DIMENSION = 256`, `THUMBNAIL_COMPRESSION = 0.7`) stored as `<barcode>_thumb_<timestamp>.jpg` in `Paths.document/product_photos`. The temporary full-resolution camera capture is sent to the server for Gemini vision extraction (`uploadFrontPhoto`) and automatically deleted via `deleteTemporaryPhotoFile` once analysis completes (or when retaking/resetting), ensuring high-resolution images are never retained in persistent device storage. Added `migrateStoredPhotosToThumbnails` on startup to convert any previously stored full-size photos into thumbnails and remove the original files.

## [0.21.0] - 2026-12-01

### Changed
- **Simplified Recipe Suggestion & Product Existence UI Labels (`src/components/BarcodeScannerView.tsx`):** Updated the recipe generation trigger button text from `"Send scanned_barcodes.json & Suggest Recipe"` to `"Suggest Recipes"`. Simplified saved product existence badge labels from `"IN EXISTENCE (TRUE)"` / `"NO EXISTENCE (FALSE)"` to `"IN EXISTENCE"` / `"NO EXISTENCE"` and toggle buttons from `"Mark In Existence (True)"` / `"Mark No Existence (False)"` to `"Mark In Existence"` / `"Mark No Existence"`.

## [0.20.0] - 2026-12-01

### Changed
- **3 Generic-Ingredient Recipe Generation (`server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/app/agents/graph.py`, `server/main.py`):** Added `RecipeSuggestionsOutput` and `recipe_suggestions: list[str]` to `RecipeAgentState` and `ScannedBarcodesSyncResponse`. Updated `RECIPE_SYSTEM_PROMPT`, `format_pantry_items_prompt`, and `suggest_recipe_node` (`llm.with_structured_output(RecipeSuggestionsOutput)`) to generate 3 distinct recipes using strictly generic culinary ingredient names and standard measurements—never mentioning brand names or retail product packaging formats.
- **Horizontal Swipeable 3-Recipe Pager in App (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`, `src/utils/productApi.ts`, `src/types/barcode.ts`):** Updated `ScannedBarcodesSyncResponse`, `sendScannedBarcodesToServer`, and `useBarcodeScanner` (`recipeSuggestions`) to handle multiple recipe suggestions. Replaced the single-recipe views in both the main screen preview card and the **Suggested Cooking Recipes** modal with a horizontal paginated `FlatList` (`pagingEnabled`) and page tabs/dots so users can swipe left or right between the 3 recipes.

## [0.19.0] - 2026-12-01

### Fixed
- **Recipe Suggestion Markdown Rendering (`src/components/MarkdownText.tsx`, `src/components/BarcodeScannerView.tsx`):** Added `MarkdownText` to parse and render Markdown headings, bold/italic/inline code formatting, bulleted and numbered lists, blockquotes, code blocks, and horizontal dividers using React Native `View` and `Text` primitives. Updated `BarcodeScannerView` to render `recipeSuggestion` with `MarkdownText` in both the inline preview card (`variant="compact"`) and the full **Suggested Cooking Recipe** modal.

## [0.18.0] - 2026-12-01

### Added
- **Optional User Recipe Instructions (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`, `src/utils/productApi.ts`, `src/types/barcode.ts`, `server/main.py`, `server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/app/agents/graph.py`):** Added an optional **Recipe Instructions for Agent** textbox in the **Send Options** dialog and **Select Products to Send** modal so users can provide custom instructions (e.g., `"give me a sweet recipe"` or `"avoid spicy sauces"`), which may be null when left blank. Updated `sendScannedBarcodesToServer`, `POST /products/scanned-barcodes` (`ScannedBarcodesSyncRequest`), and the recipe LangGraph workflow (`RecipeAgentState`, `format_pantry_items_prompt`, `prepare_pantry_context_node`, `suggest_recipe_node`) to forward and honor `user_instructions`.

## [0.17.0] - 2026-12-01

### Changed
- **Concise Culinary Product Web Search Query (`server/app/agents/nodes.py`):** Updated `build_product_search_query` so grounded web search descriptions strictly include only **Canonical & Synonym Tags** and **Role in Recipes**, omitting extraneous product and nutritional details.

## [0.16.0] - 2026-11-24

### Added
- **Product Existence Boolean State (`src/types/barcode.ts`, `src/utils/barcodeStorage.ts`, `src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`, `server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/main.py`):** Added a boolean `in_existence` field persisted in `scanned_barcodes.json` alongside `brand`, `product_name`, and `description`. Scanning a new barcode or re-scanning an existing (`old`) barcode automatically sets `in_existence: true`. Added `setStoredBarcodeExistence` / `setBarcodeExistence` and UI badges/toggle buttons on both the **Saved Products** list and the **Scanned Result** card so users can mark any specific product as not having existences (`in_existence: false`) or back in existence (`in_existence: true`).

## [0.15.0] - 2026-11-22

### Added
- **Manual Product Entry (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`, `src/utils/barcodeStorage.ts`, `src/types/barcode.ts`):** Added a **"+ Add Product Manually"** button (on the main screen and inside the **Saved Products** modal) and an **Add Product Manually** form modal allowing users to add a product by entering its **Product Name**, **Product Brand**, and **Description**. Added `ManualProductInput`, `addManualProduct`, and `createManualProduct` to store manual entries (`type: 'manual'`, `product_name`, `brand`, `description`, and `search_result`) directly in `scanned_barcodes.json` so they can be viewed, deleted, and sent to the server for recipe generation.

## [0.14.0] - 2026-11-22

### Changed
- **Disabled QR Code Scanning (`src/utils/barcodeValidator.ts`, `src/components/BarcodeScannerView.tsx`):** Removed `'qr'` from `SUPPORTED_BARCODE_TYPES`, filtered `'qr'` out of `CameraView` `barcodeScannerSettings`, and updated `isBarcodeValid` to reject `'qr'` and unsupported symbologies so the Android app only scans 1D barcodes (`ean13`, `ean8`, `upc_a`, `upc_e`, `code128`).
- **Food-Product Context Bias in `web_search_node` (`server/app/agents/nodes.py`):** Updated `build_product_search_query`, `ensure_food_search_context`, `gemini_web_search`, and `web_search_node` to explicitly bias grounded web searches toward food, beverage, grocery, and pantry products, prioritizing edible/culinary items and ingredient details over non-food items with similar names.

## [0.13.0] - 2026-11-22

### Added
- **Product Subset Selection for Recipe Generation (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`):** Updated the **Send `scanned_barcodes.json` & Suggest Recipe** workflow to present a Send Options dialog allowing users to either **Send All Products** or **Select Products to Send...**. Added a **Select Products to Send** modal with per-product checkboxes, **Select All** / **Clear Selection** controls, and a **Send Selected & Suggest Recipe** action that passes only the chosen `StoredBarcodeEntry[]` subset to `sendStoredBarcodesToServer`.

## [0.12.0] - 2026-11-22

### Added
- **Pantry Barcodes Sync & Recipe Suggestion Agent Flow (`server/main.py`, `server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/app/agents/graph.py`):** Added `POST /products/scanned-barcodes` (`receive_scanned_barcodes`) along with `ScannedBarcodeItem`, `ScannedBarcodesSyncResponse`, and `RecipeAgentState`. Logs all received items from `scanned_barcodes.json` (`barcode`, `type`, `product_name`, `brand`, `search_result`) and executes the LangGraph recipe suggestion workflow (`build_recipe_agent_graph` / `arun_recipe_agent` with `prepare_pantry_context_node` -> `suggest_recipe_node`) to generate and log a cooking recipe based on the available pantry products.
- **Android Client `scanned_barcodes.json` Submission & Recipe Output (`src/utils/productApi.ts`, `src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`, `src/types/barcode.ts`):** Added `sendScannedBarcodesToServer` and a **Send scanned_barcodes.json & Suggest Recipe** button (on the main screen and inside the **Saved Products** modal) to send the entire `scanned_barcodes.json` payload to the server, log the generated recipe to the console, and display the recipe output in a preview card and a dedicated **Suggested Cooking Recipe** modal.

## [0.11.0] - 2026-11-18

### Added
- **Grounded Gemini Web Search Node (`server/app/config.py`, `server/app/agents/state.py`, `server/app/agents/nodes.py`, `server/app/agents/graph.py`):** Implemented the Gemini web search specification (`GEMINI_SEARCH_SPEC.md`) in the LangGraph workflow (`START -> "agent" -> "web_search" -> END`). After a product's `product_name` and `brand` are extracted from packaging images, `web_search_node` invokes `client.interactions.create(model="gemini-4-hydrogen", input=..., tools=[{"type": "google_search"}])`, extracts `interaction.output_text`, logs the product details and usage in the server logs, and attaches `search_result` to `ProductInfo`.
- **Client-Side Web Search Persistence (`src/types/barcode.ts`, `src/utils/productApi.ts`, `src/utils/barcodeStorage.ts`, `src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`):** Updated the Android client to receive `search_result` from `/products/analyze-bytes`, store it in `scanned_barcodes.json` alongside the barcode, `product_name`, and `brand`, and render the extracted web search details on the scanned product result card and in the **Saved Products** modal.

## [0.10.0] - 2026-11-18

### Changed
- **Barcode Transmission with Product Image Upload (`src/utils/productApi.ts`, `src/hooks/useBarcodeScanner.ts`, `server/main.py`, `server/app/agents/state.py`, `server/app/agents/graph.py`):** Updated `uploadProductPhotoBinary` to send the scanned `barcode` alongside the raw image bytes via the `?barcode=` query parameter and `X-Barcode` header to `POST /products/analyze-bytes`. Updated the FastAPI endpoints (`/products/analyze-bytes` and `/products/analyze`) and LangGraph workflow (`AgentState`, `run_product_image_agent`, `arun_product_image_agent`) to accept and store `barcode` in state for future server-side processing.
- **Server-Side Product & Barcode Logging (`server/main.py`, `server/app/agents/nodes.py`):** Added structured `INFO` logging on the server to log `barcode`, `product_name`, and `brand` when product packaging images are analyzed.

## [0.9.0] - 2026-11-16

### Added
- **Saved Products Viewer & Deletion (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`, `src/utils/barcodeStorage.ts`, `src/types/barcode.ts`):** Added a **Saved Products** button and modal list displaying all items stored in `scanned_barcodes.json`, including each item's extracted Product Name (`product_name`), Brand (`brand`), scanned barcode, and front photo thumbnail. Updated `saveProductInfoForBarcode` and `loadStoredBarcodes` so `product_name` and `brand` returned by the server are stored directly alongside the barcode in `scanned_barcodes.json`. Added `deleteStoredBarcode` and UI delete buttons to remove products from `scanned_barcodes.json`.

### Fixed
- **Post-Scan Navigation UX (`src/components/BarcodeScannerView.tsx`):** Added a **Back** button (`resetScanner`) on the scanned product result card (for both `new` and `old` codes), on the front-photo capture prompt, and during active scanning, along with Android hardware Back button handling (`BackHandler`), so users can return directly to the main idle screen to choose between scanning another barcode or viewing the **Saved Products** list.

## [0.8.0] - 2026-11-16

### Added
- **Binary Product Photo Upload to Server (`src/utils/productApi.ts`, `src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`, `src/utils/barcodeStorage.ts`, `src/types/barcode.ts`):** Added `uploadProductPhotoBinary` using `expo-file-system` (`File.bytes()`) and `expo/fetch` to automatically send captured front product photographs as raw binary bytes (`POST /products/analyze-bytes`) to the FastAPI backend. Persists the extracted `ProductInfo` (`product_name`, `brand`) in `scanned_barcodes.json`, displays upload progress, retry controls, and extracted product details in the scanner UI, and logs the resolved server URL and port in the app console.

## [0.7.0] - 2026-11-16

### Changed
- **FastAPI Server & Binary Image Agent Ingestion (`server/main.py`, `server/app/agents/`, `server/pyproject.toml`, `AGENTS.md`):** Transformed the Python server into a FastAPI application served via Uvicorn (`fastapi`, `uvicorn`, `python-multipart`). Refactored the LangGraph product extraction workflow (`AgentState`, `encode_image_data_url`, `build_image_human_message`, `run_product_image_agent`, `arun_product_image_agent`) to accept raw binary image bytes (`image_bytes`, `mime_type`) instead of local file paths, exposing `POST /products/analyze` (multipart file upload), `POST /products/analyze-bytes` (raw binary body), and `GET /health`.

## [0.6.0] - 2026-11-16

### Changed
- **Structured Retail Product Image Extraction (`server/app/agents/`, `server/main.py`, `server/pyproject.toml`):** Updated the LangGraph agent workflow to read and base64-encode a local retail product image (`encode_image_data_url`, `build_image_human_message`) and enforce structured output via Pydantic (`ProductInfo` with `product_name` and `brand` fields) using `llm.with_structured_output(ProductInfo)`, printing the validated JSON object in `server/main.py`.

## [0.5.0] - 2026-11-16

### Added
- **LangGraph & Gemini Backend Agent (`server/`):** Initialized the modular Python agent workflow using `langgraph`, `langchain`, `langchain-google-genai`, and `python-dotenv` managed via `uv`. Added `server/app/config.py`, `server/app/agents/` (`state.py`, `nodes.py`, `graph.py`), and `server/main.py` to run a Gemini-powered Hello World `StateGraph` agent using `GOOGLE_API_KEY` from `server/.env`.

## [0.4.0] - 2026-11-16

### Added
- **Front Product Photo Capture & Storage (`src/components/BarcodeScannerView.tsx`, `src/hooks/useBarcodeScanner.ts`, `src/utils/barcodeStorage.ts`, `src/types/barcode.ts`):** When a newly scanned (`new`) barcode is detected, the app now prompts the user to take a **Front product photo** using the camera, copies the image to persistent device storage (`Paths.document/product_photos`), and links `frontPhotoUri` to the stored barcode record in `scanned_barcodes.json` for future API submission.

## [0.3.0] - 2026-11-15

### Changed
- **Manual Scan Trigger (`src/hooks/useBarcodeScanner.ts`, `src/components/BarcodeScannerView.tsx`):** Disabled automatic barcode scanning on app startup. Added `isScanning` state and a **Scan Barcode** button so the camera only looks for barcodes after the user presses the button.

## [0.2.0] - 2026-11-15

### Added
- **Local Device Barcode Storage (`src/utils/barcodeStorage.ts`):** Added `expo-file-system` integration to persist scanned barcodes in a local file (`scanned_barcodes.json`) on the device.
- **New vs. Old Code Detection (`src/hooks/useBarcodeScanner.ts`, `src/types/barcode.ts`):** Checks each verified scan against the local file—saving it if not present (`new`) or flagging it as already saved (`old`).
- **Scan Status UI (`src/components/BarcodeScannerView.tsx`):** Updated the result card to display both the scanned barcode and whether it is a `NEW CODE` or `OLD CODE`.

## [0.1.0] - 2026-11-15

### Added
- **Expo TypeScript Scaffold:** Initialized Android-first mobile app using Expo SDK 58, React Native 0.88, and `expo-camera`.
- **Barcode Scanner Component (`src/components/BarcodeScannerView.tsx`):** Full-screen camera viewfinder with permission handling, status reticle, and scanned result card.
- **High-Precision Scan Pipeline:**
  - **Multi-Frame Consensus (`src/hooks/useBarcodeScanner.ts`):** Requires 3 consecutive identical reads within 1200ms to prevent motion-blur and autofocus misreads.
  - **GS1 Modulo-10 Checksum Validator (`src/utils/barcodeValidator.ts`):** Validates check digits for `ean13`, `ean8`, and `upc_a` barcodes and restricts scanning to reliable formats (`ean13`, `ean8`, `upc_a`, `upc_e`, `code128`, `qr`).
- **Multi-LLM Handoff Documentation:** Added `AGENTS.md`, `GEMINI.md`, and updated `README.md` with project structure and core scanner invariants.
