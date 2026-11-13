# 開發與本地 AI · Development and local AI

## Run the desktop editor

Requires Python 3.9+. The editor/server uses the Python standard library plus vendored QR code code, so no `pip install` is needed for normal use.

```sh
python3 app/serve.py
```

On Windows, use `py -3 app/serve.py`. The default port is 8765. To choose another data folder or port:

```sh
python3 app/serve.py --data-dir /path/to/my-cards --port 8766 --no-open
```

The default data folder is `app/data/`. It is created on first launch and ignored by Git. It contains the catalog, automatic catalog backups, and local sync credentials. The initial catalog comes from `app/dist/libraries.json`; changing that starter file does not overwrite an already initialized data folder.

Keep the server running while editing or syncing. The Android app can discover the server over the same reachable home LAN. Guest Wi-Fi/client isolation or a firewall can prevent this; allow the local Python service on the trusted private network. No internet-facing hosting is required. `--no-discovery` disables service announcements.

## Structure and data ownership

| Path / module | Responsibility |
| --- | --- |
| `app/serve.py` | Local editor API, catalog validation, revision checks, atomic saves and backups |
| `app/dist/catalog.js` | Catalog format and IndexedDB persistence |
| `app/dist/learning-groups.js` | Independent saved groups, level selection and random sessions |
| `app/dist/device-store.js` | Serialized transactions, imports, restores and progress |
| `app/dist/sync-service.js` | Connection discovery and catalog transport |
| `app/dist/app.js` | Mobile learning screens |
| `app/dist/admin.js` | Desktop word/image editing and Chinese conversion |
| `app/local_art.py`, `local_raster*.py` | Optional local model integration |
| `android/src/` | Android WebView host, local discovery, streaming sync and backup export |
| `macos/src/` | Optional native macOS launcher |
| `tests/` | Public regression fixtures and tests |

The computer owns the editable word libraries. Phone selections, settings and random-session progress are local to each device; a catalog update reconciles card IDs without replacing those selections. A new recommended level range creates a separate saved selection when chosen rather than silently changing an old one. Phone backup export includes the catalog and device learning state; phone groups are not currently uploaded to the editor.

Stable card IDs matter. Update the card's word or image while retaining its ID to preserve saved selections. Keep `source`, `imageCredit`, and `textOnly` when importing/exporting. Collections may represent source groups or recommended levels (`type: "level"`); the app does not require a particular curriculum.

## Tests

Requires Node.js 22+ and Python 3.9+:

```sh
npm ci --ignore-scripts
npm test
```

`tests/sample-catalog.json` uses only the public starter words. Its two ranges are deliberately test groups, not a proposed school learning sequence. Tests do not read a user's real data folder or contact an AI model. GitHub Actions runs the same suite on Linux.

## Build Android

The project uses a small native Java host with bundled web assets. No Gradle or AndroidX dependency is required. Install JDK 17+ and Android SDK Platform 35 plus Build Tools 35.x. Set paths for your installation:

```sh
export JAVA_HOME=/path/to/jdk-17
export ANDROID_SDK_ROOT=/path/to/android-sdk
python3 android/build.py
```

Build script tested on macOS; it also uses standard SDK command paths on Linux. Output is `build/android/pocket-cards-0.4.6.apk`. For nonstandard SDK layouts, `ANDROID_JAR` and `ANDROID_BUILD_TOOLS` may override the platform JAR and build-tools directory.

By default, the script creates an ignored development signing key under `build/signing/`. A development-signed build cannot update a publisher-signed installation. Use a separate emulator for development. Release maintainers can set `POCKETCARDS_KEYSTORE`, `POCKETCARDS_KEY_ALIAS`, and `POCKETCARDS_KEYSTORE_PASSWORD` to use their existing key; keep that key private and backed up. The repository does not contain the publisher's signing key.

The release APK is the already tested, publisher-signed 0.4.6 build. Public packaging makes build paths portable and points the desktop installation page to GitHub; the mobile learning code is unchanged.

## Optional macOS launcher

With macOS 12+ and Xcode Command Line Tools installed:

```sh
python3 macos/build.py
```

The result is `macos/口袋字卡.app`, signed locally with an ad-hoc signature. It uses `/usr/bin/python3`, stores runtime data under `~/Library/Application Support/PocketCards`, and opens the editor. It is not a notarized public Mac installer. The Python command above is the simplest portable way to run the editor.

## Optional local AI

本地 AI 是選配。沒有安裝模型時仍可新增文字及使用已有圖片；配圖失敗亦會保留已儲存的文字。模型在電腦運行，並非在 Android 手機運行。生成後請核對意思、數量和箭頭指向；不適合配圖的虛詞保留文字卡。

Local AI is optional and runs on the computer, not the Android phone. Saving text works without it, and failed generation does not discard the word. Check meanings, object counts and comparison arrows before using a generated picture with a child.

### Ollama SVG illustrations

Install and start [Ollama](https://ollama.com/) locally, then install a suitable local model. The editor checks `http://127.0.0.1:11434/api/tags` and lets you select an installed model. Names containing `cloud` are excluded. The helper requests simple SVG line art and rejects unsupported elements and external references. Model quality varies; only approve pictures that clearly show the intended meaning.

### Apple Silicon raster illustrations

The optional raster helper was tested with an isolated Python 3.12 environment, **MFLUX 0.24.0**, Pillow, and `filipstrand/Z-Image-Turbo-mflux-4bit`. Install these using the [MFLUX project instructions](https://github.com/filipstrand/mflux) and download the [model](https://huggingface.co/filipstrand/Z-Image-Turbo-mflux-4bit) into a dedicated Hugging Face cache before enabling offline generation. Expect several GB of storage and substantial memory use.

The current helper reads `~/Library/Application Support/PocketCards/local-image-config.json`:

```json
{
  "ready": true,
  "python": "/absolute/path/to/isolated-environment/bin/python",
  "cache": "/absolute/path/to/huggingface-cache"
}
```

Use your own absolute paths. The cache must already contain all required model files. Generation runs in a separate process with offline mode enabled, using 512 × 512 pixels and 9 steps, then stores a compact WebP image in the card. It makes no paid API call. Model installation/download needs internet access; local generation uses your hardware and electricity. Model weights and local configuration are not included in Git.
