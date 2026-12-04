# PantryRecipe — Agent & LLM Architecture Guide

This is a full-stack repository comprising:
1. **Mobile Client (Root):** An **Expo SDK 58 / React Native 0.88 / TypeScript** mobile application (primarily targeting Android).
2. **Backend & AI Agent Server (`server/`):** A **Python (>=3.14) / LangChain / LangGraph** server using **Google Gemini** (`langchain-google-genai`) and managed with **UV**.

Because multiple LLMs and fresh sessions work on this repository, adhere strictly to the architectural boundaries and invariants below.

---

## 1. Tech Stack & Entry Points
- **Mobile Framework:** Expo (`~58.0.25`), React 19 (`19.3.0`), React Native (`0.88.1`), TypeScript (`~6.0.3`).
- **Mobile Entry Point:** `index.ts` -> `App.tsx` (Currently using standard root registration via `registerRootComponent(App)`. *Note: `expo-router` is NOT currently installed; do not import `expo-router` unless explicitly asked to migrate routing*).
- **Camera, Barcode & Clipboard:** `expo-camera` (`CameraView`, `useCameraPermissions`), `expo-image-manipulator` (`ImageManipulator`, `SaveFormat`) for resizing captured product photos into small thumbnails, and `expo-clipboard` (`Clipboard.setStringAsync`) for copying suggested recipes to the device clipboard.
- **Local Storage:** `expo-file-system` (`File`, `Directory`, `Paths.document`) for persisting scanned barcodes (`scanned_barcodes.json`), application settings (`app_settings.json`, such as the target recipe output language), and small front product photo thumbnails (`product_photos/`) on device (while temporary full-resolution camera captures are uploaded to the server for analysis and then deleted), as well as exporting the products JSON database to user-selected device storage via `Directory.pickDirectoryAsync()`.
- **Backend & Agent Framework (`server/`):** Python `>=3.14` managed with `uv`, `fastapi`, `uvicorn`, `python-multipart`, `langgraph`, `langchain`, `langchain-google-genai` (default model `gemini-2.5-flash`), `pydantic`, and `python-dotenv`.
- **Backend Entry Point:** `server/main.py` (`FastAPI` app `main:app`) -> `server/app/agents/graph.py` (`arun_product_image_agent` / `run_product_image_agent` and `arun_recipe_agent` / `run_recipe_agent`).

---

## 2. Directory Structure & Responsibilities

```text
├── App.tsx                             # Root application component & screen host
├── app.json                            # Expo config & native permissions (Android CAMERA)
├── server/                             # Python FastAPI backend & LangGraph AI agent server (managed via UV)
│   ├── .env                            # Local secrets (GOOGLE_API_KEY) — gitignored, never commit or log
│   ├── pyproject.toml                  # Python project dependencies (fastapi, uvicorn, python-multipart, langgraph, langchain, langchain-google-genai, pydantic, python-dotenv)
│   ├── uv.lock                         # Locked UV dependency graph
│   ├── main.py                         # FastAPI application entry point exposing product image extraction & pantry recipe suggestion endpoints
│   └── app/
│       ├── config.py                   # Environment loader (server/.env -> GOOGLE_API_KEY), Gemini LLM factory (get_llm), & GenAI SDK client factory (get_genai_client)
│       └── agents/
│           ├── state.py                # LangGraph AgentState, RecipeAgentState & Pydantic schemas (ProductExtraction, ProductInfo, RecipeSuggestionsOutput, ScannedBarcodeItem, ScannedBarcodesSyncRequest, ScannedBarcodesSyncResponse)
│           ├── nodes.py                # Binary image base64 encoding, Gemini vision structured-output node (call_gemini_node), grounded web search node (web_search_node), & recipe suggestion nodes (prepare_pantry_context_node, suggest_recipe_node)
│           └── graph.py                # StateGraph builders & execution helpers (build_product_agent_graph, arun_product_image_agent, build_recipe_agent_graph, arun_recipe_agent)
├── src/
│   ├── components/
│   │   ├── BarcodeScannerView.tsx      # Camera viewfinder, reticle, scan result, front product photo capture, product existence toggle controls, manual product entry modal, configuration/settings modal (recipe language & products JSON export to phone storage), product selection modals, optional recipe instructions input, & horizontal swipeable 3-recipe suggestion display UI
│   │   └── MarkdownText.tsx            # Native React Native Markdown renderer (headings, bold/italic/inline code, bullet & numbered lists, blockquotes, code blocks, and dividers) for recipe suggestions
│   ├── hooks/
│   │   └── useBarcodeScanner.ts        # Multi-frame consensus, scan state, product existence updates, front photo attachment, manual product creation, and scanned_barcodes.json (all or selected subset + optional user instructions & language) server sync hook
│   ├── types/
│   │   └── barcode.ts                  # Shared TypeScript interfaces (ScannedBarcode, StoredBarcodeEntry, ProductInfo, ManualProductInput, AppSettings, ScannedBarcodesSyncResponse, etc.)
│   └── utils/
│       ├── barcodeStorage.ts           # Local device persistence for scanned & manually added products (scanned_barcodes.json, including boolean in_existence state), app settings (app_settings.json), small product photo thumbnails (product_photos/), & products JSON export to phone storage via Directory.pickDirectoryAsync()
│       ├── barcodeValidator.ts         # Pure GS1 Modulo-10 checksum & format validators
│       └── productApi.ts               # API client sending binary photo bytes (/products/analyze-bytes) and all or selected scanned_barcodes.json entries with optional user_instructions and language (/products/scanned-barcodes)
```

---

## 3. Core Invariants (DO NOT BREAK)

1. **Barcode Precision & Anti-Misread Pipeline:**
   - Raw single-frame reads from `CameraView.onBarcodeScanned` are prone to motion-blur and autofocus misreads.
   - **Never** wire `CameraView.onBarcodeScanned` directly to state without going through `useBarcodeScanner` (`src/hooks/useBarcodeScanner.ts`) and `isBarcodeValid` (`src/utils/barcodeValidator.ts`).
   - **Manual Scan Trigger:** Scanning starts idle (`isScanning = false`) and is only active after calling `startScanning()` until a barcode is verified.
   - **Checksum Enforcement:** `ean13`, `ean8`, and `upc_a` barcodes must pass GS1 Modulo-10 check digit verification (`isValidGtinChecksum`).
   - **Multi-Frame Consensus:** A barcode must be read identically across `DEFAULT_REQUIRED_CONSECUTIVE_READS` (3) consecutive frames within `DEFAULT_CONSENSUS_TIMEOUT_MS` (1200ms) before firing `onScanned`.
   - **Supported Symbologies:** Keep `SUPPORTED_BARCODE_TYPES` limited to reliable 1D barcode formats (`ean13`, `ean8`, `upc_a`, `upc_e`, `code128`) and exclude 2D codes like `qr` unless specifically requested otherwise.

2. **New vs. Old Barcode Storage, Product Existence Tracking, Manual Product Entry & Front Product Photo Workflow:**
   - Every verified barcode is checked against `Paths.document/scanned_barcodes.json` via `checkAndSaveBarcode` (`src/utils/barcodeStorage.ts`) and tagged with `status: 'new' | 'old'`, always setting `in_existence: true` (whether new or re-scanning an old barcode).
   - Every stored product in `scanned_barcodes.json` persists a boolean `in_existence` field alongside `brand`, `product_name`, and `description` (`search_result`). Users can mark any product as out of existence (`in_existence: false`) or back in existence (`in_existence: true`) via `setStoredBarcodeExistence` / `setBarcodeExistence`, and scanning an old barcode automatically sets `in_existence: true`.
   - When a barcode is `'new'` (or missing `frontPhotoUri`), `BarcodeScannerView` prompts the user to capture a **Front product photo** using `CameraView.takePictureAsync`.
   - Captured photos must be downsized into small thumbnails (`THUMBNAIL_MAX_DIMENSION = 256`, JPEG `THUMBNAIL_COMPRESSION = 0.7`) via `expo-image-manipulator` and saved in persistent storage (`Paths.document/product_photos/<barcode>_thumb_<timestamp>.jpg`) via `saveFrontProductPhoto` / `attachFrontPhoto`, updating `frontPhotoUri` on the stored entry. The temporary original camera photo is sent to the server for Gemini vision analysis and deleted once analysis completes (or when the scanner resets/retakes), so high-resolution images are never retained in persistent storage.
   - When the server extracts `ProductInfo` (`product_name`, `brand`, and `search_result`), `saveProductInfoForBarcode` persists `product_name`, `brand`, `description`, `search_result`, and `in_existence` directly alongside the barcode in `scanned_barcodes.json` (as well as inside `productInfo`), and `deleteStoredBarcode` removes an entry and its associated photo file from local storage.
   - Users can also add products manually (`type: 'manual'`, generated `MANUAL-<timestamp>` identifier) by entering `product_name`, `brand`, and `description` via `addManualProduct` / `createManualProduct`, which persists the entry with `in_existence: true` (mapping `description` to `description` and `search_result`) directly in `scanned_barcodes.json` for viewing and recipe generation.

3. **React Native 0.88+ StyleSheet Compatibility:**
   - Use `...StyleSheet.absoluteFill` (NOT `StyleSheet.absoluteFillObject`, which is removed from RN 0.88 type definitions).

4. **Continuous Native Generation (CNG):**
   - `android/` and `ios/` directories are generated on demand. Configure permissions and plugins in `app.json` rather than editing native folders directly.

5. **Python Server & LangGraph Conventions (`server/`):**
   - **External UV Virtual Environment:** Do NOT create a local `.venv` inside `server/`. Always target the existing virtual environment at `C:\Users\Tobal\virtual_environments\server\.venv\` by setting `UV_PROJECT_ENVIRONMENT="C:\Users\Tobal\virtual_environments\server\.venv"` when running `uv add`, `uv sync`, or `uv run`.
   - **LLM Instantiation & Secrets:** Always instantiate Gemini models through `get_llm()` or `get_genai_client()` in `server/app/config.py`, which loads `GOOGLE_API_KEY` from `server/.env`. Never hardcode API keys or commit `server/.env`.
   - **Modular Graph Architecture:** Keep LangGraph state and Pydantic schemas (`state.py`), node functions (`nodes.py`), and graph wiring (`graph.py`) separated under `server/app/agents/` so new nodes, tools, and API endpoints can be added cleanly.
   - **Structured Product Image Extraction & Grounded Web Search:** Retail product packaging images are passed as binary image bytes (`image_bytes`, `mime_type`), encoded as base64 data URLs (`encode_image_data_url` / `build_image_human_message` in `nodes.py`), and processed via `llm.with_structured_output(ProductExtraction)` in `call_gemini_node` to guarantee valid JSON extraction of `product_name` and `brand`. The graph then runs `web_search_node`, which uses `build_product_search_query` (requesting a concise description containing only **Canonical & Synonym Tags** and **Role in Recipes**) to conduct a grounded search using `client.interactions.create(model="gemini-4-hydrogen", input=..., tools=[{"type": "google_search"}])` and reads `interaction.output_text` (per `GEMINI_SEARCH_SPEC.md`), logging the results and returning `ProductInfo` (`product_name`, `brand`, `description`, `search_result`).
   - **Pantry Sync & Recipe Suggestion Workflow:** When pressing the **Suggest Recipes** button, the Android client prompts the user to optionally enter custom recipe instructions (`user_instructions`, nullable) and either send all saved products (**Send All Products**) or pick a specific subset of products (**Send Selected & Suggest Recipe**) from `scanned_barcodes.json`, then sends `{ items, user_instructions, language }` (where `language` comes from the persistent **Configuration & Settings** menu stored in `Paths.document/app_settings.json`) via `sendStoredBarcodesToServer` / `sendScannedBarcodesToServer` to `POST /products/scanned-barcodes`. The server logs every received entry (`barcode`, `type`, `in_existence`, `product_name`, `brand`, `description`/`search_result`) along with `user_instructions` and `language`, invokes the recipe LangGraph workflow (`build_recipe_agent_graph` / `arun_recipe_agent`: `prepare_pantry_context_node` -> `suggest_recipe_node` using `llm.with_structured_output(RecipeSuggestionsOutput)`), and generates 3 distinct cooking recipes that strictly use generic culinary ingredient names only (never mentioning brand names or retail product packaging formats) and translates the final output into the requested `language`. The server returns `ScannedBarcodesSyncResponse` containing `recipe_suggestions` (list of 3 Markdown recipes), `recipe_suggestion` (primary recipe), `user_instructions`, and `language`, which the Android app renders in a horizontally swipeable paginated `FlatList` (`MarkdownText` in `src/components/MarkdownText.tsx`) so the user can swipe left or right between the 3 recipes.

---

## 4. Key Commands & Verification

Always run typechecking before completing any task:

```bash
npx expo install <package>  # ALWAYS use instead of npm install to resolve SDK-58 compatible versions
npx tsc --noEmit            # Run TypeScript compiler check (MUST pass with 0 errors)
npm run start               # Start Expo development server
npm run android             # Start on Android device/emulator
```

### Python Backend (`server/`)
- **Package & Environment Manager:** `uv` (Python >= 3.14).
- **External Virtual Environment:** Located at `C:\Users\Tobal\virtual_environments\server\.venv\`. Always pass `--python "C:\Users\Tobal\virtual_environments\server\.venv"` or set `UV_PROJECT_ENVIRONMENT="C:\Users\Tobal\virtual_environments\server\.venv"` when running `uv` commands inside `server/`.
- **API & Agent Framework:** FastAPI + Uvicorn + LangChain + LangGraph (`StateGraph`) using Gemini (`langchain-google-genai`) and Pydantic structured output (`ProductInfo`), configured via `GOOGLE_API_KEY` in `server/.env`.
- **Running the FastAPI Server:**
  ```powershell
  cd server
  $env:UV_PROJECT_ENVIRONMENT="C:\Users\Tobal\virtual_environments\server\.venv"
  uv run uvicorn main:app --host 0.0.0.0 --port 8000 --reload
  ```

