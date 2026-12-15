# 口袋字卡 · Pocket Cards

免費、無廣告的 Android 字卡 App，幫幼稚園和小學低年級的孩子認字。

Free, ad-free flashcards on Android for young children learning to read.

**[下載 Android APK · Download](https://github.com/FeeChain/pocket-cards/releases/latest/download/pocket-cards-0.4.6.apk)** · [版本紀錄 · Releases](https://github.com/FeeChain/pocket-cards/releases)

![口袋字卡橫屏顯示文字和圖片](docs/android-landscape.png)

## 使用

1. 在 Android 手機（8.0 或以上）下載 APK，打開安裝。
2. 打開「口袋字卡」，選詞庫，建一個學習組，就可以開始。內置繁體、簡體、英文示例卡各 27 張。
3. 想用自己的字和圖片：在電腦下載本倉庫，執行 `python3 app/serve.py`（Windows：`py -3 app/serve.py`），在打開的網頁裏編輯。手機和電腦連同一個家用 Wi-Fi，打開 App 就會同步。同步後可以離線用。

先看字，再揭圖；每輪隨機出卡。不用註冊，沒有付費功能。

更新時直接安裝新版本，**不要先解除安裝**：解除安裝會刪掉學習記錄。

## English

1. Download the APK on an Android 8.0+ phone and install it.
2. Open Pocket Cards, pick a library and create a learning group. Sample cards in Traditional Chinese, Simplified Chinese and English are included.
3. To use your own words and pictures, run `python3 app/serve.py` on a computer from this repository and edit them in the page it opens. Open the app on the same home Wi-Fi to sync.

Install updates over the old version; uninstalling deletes learning records.

---

開發說明 · Development: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。程式碼採用 MIT 授權，第三方內容見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本專案與任何教材機構無關。
